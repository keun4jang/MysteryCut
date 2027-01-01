import { z } from "zod";
import { generateStructured } from "../lib/llm.js";
import { verifyFacts, type FactItem } from "../lib/factcheck.js";
import { numbersInText, dropKnownCenturies } from "../lib/visual/gates.js";
import { findSensitiveTerms } from "../lib/safeText.js";

/**
 * 이미 게시한 쇼츠 대본을 카드뉴스 글로 줄인다(1/1 사장님 지시 '유튜브도 카드뉴스 만들자').
 * 사실은 사실 검증을 통과해 게시된 대본에 있는 것만 쓴다 — 새 내용을 더하지 않는다.
 */
const Schema = z.object({
  cover: z.object({ line1: z.string(), line2: z.string() }),
  cards: z.array(z.string()),
  vote: z.object({ question: z.string(), option1: z.string(), option2: z.string() }),
  post: z.string(),
});
export type CardCopy = z.infer<typeof Schema>;

const SYSTEM = [
  "너는 한국어 실화 카드뉴스 편집자다. 독자는 55세 이상이 많고 휴대폰으로 본다. 받은 [대본]을 카드뉴스로 줄인다.",
  "★[대본]에 있는 사실만 쓴다. 숫자·이름·행동·감정을 새로 만들지 마라.",
  "cover: 표지 두 줄. 각 줄 12자 이내. 가장 이상한 점이 바로 보이게. 결과를 다 말하지 마라. 본문에서 답하지 않는 '정체·비밀·진실'을 내걸지 마라. 핵심 낱말 하나를 {중괄호}로 감싼다.",
  "cards: 6~7장. 내용이 없는 마무리 카드로 장수를 채우지 마라. 한 장에 한 사건, 1~2문장, 공백 포함 34~58자. 짧고 쉬운 입말 존댓말(-어요/-죠). 앞 카드를 봐야 다음 카드가 궁금해지게 순서대로. 1번째 카드에 연도와 장소. 대본에서 가장 눈에 그려지는 행동(어떻게 해냈는지)을 반드시 넣고, 숨지거나 다친 사람이 있으면 숨기지 말고 함께 쓰고, 마지막 카드는 그 뒤 어떻게 됐는지(대답·결말)로 닫는다. 준비·예고만 하는 카드는 만들지 마라. 카드마다 가장 놀라운 부분 하나만 {중괄호}로 감싼다. 낱말 하나가 아니라 4~12자 구절로, 낱말 중간에서 끊지 마라(예: {밧줄로 묶어}, {5시간을 버텼어요}). 눈에 보이는 행동·물건·숫자로 쓰고 감상('위대한', '감동적인', '놀라운 기록')은 쓰지 마라. 소리 내어 읽어 어색한 문장(주어와 서술어가 안 맞는 말)이 없게.",
  "vote: 읽은 사람끼리 의견이 갈릴 질문 하나(24자 이내)와 반대되는 선택지 두 개(각 12자 이내). 숨진 사람을 탓하지 마라.",
  "post: 게시물 본문 2~3문장, 120자 이내, 카드와 같은 입말(-어요/-죠), 마지막은 vote 에 번호로 답해 달라는 말. '전말', '확인해보세요' 같은 광고 말투 금지. 해시태그·링크·이모지 금지.",
  "'충격적/소름/놀랍게도' 금지. 자살·타살 같은 연령제한 낱말 금지.",
].join("\n");

const bare = (t: string) => t.replace(/[{}]/g, "");

