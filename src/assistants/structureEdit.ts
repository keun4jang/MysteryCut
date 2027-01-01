import { z } from "zod";
import { generateStructured } from "../lib/llm.js";
import { findSensitiveTerms } from "../lib/safeText.js";
import { numbersInText, numberInSource, monthInSource, dropKnownCenturies } from "../lib/visual/gates.js";
import { findVote } from "../lib/vote.js";
import { ReelScriptSchema, type ReelScript, type StoryIdea } from "../types.js";

/**
 * 쇼츠 대본 구성 다듬기(2027-01-01 사장님 참고 영상 '릴스 기획 잘하는 법').
 *  처음: 제목이 약속한 장면이 5초 안에 나오나 / 중간: 문장마다 '지금 뭐가 궁금하지?'가 있고 25초마다 새 사건이 터지나
 *  끝: 처음에 궁금하게 한 것을 대답했나, 부탁은 하나(번호 투표)인가
 * 12/31 엔테베 편은 첫 문장이 '1976년 6월 27일이었어요.'였고 제목의 특공대는 9번째 문장에야 나왔다.
 * 무료 Gemini 1~2회. 코드 검사를 통과하지 못하면 원래 대본을 그대로 쓴다(게시는 계속).
 */
type Seg = ReelScript["segments"][number];

const Line = ReelScriptSchema.shape.segments.element;
/** 뼈대(plan)를 먼저 채우게 해야 낱말만 바꾸지 않고 순서를 새로 짠다(1/1 시험: 뼈대 없이 시키면 원래 대본을 거의 그대로 돌려줌) */
const EditSchema = z.object({
  plan: z.object({
    /** 제목이 약속한 장면 */
    promise: z.string(),
    /** 첫 문장이 남기는 궁금증 */
    openQuestion: z.string(),
    /** 약 25초마다 터지는 새 사건 3개(원문 사실) */
    turns: z.array(z.string()),
    /** 궁금증의 답(원문 사실) */
    answer: z.string(),
  }),
  /** 첫 문장부터 답·뒷이야기까지. 투표와 마지막 문장은 빼고 */
  body: z.array(Line.extend({ /** 이 문장 뒤에 시청자가 궁금해할 것 */ wonder: z.string(), /** 빼도 이야기가 이어지는 곁가지면 true(길이 초과 때 코드가 뺀다) */ optional: z.boolean() })),
  /** 답이 나오는 body 문장 번호(1부터) */
  answeredAt: z.number(),
  vote: z.object({ question: z.string(), option1: z.string(), option2: z.string(), questionEn: z.string(), option1En: z.string(), option2En: z.string() }),
  closing: z.object({ text: z.string(), textEn: z.string() }),
});

export const STRUCT_MIN = 720;
export const STRUCT_MAX = 940;
const STRUCT_TARGET_MAX = 900;

const ASK_RE = /좋아요|댓글|알려\s*주세요|남겨\s*주세요|눌러|구독|팔로우|프로필/;
/** 날짜·장소만 말하고 끝나는 첫 문장, 또는 연도로 시작하는 첫 문장 */
const DATE_START_RE = /^\s*(?:때는\s*)?(?:기원전\s*)?\d{1,4}\s*년/;

/** 코드로 확인할 수 있는 구성 문제. 비어 있으면 합격. */
export function structureIssues(segments: Array<{ text: string }>): string[] {
  const out: string[] = [];
  const n = segments.length;
  if (!n) return ["대본이 비어 있음"];
  if (DATE_START_RE.test(segments[0].text)) out.push("첫 문장이 연도·날짜로 시작함");
  if (segments[0].text.length > 45) out.push(`첫 문장이 ${segments[0].text.length}자라 5초 안에 안 끝남(40자 이내로)`);
  const vote = findVote(segments);
  if (!vote) out.push("마지막 부분에 '1번 …, 2번 …' 선택 질문이 없음");
  if (ASK_RE.test(segments[n - 1].text)) out.push("마지막 문장이 또 부탁을 함(부탁은 번호 투표 하나만)");
  if (/[?？]\s*$/.test(segments[n - 1].text) || segments[n - 1].text.includes("1번")) out.push("마지막 문장이 질문임");
  if (n > 1 && segments[n - 1].text === segments[0].text) out.push("마지막 문장이 첫 문장과 똑같음");
  const chars = segments.reduce((s, x) => s + x.text.length, 0);
  if (chars < STRUCT_MIN || chars > STRUCT_MAX) out.push(`글자수 ${chars}자(목표 850~900자)`);
  if (n < 20 || n > 31) out.push(`문장 ${n}개(26~29개여야 함)`);
  return out;
}

