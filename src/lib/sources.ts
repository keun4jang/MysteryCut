/**
 * 사실 검증용 원문 수집 — 위키미디어 자매 프로젝트 API (무료·무제한, 키 불필요).
 *
 * 지금까지는 소재 발굴부터 대본까지 LLM 한 번의 호출로 만들었다. 실존 사건·
 * 판결·사망을 다루면서 출처 대조가 0회였다는 뜻이고, 실제로 "이거 사기라고
 * 밝혀진 건 왜 얘기 안 해요" 같은 댓글이 달렸다. 롱폼은 10분 내내 사실을
 * 나열하므로 이 위험이 몇 배로 커진다.
 *
 * 그래서 대본을 쓰기 전에 사건 원문을 받아오고, 대본은 그 원문에 근거해서만
 * 쓰게 한다. 유료 검색 API 를 쓸 수 없으므로(비용 0 원칙) 위키백과를 쓴다.
 * 완벽한 1차 사료는 아니지만, 연도·인명·지명·결말이 통째로 지어내진 것을
 * 막는 것만으로도 신뢰도가 크게 오른다. 문서에 걸린 외부 링크를 함께 모아
 * 설명란 참고자료로 노출해 '독자적 조사'의 근거도 남긴다.
 *
 * ★위키백과만으로는 소재가 마른다(2026-08-25 실측: 후보 4개 중 3개가 원문
 * 미달로 탈락). 그래서 같은 라이선스(CC BY, 상업적 재사용 허용)·같은 API
 * 형태를 쓰는 자매 프로젝트도 함께 뒤진다:
 *   위키뉴스 — 사건 당시 보도 기사. 짧지만 위키백과에 아직 문서가 없는
 *              사건(특히 미제사건)의 유일한 원문인 경우가 있다.
 *   위키문헌 — 조선왕조실록 국역본 등 원문 그대로의 1차 사료.
 * 검증(2026-08-25): en.wikinews.org 검색으로 "Television appeal for 1984
 * murder in Bath, England" 같은 실제 미제사건 기사를 확인했고, 세 프로젝트
 * 모두 같은 TextExtracts 확장(prop=extracts)이 켜져 있어 기존 fetchDoc 로직을
 * 그대로 재사용할 수 있다.
 */
import { z } from "zod";
import { generateStructured } from "./llm.js";

const UA = "MysteryCutBot/1.0 (https://github.com/keun4jang/MysteryCut; educational mystery documentary channel)";

/** 위키미디어 자매 프로젝트 — 전부 같은 api.php 형태, 같은 CC BY 라이선스 */
export type WikiProject = "wikipedia" | "wikinews" | "wikisource";
const PROJECT_DOMAIN: Record<WikiProject, string> = {
  wikipedia: "wikipedia.org",
  wikinews: "wikinews.org",
  wikisource: "wikisource.org",
};
const PROJECT_LABEL_KO: Record<WikiProject, string> = {
  wikipedia: "위키백과",
  wikinews: "위키뉴스",
  wikisource: "위키문헌",
};

export interface SourceDoc {
  title: string;
  url: string;
  lang: "ko" | "en";
  project: WikiProject;
  /** 문서 본문(평문). 프롬프트에 넣기 위해 길이를 자른다 */
  extract: string;
  /** 문서에 걸린 외부 참고 링크 (설명란 인용용) */
  references: string[];
}

/** 문서 1건에서 가져올 본문 최대 길이 (프롬프트 토큰 보호) */
const MAX_EXTRACT = 12_000;
/** 전체 합계 상한 */
const MAX_TOTAL = 30_000;

/**
 * 관련성 검사 — 위키백과 검색은 어떤 질의에도 '뭔가'를 돌려준다.
 * 실측(2026-08): "헬렌 브랙" → '1953년 미술', 존재하지 않는 사건명 → '증강 현실'.
 * 무관한 문서를 '사건 원문'이라고 프롬프트에 넣으면 검증이 아니라 오염이 된다.
 * 그래서 검색어의 고유 토큰이 문서 제목이나 도입부에 실제로 있는지 확인한다.
 */
const STOP_TOKENS = new Set([
  "사건", "미스터리", "실종", "사망", "의문사", "괴담", "전설", "실화", "진실",
  "case", "cases", "mystery", "mysteries", "disappearance", "disappeared",
  "murder", "murders", "death", "incident", "unsolved", "the", "of", "and",
]);

function norm(s: string): string {
  return s.toLowerCase().replace(/[^0-9a-z\uac00-\ud7a3]+/g, " ").trim();
}

function queryTokens(s: string): string[] {
  return norm(s)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_TOKENS.has(t));
}

/**
 * 제목 적중을 필수로 본다.
 *
 * 도입부 적중만으로 통과시켰더니 "헬렌 브랙" 검색에 '1953년 미술' 문서가
 * 뚫렸다(그 문서에 헬렌 프랑켄탈러와 브라크가 등장해 두 토큰이 다 걸렸다).
 * 사건 문서라면 사건 이름이 제목에 있는 것이 정상이므로 제목을 필수 조건으로
 * 둔다. 이러면 제목이 많이 다른 좋은 사건을 놓칠 수 있지만, 그때는 호출부가
 * 다른 사건을 고르면 그만이다. 틀린 원문을 '검증된 사실'로 넣는 쪽이 훨씬 나쁘다.
 */