/** 코드로 확인할 수 있는 문제. 비어 있으면 합격 */
export function cardIssues(c: CardCopy, script: string): string[] {
  const out: string[] = [];
  if (c.cards.length < 6 || c.cards.length > 7) out.push(`카드 ${c.cards.length}장(6~7장)`);
  c.cards.forEach((t, i) => {
    const n = bare(t).length;
    if (n < 20 || n > 64) out.push(`${i + 1}번째 카드 ${n}자(34~58자)`);
    if (/위대한|감동적|놀라운|기적|역사상/.test(t)) out.push(`${i + 1}번째 카드가 감상으로 채워짐 — 구체적 사실로`);
    if ((t.match(/\{[^}]+\}/g) ?? []).length !== 1) out.push(`${i + 1}번째 카드 강조 {…} 는 하나만`);
  });
  for (const m of c.cards.join("\n").matchAll(/\{([^}]+)\}/g)) if (m[1].length < 4) out.push(`강조 {${m[1]}} 가 너무 짧음(4~12자 구절)`);
  for (const l of [c.cover.line1, c.cover.line2]) if (bare(l).length > 14) out.push(`표지 줄 '${bare(l)}' 이 김(12자 이내)`);
  for (const o of [c.vote.option1, c.vote.option2]) if (o.length > 15) out.push(`선택지 '${o}' 가 김(12자 이내)`);
  const all = [c.cover.line1, c.cover.line2, ...c.cards, c.vote.question, c.vote.option1, c.vote.option2, c.post];
  const known = new Set(numbersInText(script).map(String));
  for (const n of numbersInText(dropKnownCenturies(all.join("\n"), script))) if (!known.has(String(n))) out.push(`대본에 없는 숫자 ${n}`);
  // 1/2 엔테베 편: 대본에 '인질 3명이 목숨을 잃었죠'가 있는데 카드는 '전원 안전하게 구조'만 남김
  if (/목숨을 잃|숨졌|숨진|사망|희생/.test(script) && /(전원|모두|다 같이|한 명도)[^.]{0,14}(구조|구출|구했|살|무사|안전)/.test(bare(all.join("\n")))) out.push("숨진 사람이 있는데 '전원/모두 구조'라고 씀 — 숨진 사람도 함께 쓰거나 '전원·모두'를 빼라");
  if (/정체|비밀|진실/.test(c.cover.line1 + c.cover.line2)) out.push("표지가 본문에 답이 없는 '정체·비밀·진실'을 내걺 — 실제로 벌어진 일로");
  if (/전말|확인해\s?보세요|습니다/.test(c.post)) out.push("게시글이 광고 말투 — -어요/-죠 입말로");
  const bad = findSensitiveTerms(all);
  if (bad.length) out.push(`쓰면 안 되는 낱말: ${bad.join(", ")}`);
  return out;
}

export async function writeCards(title: string, lines: string[]): Promise<CardCopy> {
  const script = `${title}\n${lines.join("\n")}`;
  let issues: string[] = [];
  for (let t = 0; t < 4; t++) {
    const c = await generateStructured({
      schema: Schema,
      system: SYSTEM,
      user: `[제목] ${title}\n\n[대본]\n${lines.join("\n")}${issues.length ? `\n\n★지난번 답의 문제(반드시 고쳐라): ${issues.join(" / ")}` : ""}`,
      temperature: 0.8,
    });
    issues = cardIssues(c, script);
    if (issues.length) { console.log(`   ↩︎ 다시 쓰기: ${issues.join(" / ")}`); continue; }
    const items: FactItem[] = [
      { id: "cover", text: bare(`${c.cover.line1} ${c.cover.line2}`), apply: () => { issues.push("표지가 대본과 어긋남"); } },
      ...c.cards.map((x, i): FactItem => ({ id: `k${i + 1}`, text: bare(x), apply: (f) => { issues.push(`${i + 1}번째 카드는 이렇게 고쳐야 함: ${f}`); } })),
      { id: "post", text: c.post, apply: (f) => { c.post = f; } },
    ];
    if ((await verifyFacts(items, script, title, { failClosed: true })) && !issues.length) return c;
    if (!issues.length) issues.push("대본과 어긋난 내용이 있음");
  }
  throw new Error(`카드 글 불합격: ${issues.join(" / ")}`);
}