const SYSTEM = [
  "너는 조회수 높은 한국어 실화 쇼츠를 쓰는 대본 작가다. 시청자는 55세 이상이 많다. 받은 [원문]으로 대본을 처음부터 새로 쓴다.",
  "[초안]은 어떤 사건인지 알려주는 참고일 뿐이다. 초안의 문장과 순서를 따라가지 마라.",
  "★사실은 [원문]에 있는 것만. 새 숫자·이름·대사·날씨·표정을 지어내지 마라. 확정판결이 없는 사람을 범인이라 부르지 마라.",
  "",
  "순서: 먼저 plan 을 채우고, 그 뼈대대로 body 를 쓴다.",
  "- plan.promise: 제목을 본 사람이 보러 온 장면.",
  "- plan.openQuestion: 첫 문장을 듣고 끝까지 기다리게 되는 질문 하나('그래서 살아남았나', '누가 왜 그랬나').",
  "- plan.turns: 이야기가 꺾이는 구체적 사실 3개. 계획이 틀어진 순간, 뜻밖의 준비, 예상 밖의 인물, 위기. 남들이 잘 모르는 세부를 원문에서 찾아라.",
  "- plan.answer: openQuestion 의 답.",
  "",
  "[처음] ★body 1번 = 제목의 서술어가 말하는 바로 그 일이 벌어지는 순간. 40자 이내, 누가 무엇을 하는지 눈에 보이게. 이야기의 시작점(출발·입대·납치·발견 전 상황)이나 연도·날짜로 시작하면 실패다. 이야기 중간의 그 순간으로 먼저 들어갔다가, 3번 문장에서 연도·장소와 함께 처음으로 돌아간다. body 2번 = 그 순간이 왜 말이 안 되는지. 결말은 여기서 말하지 마라. 1번 문장도 과거형으로('켜요' 아니라 '켰어요').",
  "[중간] turns 를 대략 7번째·14번째·20번째 문장에 하나씩. turn 이 시작되는 문장은 '그런데'·'하필'처럼 방향이 꺾이는 말로 연다. '문제가 생겼어요', '위기가 닥쳤어요', '반전이 있었어요' 같은 예고만 하는 문장은 금지 — 무슨 일인지 바로 말해라. 매 문장은 새 정보 하나. '용감했다', '치열했다', '대담했다', '포기하지 않았다' 같은 감상·일반론 문장 금지 — 그 자리에 물건·숫자·행동을 써라. 이미 한 말을 다른 말로 반복 금지.",
  "각 문장의 wonder 에는 그 문장을 들은 시청자가 다음에 궁금해할 것을 적는다. 적을 게 없으면 그 문장은 필요 없는 문장이다.",
  "[끝] answer 는 body 의 뒤쪽 70% 이후에 나오고, 그 뒤로는 2~3문장 안에 body 를 끝낸다.",
  "각 문장의 optional: 빼도 앞뒤가 이어지는 곁가지 문장 4~6개만 true. 1~3번, turns, 답 문장은 false.",
  "vote: 이 사건을 다 들은 사람들끼리 의견이 갈릴 선택 하나. question 은 20자 안팎의 짧은 질문('이 결정, 어떻게 보세요?'처럼 사건의 구체적 쟁점으로), option1·option2 는 각각 12자 이내. 이미 답이 나온 사실(숫자·결과)을 묻지 마라. 두 선택지는 서로 반대여야 한다('치명적 실수'와 '운명적 방심'처럼 같은 뜻이면 실패). 희생자를 탓하는 선택지 금지.",
  "closing: 마지막 한 문장. 첫 문장의 장면이나 물건을 다시 꺼내 닫는 구어체 평서문(-어요/-죠), 40자 이내. 원문에 있는 사실로만 쓰고 상상(밤하늘, 마음, 표정)을 넣지 마라. 첫 문장을 그대로 반복하지 말고, 그 물건·장면이 나중에 어떻게 됐는지로 닫아라. 부탁(좋아요·댓글·구독)·질문·교훈 금지.",
  "",
  "[형식] body 는 25~27문장. 한 문장은 한국어 28~38자, body 합계 780~850자 — 짧게 쓰지 마라. 친구에게 들려주는 입말, 과거 시제, 존댓말. 어미는 -어요/-거든요/-죠/-더라고요/-는데요 를 섞고 같은 어미 3번 연속 금지. 숫자는 아라비아 숫자. 중간에 질문 금지. '충격적/소름/놀랍게도/과연' 금지. 자살·타살 같은 연령제한 낱말 금지.",
  "모든 줄에 textEn(자연스러운 영어), visualQuery(영어 스톡 사진 검색어 2~4단어, 얼굴·실명 금지), scene(0부터. 이어지는 2~3문장이 같은 장면이면 같은 번호와 같은 visualQuery, 전체 9~12장면), emphasis(tension·reveal·normal)를 채운다.",
].join("\n");