function scoreOne(query: string, titleN: string, leadN: string): { ok: boolean; score: number } {
  const qt = queryTokens(query);
  if (!qt.length) return { ok: false, score: 0 };
  let titleHits = 0;
  let score = 0;
  for (const t of qt) {
    if (titleN.includes(t)) {
      titleHits += 1;
      score += 2;
    } else if (leadN.includes(t)) {
      score += 1;
    }
  }
  // 검색어가 2토큰 이상이면 제목에도 2토큰 이상 걸려야 한다. 예전엔 2토큰
  // 검색어는 1토큰 적중으로 통과시켜 "Julian Pearce" 검색에 'Julian Assange',
  // "Adam Steyn" 검색에 크리켓 선수 'Dale Steyn' 문서가 원문으로 뚫렸다(2026-09-28·10-02 실측).
  const ok = titleHits >= Math.min(2, qt.length);
  return { ok, score };
}

/**
 * 관련성은 '이 문서를 찾아낸 검색어' 하나가 아니라 **전체 검색어**로 판정한다.
 *
 * 실측 버그(2026-08-19): 영어 검색어 "Bobby Dunbar" 로 한국어 위키를 검색해
 * 정답 문서인 '바비 던바 실종 사건'을 찾았는데, 한글 제목에 ASCII 토큰이
 * 없다는 이유로 탈락시켰다. 검색어 목록에는 한국어 표기도 함께 들어오므로
 * 그중 하나라도 제목에 걸리면 관련 문서로 본다.
 */
export function isRelevant(
  terms: string[],
  title: string,
  extract: string,
): { ok: boolean; score: number } {
  // 목록 문서는 사건 문서가 아니다('대한민국의 철도 사고 목록', 'List of Japanese serial killers').
  if (/^lists? of\b|목록$/i.test(title.trim())) return { ok: false, score: 0 };
  const titleN = norm(title);
  const leadN = norm(extract.slice(0, 1500));
  let best = { ok: false, score: 0 };
  for (const t of terms) {
    const r = scoreOne(t, titleN, leadN);
    if (r.ok && !best.ok) best = r;
    else if (r.ok === best.ok && r.score > best.score) best = r;
  }
  return best;
}

async function api(
  project: WikiProject,
  lang: string,
  params: Record<string, string>,
): Promise<unknown> {
  const qs = new URLSearchParams({ format: "json", origin: "*", ...params });
  // 타임아웃을 안 걸면 Node fetch 기본 대기가 300초라, 검색어 하나가 매달릴
  // 때마다 5분씩 샌다(프로젝트 3 × 언어 2 × 검색어 4 = 최악 24회). 위키미디어
  // API 는 정상일 때 1~2초면 답하므로 15초면 충분히 관대하다. 실패는 호출부의
  // 검색어별 try/catch 가 받아서 다음 후보로 넘어간다.
  const res = await fetch(`https://${lang}.${PROJECT_DOMAIN[project]}/w/api.php?${qs}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${project} ${lang} HTTP ${res.status}`);
  return res.json();
}

/** 검색어로 문서 제목 후보를 찾는다 */
async function searchTitles(
  project: WikiProject,
  lang: string,
  query: string,
  limit = 2,
  offset = 0,
): Promise<string[]> {
  const json = (await api(project, lang, {
    action: "query",
    list: "search",
    srsearch: query,
    srlimit: String(limit),
    sroffset: String(offset),
    // 분류 검색은 관련도 순서가 뜻이 없으니 매번 다른 문서가 나오게 섞는다
    ...(query.startsWith("incategory:") ? { srsort: "random" } : {}),
  })) as { query?: { search?: Array<{ title: string }> } };
  return (json.query?.search ?? []).map((s) => s.title);
}

