import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.js";
import type { StoryIdea } from "../types.js";

/** 게시 이력 1건 */
export interface HistoryPost {
  caseKey: string; // 정규화된 사건 식별자
  title: string;
  premise?: string;
  at: string; // ISO 날짜 (YYYY-MM-DD)
  /** 이 게시물에 쓴 해시태그 (다음 게시에서 같은 세트 반복 방지) */
  hashtags?: string[];
  /** 소재 각도 이름(예: '감동 실화(선과 악)') — 각도별 성과 비교용 */
  angle?: string;
  // ↓ 11/8 추가(전부 선택 필드 — 옛 항목은 없음). 쇼츠↔롱폼 구분·시드 쇼츠 추적·원문 URL 중복 검사용
  format?: "short" | "longform";
  videoId?: string;
  /** 단일 사건 롱폼의 원본 쇼츠 videoId */
  sourceShort?: string;
  /** 주 원문(위키백과 등) URL — 다른 caseKey 로 같은 문서를 다시 쓰는 것을 막는다 */
  sourceUrl?: string;
  /** 몰아보기 테마 id(variety.ts COMPILATION_THEMES) */
  theme?: string;
  mode?: "single" | "compilation";
  /** 쇼츠 배경: 동물 캐릭터 그림을 썼는지(11/13~ 3주 비교 시험) */
  visual?: "animal" | "photo" | "toon";
  /** 쇼츠 제목·첫 3초 시험 배정(11/24~ 10편) */
  titleTest?: "twist" | "control";
  /** 쇼츠 영어 자막 시험 배정(제목 시험 다음 10편) */
  captionTest?: "noEn" | "control";
}

/** appendPost 의 추가 기록 필드 */
export type HistoryExtra = Pick<HistoryPost, "format" | "videoId" | "sourceShort" | "sourceUrl" | "theme" | "mode" | "visual" | "titleTest" | "captionTest">;

/**
 * 롱폼 항목인가. 새 항목은 format 으로, 옛 항목(format 없음)은 제목의 '｜분류' 꼬리표로 판단한다
 * (옛 롱폼 단일·몰아보기 사건 제목은 전부 '…｜미제사건 기록' 꼴, 쇼츠 제목엔 ｜ 가 없다).
 */
export function isLongformPost(p: HistoryPost): boolean {
  if (p.format) return p.format === "longform";
  return /[｜|]/.test(p.title);
}
interface HistoryFile {
  posts: HistoryPost[];
}

const HISTORY_PATH = path.join(config.paths.root, "data", "history.json");