export async function editStructure(idea: StoryIdea, script: ReelScript, sourceText: string): Promise<boolean> {
  const before = structureIssues(script.segments);
  console.log(`   ✂️  구성 다듬기 전: ${before.length ? before.join(" / ") : "코드 검사 문제 없음"}`);
  const known = `${sourceText}\n${idea.title}`;
  let feedback = "";
  // 길이·문장 수가 조금 벗어난 것뿐이면 버리지 않고 남겨 뒀다가, 끝까지 합격이 없을 때 쓴다
  let spare: Seg[] | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await generateStructured({
      schema: EditSchema,
      system: SYSTEM,
      user:
        `[제목] ${idea.title}\n[썸네일] ${idea.thumbTitle.replace(/\n/g, " ")}\n\n[원문]\n${sourceText.slice(0, 24_000)}\n\n[초안]\n` +
        script.segments.map((s) => s.text).join(" ") +
        feedback,
      temperature: 0.9,
      maxRetries: 1,
      preferModel: "gemini-flash-latest", // 가벼운 모델(lite)은 이야기 순서를 거의 못 바꾼다(1/1 시험 비교)
    });
    trimToLength(res);
    const segs = assemble(res);
    const n = segs.length;
    const issues = structureIssues(segs);
    if (segs.some((s) => !s.text || !s.textEn || !s.visualQuery)) issues.push("빈 필드가 있음");
    if (res.answeredAt < n * 0.5) issues.push("첫 문장의 답이 절반도 되기 전에 나옴");
    const flagged = findSensitiveTerms(segs.flatMap((s) => [s.text, s.textEn]));
    if (flagged.length) issues.push(`쓰면 안 되는 표현: ${flagged.join(", ")}`);
    // 투표 번호(1번·2번)는 숫자 대조에서 뺀다
    const nums = numbersInText(segs.map((s) => dropKnownMonths(dropKnownCenturies(s.text.replace(/[12]번 /g, ""), known), known)).join("\n")).filter((x) => !numberInSource(x, known));
    if (nums.length) issues.push(`원문에 없는 숫자: ${nums.join(", ")}`);
    if (!issues.length) {
      script.segments = segs;
      console.log(`   ✅ 구성 다듬기 적용(${attempt + 1}회차, ${segs.reduce((s, x) => s + x.text.length, 0)}자): 첫 문장 "${segs[0].text}" | 궁금증 "${res.plan.openQuestion}" → ${res.answeredAt}/${n}번째 문장에서 답`);
      return true;
    }
    const chars = segs.reduce((s, x) => s + x.text.length, 0);
    const soft = issues.every((x) => /^(첫 문장이 \d+자라|글자수|문장 \d+개)/.test(x));
    if (soft && segs[0].text.length <= 55 && chars >= 650 && chars <= STRUCT_MAX && n >= 18) {
      if (!spare || segs[0].text.length < spare[0].text.length) spare = segs;
    }
    console.warn(`   ⚠️ 구성 다듬기 ${attempt + 1}회차 불합격: ${issues.join(" / ")}`);
    if (chars > STRUCT_MAX) issues.push(`body 에서 곁가지 문장 ${Math.ceil((chars - 880) / 33)}개를 통째로 지워라(다른 문장은 늘리지 마라)`);
    feedback = `\n\n[직전 시도에서 고칠 점 — 나머지 좋은 문장은 살려라]\n- ${issues.join("\n- ")}\n[직전 시도]\n${segs.map((s, i) => `${i + 1}. ${s.text}`).join("\n")}`;
  }
  if (spare) {
    script.segments = spare;
    console.log(`   ✅ 구성 다듬기 적용(길이만 조금 벗어난 안): 첫 문장 "${spare[0].text}"`);
    return true;
  }
  console.warn("   ⚠️ 구성 다듬기 불합격 — 원래 대본으로 진행");
  return false;
}