/** 문서 본문(평문)과 외부 링크를 받는다 */
async function fetchDoc(
  project: WikiProject,
  lang: "ko" | "en",
  title: string,
): Promise<SourceDoc | null> {
  const json = (await api(project, lang, {
    action: "query",
    prop: "extracts|extlinks",
    explaintext: "1",
    redirects: "1",
    ellimit: "40",
    titles: title,
  })) as {
    query?: {
      pages?: Record<
        string,
        { title?: string; extract?: string; extlinks?: Array<{ "*": string }> }
      >;
    };
  };
  const page = Object.values(json.query?.pages ?? {})[0];
  const extract = page?.extract?.trim();
  if (!extract || extract.length < 400) return null; // 토막글은 검증에 쓸모없다

  // 참고자료로 쓸 만한 외부 링크만 (위키미디어 내부·아카이브 봇 링크 제외)
  const references = (page?.extlinks ?? [])
    .map((l) => l["*"])
    .filter((u) => /^https?:\/\//i.test(u))
    .filter((u) => !/wikimedia|wikidata|wikipedia|archive\.org\/wayback|doi\.org\/10\.\d+\/zenodo/i.test(u))
    .slice(0, 4);

  const domain = PROJECT_DOMAIN[project];
  return {
    title: page?.title ?? title,
    url: `https://${lang}.${domain}/wiki/${encodeURIComponent((page?.title ?? title).replace(/ /g, "_"))}`,
    lang,
    project,
    extract: extract.slice(0, MAX_EXTRACT),
    references,
  };
}

/** 원문 탐색 순서 — 위키백과가 가장 신뢰도 높은 1차 후보, 나머지는 보충용 */
const SEARCH_ORDER: WikiProject[] = ["wikipedia", "wikinews", "wikisource"];

/**
 * 검색어 목록으로 원문을 모은다. 위키백과 → 위키뉴스 → 위키문헌 순으로,
 * 각 프로젝트 안에서는 한국어 문서를 먼저 찾고 없거나 짧으면 영어로.
 * 실패는 조용히 넘긴다 — 출처가 하나도 없으면 호출부가 다른 사건을 고르게 한다.
 */
/**
 * 제목 토큰이 맞아도 사건 문서가 아닐 수 있다 — 'Macquarie Island'(섬 지리 문서)가
 * '맥쿼리섬 탐험대 실종'의 원문으로, 'Edward Pakenham'(장군 전기)이 '파켄햄 가문의
 * 숨겨진 혈통'의 원문으로 들어갔다(2026-09-28·30 실측). 토큰 규칙으로는 못 거르니
 * 문서마다 "이 사건 자체를 다루는가"를 Gemini 에 한 번에 묻는다.
 * 호출이 실패하면 원문을 쓰지 않는다 — 지어낸 사건을 내보내는 것보다 회차를 넘기는 게 낫다.
 */
const CaseMatchSchema = z.object({
  verdicts: z.array(z.object({ index: z.number(), about: z.boolean(), reason: z.string() })),
});

async function keepDocsAboutCase(
  docs: SourceDoc[],
  caseInfo: CaseInfo,
): Promise<SourceDoc[]> {
  if (!docs.length) return docs;
  let verdicts: z.infer<typeof CaseMatchSchema>["verdicts"];
  try {
    ({ verdicts } = await generateStructured({
      schema: CaseMatchSchema,
      system:
        "너는 사실 검증 담당이다. 각 문서가 주어진 사건(같은 인물·같은 장소·같은 시기의 바로 그 사건)을 직접 서술하는지만 판정한다. " +
        "인물 전기·지리·개념·목록 문서이거나, 이름만 비슷한 다른 사람·다른 사건이면 about=false. 사건이 존재하는지 의심스러우면 about=false." +
        // 감동 편은 주인공의 행적 자체가 이야기라 본인 전기가 가장 맞는 원문이다(10/3 드라이런: 이태석 신부 문서가 '인물 전기'라 탈락)
        (caseInfo.protagonistBioOk
          ? " 단, 개요의 주인공 본인을 다룬 전기 문서이고 개요의 그 행적이 문서에 나오면 about=true. 이름만 같은 다른 사람(예: 같은 이름의 운동선수·정치인)은 여전히 false."
          : ""),
      user:
        `[사건] ${caseInfo.title}\n[개요] ${caseInfo.premise}\n\n` +
        docs.map((d, i) => `[문서 ${i}] 제목: ${d.title}\n도입부: ${d.extract.slice(0, 1200)}`).join("\n\n") +
        `\n\n문서마다 {index, about, reason(한 문장)} 를 verdicts 로 답하라.`,
      temperature: 0,
      maxRetries: 2,
    }));
  } catch (e) {
    console.warn(`  ⚠️ 원문-사건 일치 확인 실패 — 원문을 쓰지 않음: ${e instanceof Error ? e.message : e}`);
    return [];
  }
  const kept = docs.filter((d, i) => {
    const v = verdicts.find((x) => x.index === i);
    if (v?.about) return true;
    console.log(`  ↩︎ 사건과 무관한 원문 제외: "${d.title}" (${v?.reason ?? "판정 없음"})`);
    return false;
  });
  // 통과만 하고 아무 로그가 없으면 이 판정이 실제로 돌았는지 로그로 확인할 수 없다(10/2 드라이런).
  console.log(`  ✅ 원문-사건 일치 확인: ${docs.length}건 중 ${kept.length}건 통과`);
  return kept;
}

const ControversySchema = z.object({ controversial: z.boolean(), reason: z.string() });

/**
 * 감동 실화 편 전용 — 주인공의 선행 자체에 논란이 있는 소재를 걸러낸다.
 *
 * 2026-10-03 드라이런에서 폴 루세사바기나('호텔 르완다' 실제 인물, 생존)가 뽑혔고 대본이
 * 그를 영웅으로만 그렸다. 원문에는 생존자들의 반론과 테러 혐의 유죄 판결이 있는데,
 * '논란이 있으면 함께 말하라'는 프롬프트 규칙만으로는 지켜지지 않았다. 감동 편은 미화가
 * 곧 사실 왜곡이므로, 원문을 읽혀서 논란이 있으면 그 소재를 아예 쓰지 않는다.
 * 판정이 실패해도 논란이 있는 것으로 본다(확인 못 한 영웅담을 내보내지 않는다).
 *
 * @returns 쓰면 안 되는 이유(문자열) — 문제없으면 null
 */
export async function warmStoryControversy(
  docs: SourceDoc[],
  caseInfo: { title: string; premise: string },
): Promise<string | null> {
  try {
    const v = await generateStructured({
      schema: ControversySchema,
      system:
        "너는 사실 검증 담당이다. '감동 실화' 영상으로 만들어도 되는지 원문만 보고 판정한다. " +
        "다음 중 하나라도 원문에 있으면 controversial=true: (1) 주인공의 선행·영웅담 자체를 반박하거나 의심하는 증언·연구·논란, " +
        "(2) 주인공의 유죄 판결·범죄 혐의·체포, (3) 주인공이 지금도 정치적 분쟁의 한쪽 당사자. " +
        "주인공과 무관한 다른 사람의 악행(그 이야기의 악역)은 해당하지 않는다. 확신이 없으면 controversial=true.",
      user:
        `[소재] ${caseInfo.title}\n[개요] ${caseInfo.premise}\n\n` +
        // 논란 대목은 문서 뒷부분('평가'·'논란' 절)에 있기 쉬워 수집한 원문을 통째로 넘긴다(MAX_EXTRACT 상한)
        docs.map((d, i) => `[원문 ${i}] ${d.title}\n${d.extract}`).join("\n\n") +
        "\n\n{controversial, reason(한 문장, 근거가 된 원문 내용)} 으로 답하라.",
      temperature: 0,
      maxRetries: 2,
    });
    console.log(`  ${v.controversial ? "↩︎" : "✅"} 감동 편 논란 확인: ${v.controversial ? "논란 있음" : "문제없음"} — ${v.reason}`);
    return v.controversial ? v.reason : null;
  } catch (e) {
    console.warn(`  ⚠️ 감동 편 논란 확인 실패 — 이 소재를 쓰지 않음: ${e instanceof Error ? e.message : e}`);
    return "논란 확인 실패";
  }
}

/**
 * 미스터리 편: 정치적으로 지금도 다투는 사건이면 쓰지 않는다(이유 문자열, 괜찮으면 null).
 * 10/13 드라이런에서 '장준하 의문사'가 뽑혀 '1번 사고, 2번 타살' 투표로 끝나는 대본이 나왔다 —
 * 국가기관 개입 의혹이 걸린 정치인·민주화 인사 의문사는 사실관계가 다퉈지고 댓글이 정치 싸움이 된다.
 */
export async function politicalControversy(
  docs: SourceDoc[],
  caseInfo: { title: string; premise: string },
): Promise<string | null> {
  try {
    const v = await generateStructured({
      schema: ControversySchema,
      system:
        "너는 채널 안전 검토 담당이다. 이 사건을 미스터리 영상으로 다뤄도 되는지 원문만 보고 판정한다. " +
        "다음 중 하나라도 해당하면 controversial=true: (1) 정치인·민주화운동가·언론인 등 정치적 인물의 죽음·실종에 국가기관·정권 개입 의혹이 걸린 사건, " +
        "(2) 진상·책임을 두고 정당·진영이 지금도 다투는 사건(국가 재난·군 사건 포함), " +
        "단 경찰 부실·강압 수사나 누명이 재심·판결로 이미 바로잡힌 사건은 진영 다툼이 아니므로 (2)에 해당하지 않는다(누명 피해자가 살아 있으면 (9)에 해당.이 예외는 (2)에만 적용되고, 정치인·정당 지도자·민주화 인사가 당사자면 재심 무죄여도 (1)에 해당한다 — 예: 조봉암·진보당 사건). " +
        "(3) 왜곡·허위 사실 유포를 법으로 처벌하는 사건(5·18 민주화운동 등), (4) 현직·생존 정치인이 당사자인 사건, " +
        "(6) 어린이·유아가 살해·유괴·납치되거나 실종된 사건(예: 매들린 매캔 실종, 상자 속 소년), 일가족 실종·살해처럼 아이가 피해자에 포함될 수 있는 사건, 미성년자가 조난·재난의 당사자이고 지금도 생존해 신원이 특정되는 사건(예: 2018년 태국 동굴 조난), 시신 훼손·식인·시간(屍姦) 등 극도로 잔혹한 사건(11/6 미야자키 쓰토무 사건이 후보로 뽑힘), " +
        // 11/8: 장르 밖 소재·생존 유명인 소재가 롱폼에 들어갔다(심야괴담회·괴담 레스토랑·7대 난제·동남 방언·차예련·김광석) — 같은 호출에서 함께 판정(Gemini 호출 수 그대로)
        "(7) 특정한 실제 역사적 사건·사고·현상·인물의 기록이 아닌 것 — 책·영화·드라마·방송 프로그램·애니메이션·게임 같은 작품, 목록, '도시 전설'·'미제 사건'·'오판' 같은 일반 개념, 수학·과학 난제, 언어·방언, " +
        "(8) 살아 있는 연예인·가수·배우·방송인·스포츠 스타가 중심인 소재, 유명인의 죽음을 둘러싸고 유족·관계자가 지금도 다투는 소재(예: 김광석 사망 의혹), 생존한 일반인의 사생활(채무·가족·연애·이혼)이 중심인 소재(예: 연예계 가족 채무 논란). " +
        "단 수십 년 전 실종·사고처럼 기록으로 남은 사건에 생존한 관계자가 있는 것만으로는 (8)에 해당하지 않는다. " +
        // 11/24 사장님 결정: 누명 피해자가 살아 있으면 사건이 오래돼도 실명·얼굴이 특정되므로 다루지 않는다(11/2 글린 시먼스가 묶음 영상에 들어감)
        "(9) 누명·오판·억울한 옥살이가 사건의 중심이고 그 피해자(누명을 쓴 사람)가 지금도 살아 있는 사건(예: 글린 시먼스 48년 옥살이, 약촌오거리 사건) — 사건이 오래됐거나 재심 무죄로 바로잡혔어도 controversial=true. 피해자가 이미 세상을 떠난 옛 사건은 해당하지 않는다. " +
        "(5) 성범죄가 사건의 중심인 사건(연쇄 성폭행·강간살인·아동 성범죄 등 — 피해자 2차 가해 소지가 커서 다루지 않는다, 10/17 사장님 결정). " +
        "★(5)는 다른 어떤 예외보다 우선한다 — 누명·조작·재심으로 바로잡힌 사건이라도 성범죄가 중심이면 controversial=true. " +
        "수백 년 전 왕실 의문사 같은 역사 논쟁, 정치와 무관한 미제 사건은 해당하지 않는다.",
      user:
        `[소재] ${caseInfo.title}\n[개요] ${caseInfo.premise}\n\n` +
        docs.map((d, i) => `[원문 ${i}] ${d.title}\n${d.extract.slice(0, 4000)}`).join("\n\n") +
        "\n\n{controversial, reason(한 문장)} 으로 답하라.",
      temperature: 0,
      maxRetries: 2,
    });
    console.log(`  ${v.controversial ? "↩︎" : "✅"} 소재 안전 확인(정치·성범죄·아동·장르·생존 유명인): ${v.controversial ? "쓰지 않음" : "문제없음"} — ${v.reason}`);
    return v.controversial ? v.reason : null;
  } catch (e) {
    // 확인 못 한 소재는 쓰지 않는다. 11/6 실제 실행: 미야자키 쓰토무(아동 연쇄 살해·시신 훼손) 원문을 Gemini 가
    // PROHIBITED_CONTENT 로 차단했는데 '통과 처리'돼 대본 단계까지 갔다. 차단 자체가 위험 소재라는 신호다.
    console.warn(`  ⚠️ 정치·성범죄 소재 확인 실패 — 이 소재를 쓰지 않음: ${e instanceof Error ? e.message : e}`);
    return "소재 안전 확인 실패";
  }
}

const SameCaseSchema = z.object({ matchIndex: z.number().int(), reason: z.string() });

/**
 * 이미 게시한 사건과 같은 사건인지 AI 로 대조(겹치면 그 게시물 제목, 아니면 null).
 * 규칙 비교(isDuplicate)는 caseKey 를 매번 다르게 짓고(gae-gu-i-boys / gaeguri-sony.. / so-yeon-homicide /
 * gaeguri-sonyeon-sagan) 제목에 연도가 없으면 못 잡는다 — 10/17 드라이런에서 개구리 소년이 네 번째로 뽑혔다.
 * 확인 실패 시엔 막지 않는다(규칙 비교가 1차 방어선).
 */
export async function sameCaseInHistory(
  caseInfo: { title: string; premise: string; caseKey: string },
  posts: Array<{ title: string; caseKey: string }>,
  /** 롱폼: 확인 실패 시 막는다(11/8 — 게이트는 실패하면 닫는다). 쇼츠는 예전대로 통과 */
  opts?: { failClosed?: boolean },
): Promise<string | null> {
  if (!posts.length) return null;
  try {
    const v = await generateStructured({
      schema: SameCaseSchema,
      system:
        "너는 중복 검사 담당이다. [후보]가 [게시 목록] 중 하나와 '같은 실제 사건·인물·현상'을 다루는지 판정한다. " +
        "제목 표현·각도가 달라도 같은 사건이면 같은 것이다(예: '와룡산에서 사라진 다섯 아이들' = '개구리 소년 사건'). " +
        "같은 유형일 뿐 다른 사건이면(다른 실종자, 다른 배) 같은 것이 아니다. 같은 게 있으면 그 번호, 없으면 -1.",
      user:
        `[후보] ${caseInfo.title} (${caseInfo.caseKey})\n${caseInfo.premise}\n\n[게시 목록]\n` +
        posts.map((p, i) => `${i}. ${p.title} (${p.caseKey})`).join("\n") +
        "\n\n{matchIndex(정수, 없으면 -1), reason(한 문장)} 으로 답하라.",
      temperature: 0,
      maxRetries: 2,
    });
    const hit = v.matchIndex >= 0 && v.matchIndex < posts.length ? posts[v.matchIndex] : null;
    console.log(`  ${hit ? "♻️" : "✅"} 이력 대조(AI): ${hit ? `이미 게시함 — ${hit.title}` : "새 사건"} — ${v.reason}`);
    return hit ? hit.title : null;
  } catch (e) {
    if (opts?.failClosed) {
      console.warn(`  ⚠️ 이력 대조(AI) 실패 — 이 후보를 쓰지 않음: ${e instanceof Error ? e.message : e}`);
      return "이력 대조 실패";
    }
    console.warn(`  ⚠️ 이력 대조(AI) 실패(통과 처리): ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

interface CaseInfo {
  title: string;
  premise: string;
  /** 주인공 본인 전기 문서를 원문으로 인정(감동 편 10/3, 미스터리 쇼츠·롱폼 10/13 부터) */
  protagonistBioOk?: boolean;
}

export async function gatherSources(
  terms: string[],
  caseInfo?: CaseInfo,
): Promise<SourceDoc[]> {
  const docs = await collectSources(terms);
  return caseInfo ? keepDocsAboutCase(docs, caseInfo) : docs;
}

async function collectSources(terms: string[]): Promise<SourceDoc[]> {
  const out: SourceDoc[] = [];
  const seen = new Set<string>();
  let total = 0;
  const done = () => total >= MAX_TOTAL || out.length >= 3;

  for (const project of SEARCH_ORDER) {
    if (done()) break;
    for (const lang of ["ko", "en"] as const) {
      if (done()) break;
      for (const term of terms) {
        if (done()) break;
        const q = term.trim();
        if (!q) continue;
        try {
          const titles = await searchTitles(project, lang, q);
          for (const t of titles) {
            const key = `${project}:${lang}:${t}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const doc = await fetchDoc(project, lang, t);
            if (!doc) continue;
            const { ok, score } = isRelevant(terms, doc.title, doc.extract);
            if (!ok) {
              console.log(
                `  ↩︎ 무관한 문서 제외: "${doc.title}" (${project}/${lang}, 검색어 "${q}", 점수 ${score})`,
              );
              continue;
            }
            out.push(doc);
            total += doc.extract.length;
            break; // 검색어당 문서 1건이면 충분
          }
        } catch (e) {
          console.warn(
            `  ⚠️ ${project} 조회 실패(${lang}/${q}): ${e instanceof Error ? e.message : e}`,
          );
        }
      }
    }
  }
  return out;
}