/** 사건 식별자 정규화 (대소문자·공백·특수문자 무시) */
export function normalizeKey(key: string): string {
  return key
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function loadHistory(): Promise<HistoryFile> {
  let raw: string;
  try {
    raw = await fs.readFile(HISTORY_PATH, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { posts: [] }; // 파일 없음 → 정상적인 빈 이력
    throw e; // 그 외(권한 등)는 '빈 이력'으로 위장하지 않고 그대로 실패시킨다
  }
  // ★파일은 있는데 JSON 이 깨졌으면(잘린 쓰기, 수기 편집 실수) 절대 '빈 이력'으로
  // 위장하지 않는다 — 위장하면 그 실행의 중복 회피가 통째로 사라지고, 이어서
  // appendPost 가 빈 이력에 새 항목 1건만 써서 commitPostHistory 가 그걸 원격에
  // 그대로 push 해 90여 건의 게시 이력을 1건짜리로 영구 대체할 수 있다(감사에서
  // 확인된 연쇄 파괴 경로). 손상은 파이프라인을 죽여서 사람이 알아채게 한다.
  let parsed: Partial<HistoryFile>;
  try {
    parsed = JSON.parse(raw) as Partial<HistoryFile>;
  } catch (e) {
    throw new Error(
      `data/history.json 파싱 실패 — 파일이 손상된 것으로 보입니다(빈 이력으로 위장하지 않고 중단합니다): ${e instanceof Error ? e.message : e}`,
    );
  }
  return { posts: Array.isArray(parsed.posts) ? parsed.posts : [] };
}

/** 이미 게시된 사건 식별자 집합 (정규화됨) */
export function usedKeySet(hist: HistoryFile): Set<string> {
  return new Set(hist.posts.map((p) => normalizeKey(p.caseKey)));
}

/** LLM 프롬프트에 넘길 '최근 사용 소재' 요약 (caseKey + 제목 + 최근 해시태그) */
export function recentAvoidList(
  hist: HistoryFile,
  // 전체 이력. 80건만 넘기던 때 오래된 유명 사건(타마무 슈드·댜틀로프·이스달 여인)을 모델이 계속 다시 골랐다(10/13).
  n = 1000,
): { caseKeys: string[]; titles: string[]; recentHashtags: string[]; rejected?: string[] } {
  const recent = hist.posts.slice(-n);
  // 해시태그는 최근 5개 게시물 것만 (그 이전 반복은 자연스러움)
  const recentTags = hist.posts.slice(-5).flatMap((p) => p.hashtags ?? []);
  return {
    caseKeys: recent.map((p) => p.caseKey),
    titles: recent.map((p) => p.title),
    recentHashtags: [...new Set(recentTags)],
  };
}

/**
 * caseKey 에서 '사건을 특정하는 이름 토큰'만 추린다.
 * LLM 이 같은 사건에 helen-brach-1977 / helen-brach-disappearance-1977 처럼
 * 수식어만 다른 슬러그를 만드는 일이 실제로 있어(2026-08-18 실측),
 * 완전 일치 비교만으로는 중복이 뚫린다. 장르·지역 같은 범용 단어를 걷어내고
 * 남는 고유명 토큰으로 비교한다.
 */
const GENERIC_KEY_TOKENS = new Set([
  // 장르·사건 유형
  "mystery", "mysteries", "case", "cases", "incident", "affair", "scandal",
  "disappearance", "disappear", "missing", "vanish", "vanished", "vanishing",
  "murder", "murders", "death", "deaths", "killing", "unsolved", "cold",
  "haunted", "haunting", "ghost", "curse", "cursed", "strange", "bizarre",
  "secret", "secrets", "hidden", "double", "life", "identity",
  "estate", "inheritance", "will", "fortune", "money", "fraud", "scam",
  "court", "trial", "verdict", "ruling", "lawsuit", "legal",
  "family", "wife", "husband", "widow", "heir", "heiress",
]);
// 지역명은 걸러내지 않는다 — seoul-fire-1971 vs daegu-fire-1971 처럼
// 지역이 사건을 가르는 유일한 단서인 경우가 있다.

function keyNameTokens(key: string): Set<string> {
  return new Set(
    normalizeKey(key)
      .split("-")
      .filter((t) => t.length >= 3 && !/^\d+$/.test(t) && !GENERIC_KEY_TOKENS.has(t)),
  );
}

/** 짧은 편집 거리(오타 허용) — 'merdith' ↔ 'meredith'(10/15 감동 편이 10/4 와 같은 사건으로 재게시됨) */
function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** 같은 고유명 토큰인가 — 완전 일치, 또는 5자 이상에서 철자 1자(8자 이상은 2자) 차이 */
function sameToken(a: string, b: string): boolean {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 5 || Math.abs(a.length - b.length) > 2) return false;
  return editDistance(a, b) <= (n >= 8 ? 2 : 1);
}

function keyYear(key: string): string | null {
  // 조선 시대 소재는 1473 같은 연도도 나온다 — 1000~2099 전체를 연도로 인식
  const m = normalizeKey(key).match(/\b(1\d{3}|20\d\d)\b/);
  return m ? m[1] : null;
}

/**
 * 두 caseKey 가 사실상 같은 사건을 가리키는지 (수식어 차이 무시).
 * '강한 겹침' = 한쪽 고유명 집합이 다른 쪽에 온전히 포함되거나(수식어만 추가된
 * 경우), 고유명이 2개 이상 겹치는 경우. 고유명 1개만 겹치는 건(fire 등 소재
 * 명사 하나) 같은 사건의 증거로 약해서 오탐을 낳으므로 제외한다.
 * 연도가 양쪽에 있으면 반드시 일치해야 한다(1473 흉가 vs 1616 흉가는 다른 사건).
 */
export function isSameCase(a: string, b: string): boolean {
  const na = normalizeKey(a);
  const nb = normalizeKey(b);
  if (na === nb) return true;
  // 키 전체 철자 2자 이내 차이 + 연도 같음(둘 다 없음 포함) — 오타 키(merdith↔meredith). 짧은 키는 오탐이 커서 10자 이상만
  {
    const ya = keyYear(a);
    const yb = keyYear(b);
    const ba = na.replace(/\b(1\d{3}|20\d\d)\b/g, "");
    const bb = nb.replace(/\b(1\d{3}|20\d\d)\b/g, "");
    if (ya === yb && Math.min(ba.length, bb.length) >= 10 && editDistance(na, nb) <= 2) return true;
  }
  const ta = keyNameTokens(a);
  const tb = keyNameTokens(b);
  if (!ta.size || !tb.size) return false;
  const shared = [...ta].filter((t) => [...tb].some((u) => sameToken(t, u)));
  if (!shared.length) return false;
  const sharedB = [...tb].filter((u) => [...ta].some((t) => sameToken(t, u)));
  const subset = shared.length === ta.size || sharedB.length === tb.size;
  const strong = subset || shared.length >= 2;
  if (!strong) return false;
  const ya = keyYear(a);
  const yb = keyYear(b);
  if (ya && yb) return ya === yb;
  return true;
}

// 한국어 제목 비교용 — 사건을 가르지 못하는 흔한 낱말
const GENERIC_TITLE_WORDS = new Set([
  "사건", "기록", "미제사건", "미제", "역사", "진실", "정체", "비밀", "미스터리", "실종", "사라진", "사라졌나", "사라졌을까",
  "발견된", "발견", "어디로", "무엇", "무엇인가", "무엇이었나", "누구", "누구였나", "어떻게", "남긴", "남은", "흔적", "흔적도",
  "없이", "마지막", "그날", "이유", "결말", "판결", "검증", "전승", "실화", "기묘한", "이상한", "의문의", "끝내",
]);
const KO_PARTICLE = /(은|는|이|가|을|를|의|에|에서|에게|으로|로|과|와|도|만|까지|부터|이었나|였나)$/;

/** 제목에서 연도와 사건을 가르는 낱말을 뽑는다 (조사 제거, ｜ 뒤 꼬리표 제외) */
function titleSignature(title: string): { year: string | null; words: string[] } {
  const head = title.split(/[｜|]/)[0];
  const year = head.match(/(1\d{3}|20\d\d)년/)?.[1] ?? null;
  const words = (head.match(/[가-힣A-Za-z]{2,}/g) ?? [])
    .map((w) => w.toLowerCase().replace(KO_PARTICLE, ""))
    .filter((w) => w.length >= 2 && !GENERIC_TITLE_WORDS.has(w));
  return { year, words: [...new Set(words)] };
}

/**
 * 제목으로 같은 사건인지 — caseKey 를 매번 다르게 지어내는 경우를 잡는다
 * (10/12 '와룡산 아이들'이 gae-gu-i-boys / gaeguri / so-yeon-homicide 로 세 번, 10/16 '훈민정음 해례본'이
 * hunminjeongeum-haerye / jeon-hyeong-pil 로 두 번 게시됨). 연도가 같고 고유 낱말이 2개 이상 겹치면 같은 사건.
 */
export function isSameTitle(a: string, b: string): boolean {
  const sa = titleSignature(a);
  const sb = titleSignature(b);
  if (!sa.year || sa.year !== sb.year) return false;
  const shared = sa.words.filter((w) => sb.words.some((v) => v === w || (w.length >= 3 && v.length >= 3 && (v.startsWith(w) || w.startsWith(v)))));
  return shared.length >= 2;
}

export function isDuplicate(hist: HistoryFile, caseKey: string, title?: string, sourceUrls?: string[]): boolean {
  const urls = new Set((sourceUrls ?? []).map(normUrl).filter(Boolean));
  return hist.posts.some(
    (p) =>
      isSameCase(p.caseKey, caseKey) ||
      (!!title && isSameTitle(p.title, title)) ||
      (!!p.sourceUrl && urls.has(normUrl(p.sourceUrl))),
  );
}

/** 위키 문서 URL 비교용 — 프로토콜·모바일 도메인·인코딩·밑줄/공백 차이 무시 */
function normUrl(u: string): string {
  let s = u.trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    /* 그대로 */
  }
  return s.toLowerCase().replace(/^https?:\/\//, "").replace(/\.m\./, ".").replace(/[_\s]+/g, " ").replace(/\/+$/, "");
}

/** 이력에 1건 추가하고 파일 저장 (게시 성공 후 호출) */
export async function appendPost(
  idea: StoryIdea,
  hashtags?: string[],
  angle?: string,
  extra?: HistoryExtra,
): Promise<void> {
  const hist = await loadHistory();
  const at = new Date().toISOString().slice(0, 10);
  const more = Object.fromEntries(Object.entries(extra ?? {}).filter(([, v]) => v !== undefined && v !== ""));
  hist.posts.push({
    caseKey: idea.caseKey,
    title: idea.title,
    premise: idea.premise,
    at,
    hashtags,
    ...(angle ? { angle } : {}),
    ...more,
  });
  await fs.mkdir(path.dirname(HISTORY_PATH), { recursive: true });
  // 제자리 writeFile 은 쓰는 도중 크래시하면 잘린 JSON을 남긴다(위 loadHistory 의
  // '손상→중단' 가드가 바로 이 상황을 겨냥한 것) — tmp 파일 + rename 으로 원자화해
  // 애초에 잘린 파일이 남을 수 없게 한다.
  const tmp = `${HISTORY_PATH}.tmp-${process.pid}`;
  await fs.writeFile(tmp, `${JSON.stringify(hist, null, 2)}\n`, "utf8");
  await fs.rename(tmp, HISTORY_PATH);
  console.log(`  🗂️  이력 저장: ${idea.caseKey} (총 ${hist.posts.length}건)`);
}