/** 길면 곁가지(optional) 문장부터 뒤에서 뺀다. Gemini 큰 모델은 길이 지시를 받아도 970~990자로 돌려준다(1/1 시험 3회 연속). */
function trimToLength(res: z.infer<typeof EditSchema>): void {
  const total = () => assemble(res).reduce((s, x) => s + x.text.length, 0);
  for (let i = res.body.length - 1; i >= 3 && total() > STRUCT_TARGET_MAX; i--) {
    if (!res.body[i].optional || i + 1 === res.answeredAt) continue;
    res.body.splice(i, 1);
    if (i + 1 < res.answeredAt) res.answeredAt--;
  }
}

/** 투표·마지막 문장은 코드가 정해진 꼴로 붙인다(모델이 '1번 …, 2번 …으로 나뉜다'처럼 써서 카드가 깨지는 것 방지) */
function assemble(res: z.infer<typeof EditSchema>): Seg[] {
  const body: Seg[] = res.body.map(({ wonder: _w, ...s }) => ({ ...s, text: period(clean(s.text)), textEn: clean(s.textEn) }));
  // 장면 번호는 앞에서부터 다시 매긴다. 문장마다 장면이 바뀌면(13개 초과) 번호를 비워 자동 묶음에 맡긴다
  let scene = -1;
  let prev: number | undefined;
  for (const s of body) {
    if (scene < 0 || s.scene !== prev) scene++;
    prev = s.scene;
    s.scene = scene;
  }
  const last = body[body.length - 1];
  const tail = { emphasis: "normal" as const, visualQuery: last?.visualQuery ?? "", scene: scene + 1 };
  const opt = (t: string) => clean(t).replace(/^[12]번\s*/, "").replace(/[,.!?]/g, "").trim();
  const v = res.vote;
  const out: Seg[] = [
    ...body,
    { ...tail, text: `${clean(v.question).replace(/[.?!]*$/, "?")} 1번 ${opt(v.option1)}, 2번 ${opt(v.option2)}.`, textEn: `${clean(v.questionEn).replace(/[.?!]*$/, "?")} 1: ${opt(v.option1En)}. 2: ${opt(v.option2En)}.` },
    { ...tail, text: period(clean(res.closing.text)), textEn: clean(res.closing.textEn) },
  ];
  if (scene + 2 > 14) for (const s of out) delete s.scene;
  return out;
}

const clean = (s: string) => (s ?? "").replace(/\\+n|<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim();
const period = (s: string) => (s && !/[.!?…]$/.test(s) ? `${s}.` : s);
/** 원문에 영어 달 이름으로 있는 'N월'은 숫자 대조에서 뺀다 */
export const dropKnownMonths = (t: string, source: string) => t.replace(/(\d{1,2})월/g, (m, n) => (monthInSource(Number(n), source) ? "" : m));