/**
 * 소재 발굴 그라운딩용 검색어 — 장르별로 나눠 편중을 피한다.
 * '사건', '미스터리' 같은 범용어만 넣으면 위키백과 자체 안내문서(분류·목록
 * 문서)만 걸리므로, 실제 개별 사건 문서가 잘 걸리는 조합으로 골랐다.
 */
const DISCOVERY_QUERIES: Array<{ lang: "ko" | "en"; q: string }> = [
  { lang: "ko", q: "미제 사건" },
  { lang: "ko", q: "실종 사건" },
  { lang: "ko", q: "괴담" },
  { lang: "ko", q: "의문사" },
  { lang: "en", q: "unsolved murder" },
  { lang: "en", q: "unexplained disappearance" },
  { lang: "en", q: "unsolved mystery" },
  // 1/1: 늘 같은 상위 8건만 봐서 293편 만에 바닥나 세 번 연속 소재를 못 골랐다 — 위키백과 '분류'에서 무작위로 뽑는 갈래를 추가하고,
  //      채널 기준상 못 쓰는 누명·재심 검색어는 뺐다
  { lang: "en", q: 'incategory:"Ghost ships"' },
  { lang: "en", q: 'incategory:"Missing ships"' },
  { lang: "en", q: 'incategory:"Missing aircraft"' },
  { lang: "en", q: 'incategory:"Lost explorers"' },
  { lang: "en", q: 'incategory:"Unidentified decedents"' },
  { lang: "en", q: 'incategory:"Unexplained disappearances"' },
  { lang: "en", q: 'incategory:"Mass psychogenic illness"' },
  { lang: "en", q: 'incategory:"Hoaxes in science"' },
  { lang: "en", q: 'incategory:"Impostors"' },
];

/** 감동 실화(선과 악) 편용 — 의인·구조·내부고발처럼 문서로 남은 미담을 찾는 검색어 */
const WARM_DISCOVERY_QUERIES: Array<{ lang: "ko" | "en"; q: string }> = [
  { lang: "ko", q: "의인" },
  { lang: "ko", q: "구조 작전" },
  { lang: "ko", q: "이산가족" },
  { lang: "ko", q: "독립운동가" },
  { lang: "ko", q: "충견" },
  { lang: "en", q: "Righteous Among the Nations" },
  { lang: "en", q: "rescue operation" },
  { lang: "en", q: "humanitarian rescue" },
  { lang: "en", q: "survival story" },
];

/** 목록·분류 안내문서처럼 사건 자체가 아닌 문서를 걸러낸다 */
function looksLikeIndexPage(title: string): boolean {
  return /^(목록|분류|List of|Category:|Timeline of)/i.test(title) || isNonCaseTitle(title);
}

/**
 * 실제 사건·인물·현상이 아닌 문서 제목인지 — 목록·연표·작품(드라마 시즌·영화·책·애니) 문서.
 * 10/21 롱폼 후보에 'Unsolved Mysteries season 16'·'Lists of problems'·'실종자 목록'·애니메이션이 섞여
 * 슬롯 하나를 통째로 날렸다. 발굴 후보와 모델이 고른 후보 양쪽에 쓴다.
 */
export function isNonCaseTitle(title: string, caseKey?: string): boolean {
  return (
    // 11/8: 방송·작품·개념·학문 문서가 사건으로 뚫렸다(10/23 심야괴담회·넷플릭스 시리즈, 10/26 괴담 레스토랑·7대 난제, 11/2 동남 방언)
    /방송 프로그램|텔레비전 프로그램|드라마 시리즈|예능|넷플릭스|애니메이션|괴담회|레스토랑|난제|방언|miscarriage of justice|cold case|urban legend/i.test(title) ||
    (!!caseKey && isNonCaseKey(caseKey)) ||
    /^(lists? of|index of|outline of|timeline of|glossary of|category:)/i.test(title) ||
    /(목록|일람|연표)$/.test(title.trim()) ||
    /\b(season|series)\s*\d+|\bepisodes?\b|\((tv series|tv program|film|novel|book|album|song|anime|manga|video game|miniseries|documentary|web series)\)/i.test(title) ||
    /시즌\s*\d|\((드라마|영화|소설|애니메이션|만화|게임|음반|다큐멘터리)\)/.test(title) ||
    // 사건 이름이 아닌 일반 명사·프로그램명(10/31·11/2: 'Unsolved Mysteries'·'History Cold Case'·'미해결 사건'·'cold-case-disambiguation')
    /^(unsolved mysteries|unsolved murders?|unsolved|cold case|history cold case|urban legends?|mystery|mysteries|미해결 사건|미제 사건|미제사건|미스터리|도시 전설|괴담|실종)$/i.test(title.trim()) ||
    /disambiguation|동음이의/i.test(title)
  );
}

/**
 * caseKey 가 사건이 아니라 일반 개념·목록·작품을 가리키는지(11/8 — cold-case·urban-legend·miscarriage-of-justice·
 * lists-of-problems·unsolved-mysteries-season-15·school-ghost-stories-anime 가 이력에 들어갔다).
 * 'cold-case-hammarskjold-1961' 처럼 사건명이 붙은 키는 막지 않는다 — 키 전체가 일반어일 때만.
 */
const GENERIC_CASE_KEYS = new Set([
  "cold-case", "cold-cases", "urban-legend", "urban-legends", "miscarriage-of-justice", "wrongful-conviction",
  "unsolved-mysteries", "unsolved-murders", "unsolved", "mystery", "mysteries", "ghost-story", "ghost-stories",
  "disappearance", "missing-person", "missing-persons", "conspiracy-theory", "conspiracy-theories",
]);
export function isNonCaseKey(caseKey: string): boolean {
  const k = caseKey.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return (
    GENERIC_CASE_KEYS.has(k) ||
    /^(lists?|index|outline|timeline|glossary|category)-of(-|$)/.test(k) ||
    /(^|-)season-\d+(-|$)|(^|-)(anime|manga|tv-series|novel|netflix)(-|$)|disambiguation/.test(k)
  );
}

/**
 * 성범죄가 중심인 사건인지 낱말로 먼저 거른다(AI 판정 전에 코드로).
 * 10/31 실제 쇼츠: '춘천 강간살인 조작 사건'이 AI 판정에서 '재심으로 바로잡힌 사건이라 진영 다툼 아님'을 이유로 통과했다
 * — (5) 성범죄 조항을 (2) 예외가 덮어 버렸다. 제목·개요에 이런 낱말이 있으면 판정과 무관하게 버린다.
 */
export function isSexCrimeCase(title: string, premise = "", caseKey = ""): boolean {
  const t = `${title}\n${premise}\n${caseKey.replace(/-/g, " ")}`;
  // 아동 피해 살인·극도로 잔혹한 사건도 같은 이유(피해자 2차 가해·연령제한)로 코드에서 먼저 거른다(11/6)
  if (/(유아|아동|어린이|소녀|소년|여아|남아)[^\n]{0,8}(유괴|살인|살해)|연속\s*유괴|시신\s*훼손|식인|시간\s*범|child\s*(murder|killer|abduction)|cannibal|necrophil/i.test(t)) return true;
  // 11/8: 아동 시신·아동 실종·유괴(상자 속 소년 10/12, 매들린 매캔 11/4)와 화성 연쇄살인(이춘재 10/16)이 낱말 검사를 빠져나갔다
  if (
    /(?<![가-힣])(유아|아동|어린이|소녀|소년|여아|아기)[^\n]{0,8}(시신|유골|사체)|(?<![가-힣])(유아|아동|어린이|아이|아기|여아)(?:가|를|이|의|들)?(?![가-힣])[^\n]{0,6}(실종|유괴|납치)|(\d{1,2}|한|두|세|네|다섯|여섯|일곱)\s*살\s*(아이|아기|여아|소녀|소년)[^\n]{0,15}(사라|실종|유괴|납치)|(사라진|실종된|유괴된|납치된)\s*(\d{1,2}\s*살\s*|(한|두|세|네|다섯)\s*살\s*)?(아이|아기|여아|어린이)(?![가-힣]{2})/.test(t)
  ) return true;
  // 11/24: 일가족 실종(드라이런)·태국 동굴 소년 축구팀(11/21 몰아보기)이 낱말 검사를 빠져나갔다
  if (/(일가족|온\s*가족)[^\n]{0,10}(실종|살해|살인|사라|몰살)|family\s*(disappearance|murder|massacre)|tham\s*luang|태국\s*(탐\s*루앙\s*)?동굴|유소년\s*축구/i.test(t)) return true;
  // 11/24 사장님 결정: 살아 있는 누명 피해자가 중심인 사건(11/2 글린 시먼스가 묶음 영상에 들어감)
  if (/glynn\s*simmons|글린\s*시먼스|약촌\s*오거리|삼례\s*나라\s*슈퍼|낙동강\s*변\s*살인|48\s*년\s*만에\s*풀려|억울한\s*옥살이|wrongful(ly)?\s*(conviction|convicted|imprison)|exonerat/i.test(t)) return true;
  if (/화성\s*연쇄|이춘재|lee choon jae|hwaseong serial|(\d+|여러|수십)\s*명의\s*(여성|부녀자|여자)[^\n]{0,10}(해친|살해|살인)/i.test(t)) return true;
  return /강간|성폭행|성폭력|성추행|성범죄|추행|윤간|성매매|아동\s*성|rape|sexual\s*(assault|abuse|violence)|molest|pedophil/i.test(t);
}

/**
 * 제목의 'YYYY년'이 수집한 원문에 없으면 그 연도들을 돌려준다(코드 검사, LLM 없음).
 * 9/30 수에즈 키에 '1815년' 제목, 10/21 버클랜드 키에 '1869년' 제목 — 제목 연도가 원문과 어긋난 채 게시됐다.
 */
export function yearsMissingFromSource(title: string, sourceText: string): string[] {
  const years = [...title.matchAll(/(1\d{3}|20\d\d)\s*년(?!대)/g)].map((m) => m[1]);
  return [...new Set(years)].filter((y) => !sourceText.includes(y));
}

const CaseIdentitySchema = z.object({ same: z.boolean(), caseKey: z.string(), caseName: z.string() });

/**
 * 완성 원고가 실제로 다룬 사건과 caseKey·사건명이 맞는지 확인하고, 다르면 바로잡은 값을 준다(같으면 null).
 * 10/21 롱폼: 화이트홀 사건 원고가 whitechapel-murders-1888(잭 더 리퍼)로, 윌리엄 라니 원고가
 * william-buckland-tiger-1803 으로 이력에 저장됐다 — 중복 판정이 엉뚱한 사건을 기준으로 돌게 된다.
 * 확인 실패 시엔 기존 값을 그대로 쓴다(null).
 */
export async function confirmCaseIdentity(
  current: { caseKey: string; title: string },
  scriptText: string,
): Promise<{ caseKey: string; caseName: string } | null> {
  try {
    const v = await generateStructured({
      schema: CaseIdentitySchema,
      system:
        "너는 기록 담당이다. [원고]가 실제로 다룬 사건이 [등록 정보]의 사건과 같은지 판정한다. " +
        "같으면 same=true 로 등록 정보를 그대로 돌려줘라. 다르면(다른 사건·다른 인물·이름 혼동) same=false 로, " +
        "원고가 실제로 다룬 사건의 caseKey(영어 소문자 슬러그, 대표 명칭+연도, 예: 'whitehall-mystery-1888')와 caseName(한국어 사건명)을 써라.",
      user: `[등록 정보] caseKey=${current.caseKey} / 사건명=${current.title}\n\n[원고]\n${scriptText.slice(0, 3000)}\n\n{same, caseKey, caseName} 으로 답하라.`,
      temperature: 0,
      maxRetries: 2,
    });
    const key = v.caseKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (v.same || !key || key === current.caseKey) return null;
    console.log(`  🏷️  사건 식별 정정: ${current.caseKey}(${current.title}) → ${key}(${v.caseName})`);
    return { caseKey: key, caseName: v.caseName.trim() || current.title };
  } catch (e) {
    console.warn(`  ⚠️ 사건 식별 확인 실패(기존 값 유지): ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

/**
 * 실제로 위키백과(자매 프로젝트 포함)에 문서가 있는 소재 후보를 검색으로 뽑는다.
 *
 * LLM 이 기억만으로 사건명을 지어내면 나중에 gatherSources 단계에서 대부분
 * 버려진다(실측 2026-08-25: 롱폼 후보 4개 중 3개가 원문 미달로 탈락 — 물괴
 * 소동 2,975자, 저주 미스터리 1,348자, 경석 0건). 대본을 쓰기 전이 아니라
 * **소재를 고르기 전**에 실존 문서 목록을 프롬프트에 실어주면, 모델이 그중
 * 하나를 고를 때 원문 확보 성공률이 크게 오른다. 다만 목록은 참고용이지
 * 강제가 아니다 — 모델이 더 적합한 사건을 알고 있으면 그걸 써도 된다.
 *
 * 매 호출마다 검색어를 무작위로 몇 개만 골라서 써서(고정된 첫 페이지만
 * 반복해서 보여주지 않도록), 회차마다 다른 후보군이 보이게 한다.
 */
export async function discoverCandidateTitles(
  limit = 24,
  warm = false,
  queries = 4,
  /** 몰아보기 테마 검색어 — 있으면 이것만 쓴다(일반 검색어 후보는 테마와 안 맞는다) */
  themeQueries?: Array<{ lang: "ko" | "en"; q: string }>,
): Promise<string[]> {
  const pool = warm ? WARM_DISCOVERY_QUERIES : DISCOVERY_QUERIES;
  const picks = themeQueries?.length ? themeQueries : [...pool].sort(() => Math.random() - 0.5).slice(0, queries);
  const titles = new Set<string>();
  for (const { lang, q } of picks) {
    try {
      // 늘 첫 8건만 보면 이미 다룬 유명 사건만 나온다 — 첫 24건 안에서(더 뒤는 엉뚱한 문서가 섞임). 테마 검색은 관련도가 먼저라 처음부터
      const offset = themeQueries?.length || q.startsWith("incategory:") ? 0 : Math.floor(Math.random() * 3) * 8;
      let found = await searchTitles("wikipedia", lang, q, 8, offset);
      if (!found.length && offset) found = await searchTitles("wikipedia", lang, q, 8);
      for (const t of found) {
        // 골라도 바로 버려질 소재(성범죄·아동 피해)는 목록에 올리지 않는다
        if (!looksLikeIndexPage(t) && !isSexCrimeCase(t)) titles.add(t);
      }
    } catch (e) {
      console.warn(`  ⚠️ 소재 후보 검색 실패(${lang}/${q}): ${e instanceof Error ? e.message : e}`);
    }
    if (titles.size >= limit) break;
  }
  return [...titles].slice(0, limit);
}

/** 프롬프트에 붙일 원문 블록 */
export function sourcesPromptBlock(docs: SourceDoc[]): string {
  if (!docs.length) return "";
  const body = docs
    .map(
      (d, i) =>
        `[출처 ${i + 1}] ${d.title} (${d.lang === "ko" ? "한국어" : "영문"} ${PROJECT_LABEL_KO[d.project]})\n${d.extract}`,
    )
    .join("\n\n---\n\n");
  return [
    "",
    "[★★사건 원문 — 대본의 사실은 전부 여기서만 가져와라]",
    "아래는 이번 사건에 대해 실제로 수집한 백과사전 원문이다. 대본에 쓰는 연도·인명·지명·",
    "수사 경과·판결·결말은 **반드시 이 원문에 적힌 것만** 사용하라. 원문에 없는 사실을",
    "지어내지 마라. 원문과 충돌하는 내용을 쓰지 마라.",
    "- 원문에 '조작으로 밝혀졌다', '해명됐다', '~로 결론났다'는 내용이 있으면 반드시 대본 후반에 포함하라. 이걸 빼면 시청자가 댓글로 지적한다.",
    "- 원문에 없어서 확인이 안 되는 대목은 단정하지 말고 '기록에 남아 있지 않다'고 말하거나 아예 빼라.",
    "- 원문이 추측·설이라고 표시한 것은 사실처럼 쓰지 말고 '~라는 주장이 있다'로 처리하라.",
    "",
    body,
    "",
  ].join("\n");
}

/**
 * 영상 1챕터 오프너의 '기록 출처' 배지 문구 — 실제로 쓴 위키미디어 프로젝트 이름만.
 * 예: "위키백과" / "위키백과 · 위키뉴스". 문서가 없으면 "".
 */
export function sourceProjectLabel(docs: SourceDoc[]): string {
  const seen: WikiProject[] = [];
  for (const d of docs) if (!seen.includes(d.project)) seen.push(d.project);
  return seen.map((p) => PROJECT_LABEL_KO[p]).join(" · ");
}

/** 설명란·캡션에 붙일 참고자료 목록 */
export function sourcesCitation(docs: SourceDoc[]): string {
  if (!docs.length) return "";
  const lines: string[] = ["주요 참고 자료"];
  let n = 1;
  for (const d of docs) {
    lines.push(`${n++}. ${d.title} — ${d.url}`);
    for (const r of d.references.slice(0, 2)) lines.push(`${n++}. ${r}`);
  }
  lines.push("");
  lines.push("영상 속 인물·장소 이미지는 실제 사건 자료가 아닌 내용 이해를 위한 자료 이미지입니다.");
  // 위키미디어 문서는 CC BY-SA 4.0 이라 출처·라이선스·변경 사실을 밝혀야 한다.
  // 합성 음성은 유튜브가 '시청자에게 알리길 기대'한다고 밝힌 부분이다(TeamYouTube FAQ).
  lines.push(
    "위 위키미디어 문서(CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/deed.ko)를 바탕으로 요약·재구성했으며, 이 원고도 같은 조건(CC BY-SA 4.0)으로 이용할 수 있습니다.",
  );
  lines.push("내레이션은 AI 합성 음성입니다.");
  return lines.join("\n");
}
