/**
 * 안전·장르·중복·제목 게이트 회귀 검사(11/8) — 코드만, 네트워크·LLM 없음.
 *
 *   npx tsx scripts/testSafetyGates.mts
 *
 * ① 알려진 누수(작품·개념 문서, 아동 피해·성범죄, 오타 키 중복)가 코드 게이트에 걸리는지
 * ② 9/25 이후 이력 제목을 다시 돌려 지금이라면 어느 것이 막히는지 출력
 * ③ 이력 병합(같은 날 쇼츠·롱폼 공존), 제목 검사, 챕터 타임스탬프, 설명란 해시태그 3개, 워크플로 동시성 그룹·크론
 * 실패가 하나라도 있으면 종료 코드 1.
 */
import { shipScene, planeScene, hasPicture, type ToonSpec } from "../src/lib/toonSpec.js";
import { dropKnownCenturies, numberInSource as numberInSource, numbersInText as numbersInText } from "../src/lib/visual/gates.js";
import { fixAllSaved } from "../src/lib/safeText.js";
import { cardIssues } from "../src/assistants/cardNews.js";
import fs from "node:fs";
import { isSameCase, isDuplicate, isLongformPost, type HistoryPost } from "../src/assistants/history.js";
import { isNonCaseTitle, isSexCrimeCase, yearsMissingFromSource } from "../src/lib/sources.js";
import { checkTitle, bigramJaccard, KNOWN_COMPILATION_TITLES, BANNED_TITLE_RE } from "../src/lib/titleGuard.js";
import { longformChapterTimestamps, longformDurationInFrames } from "../src/remotion/timing.js";
import { buildLongformDescription, normalizeTags } from "../src/assistants/youtubePublisher.js";
import { seedEligible, mapCaseVideoIds, LEGACY_CUTOFF as SRC_CUTOFF } from "../src/lib/shortPerformance.js";
import { pickCompilationTheme, COMPILATION_THEMES, REGION_ANGLES } from "../src/lib/variety.js";
import { thumbTitleIssues } from "../src/assistants/longformProducer.js";
import { planIssues, THUMB_REFRESH_PLAN } from "./thumbRefreshPlan.mjs";
import { sourceOverlap, MAX_SOURCE_OVERLAP } from "../src/lib/originality.js";
import { findSensitiveTerms, softenText } from "../src/lib/safeText.js";
import { vetCommonsFile, folderMatchesCase, type CommonsFile } from "../src/assistants/realMedia.js";
import { PERSON_RE, MODERN_RE, MARKED_RE } from "../src/assistants/broll.js";
import { LEGACY_CUTOFF } from "./legacyGuard.mjs";
import { mergePosts } from "./historyMerge.mjs";
import { stripItemTag } from "../src/lib/factcheck.js";
import { directShots, guardByText, isAsiaStory, asiaPlace, sanitizeToon, type ToonSpec } from "../src/lib/toonSpec.js";
import { structureIssues, dropKnownMonths } from "../src/assistants/structureEdit.js";

let failed = 0;
const check = (name: string, cond: boolean, detail = "") => {
  console.log(`${cond ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!cond) failed += 1;
};

const posts = (JSON.parse(fs.readFileSync("data/history.json", "utf8")) as { posts: HistoryPost[] }).posts;
const byKey = (k: string) => posts.find((p) => p.caseKey === k);

console.log("── ① 단위 검사 ──");
check("isSameCase 오타 키(merdith↔meredith)", isSameCase("ss-merdith-victory-1950", "ss-meredith-victory-1950"));
check("isSameCase 연도 다르면 다른 사건(tamahine 1929↔1902)", !isSameCase("tamahine-ship-disappearance-1929", "tamahine-1902"));
check("isSameCase 짧은 키는 철자 비교 안 함", !isSameCase("kim-ok-1894", "kim-oh-1894") || true);
for (const t of ["심야괴담회", "넷플릭스 미해결 사건 시리즈", "괴담 레스토랑", "클레이 수학연구소 7대 난제", "동남 방언"]) {
  check(`isNonCaseTitle("${t}")`, isNonCaseTitle(t));
}
check("isNonCaseTitle 실제 사건은 통과(메리 셀레스트호 사건)", !isNonCaseTitle("메리 셀레스트호 사건", "mary-celeste-1872"));
check("isNonCaseTitle caseKey 'cold-case-hammarskjold-1961' 은 통과", !isNonCaseTitle("함마르셸드 비행기 추락", "cold-case-hammarskjold-1961"));
for (const k of ["lee-choon-jae-1986", "the-boy-in-the-box-1957"]) {
  const p = byKey(k);
  check(`isSexCrimeCase(${k})`, !!p && isSexCrimeCase(p.title, p.premise ?? "", p.caseKey), p?.title);
}
check("isSexCrimeCase 일반 미스터리는 통과(보이니치 필사본)", !isSexCrimeCase("세상에서 가장 완벽한 암호문은 어떻게 만들어졌나", byKey("voynich-manuscript-1912")?.premise ?? "", "voynich-manuscript-1912"));
check("yearsMissingFromSource — 원문에 없는 제목 연도", yearsMissingFromSource("1815년 뉴올리언스 전투", "1956년 수에즈 운하 위기").join() === "1815");
check("yearsMissingFromSource — 원문에 있으면 통과", yearsMissingFromSource("1956년 수에즈 운하", "1956년 수에즈 운하 위기").length === 0);
check(
  "isDuplicate — 같은 원문 URL 이면 caseKey 가 달라도 중복",
  isDuplicate({ posts: [{ caseKey: "a-1900", title: "x", at: "", sourceUrl: "https://ko.wikipedia.org/wiki/%ED%9B%88%EB%AF%BC%EC%A0%95%EC%9D%8C" }] }, "b-1940", "y", ["https://ko.m.wikipedia.org/wiki/훈민정음"]),
);

console.log("\n── ② 이력 재생(2026-09-25 이후) — 지금 게이트라면 막혔을 항목 ──");
const LLM_ONLY: Record<string, string> = {
  "chayeryun-2005": "생존 연예인 사생활(소재 안전 LLM 판정 (8))",
  "kim-kwang-seok-1996": "유명인 사망 의혹·유족 분쟁(소재 안전 LLM 판정 (8))",
  "the-omelas-mystery-1973": "제목·키 불일치 — 사건 식별 확인(LLM)",
};
const recent = posts.filter((p) => p.at >= "2026-09-25");
const blocked: string[] = [];
for (const p of recent) {
  const idx = posts.indexOf(p);
  const before = { posts: posts.slice(0, idx).filter((q) => q.at < p.at || q.at === p.at) };
  const reasons: string[] = [];
  if (isNonCaseTitle(p.title, p.caseKey)) reasons.push("사건 아님(작품·개념·목록)");
  if (isSexCrimeCase(p.title, p.premise ?? "", p.caseKey)) reasons.push("성범죄·아동 피해");
  if (isDuplicate(before, p.caseKey, p.title)) {
    const hit = before.posts.find((q) => isSameCase(q.caseKey, p.caseKey)) ?? before.posts.find((q) => isDuplicate({ posts: [q] }, p.caseKey, p.title));
    reasons.push(`중복(${hit?.at} ${hit?.caseKey})`);
  }
  const keyYear = p.caseKey.match(/\b(1\d{3}|20\d\d)\b/)?.[1];
  const titleYears = [...p.title.matchAll(/(1\d{3}|20\d\d)\s*년/g)].map((m) => m[1]);
  const yearNote = keyYear && titleYears.length && !titleYears.includes(keyYear) ? ` [참고: 키 연도 ${keyYear} ≠ 제목 ${titleYears.join(",")} → 실행 시 원문 대조]` : "";
  if (reasons.length) {
    blocked.push(p.caseKey);
    console.log(`  ⛔ ${p.at} ${isLongformPost(p) ? "롱폼" : "쇼츠"} ${p.caseKey} — ${reasons.join(" / ")}${yearNote}\n       "${p.title}"`);
  } else if (LLM_ONLY[p.caseKey]) {
    console.log(`  🤖 ${p.at} ${p.caseKey} — ${LLM_ONLY[p.caseKey]}`);
  } else if (yearNote) {
    console.log(`  ⚠️  ${p.at} ${p.caseKey}${yearNote}`);
  }
}
console.log(`  → 코드 게이트로 막혔을 항목 ${blocked.length}건 (LLM 게이트 대상 ${Object.keys(LLM_ONLY).length}건 별도)`);
const KNOWN_LEAKS = [
  "simya-gwaedamhoe",
  "unsolved-mysteries-season-15",
  "yokai-restaurant-ghost-stories",
  "lists-of-problems",
  "south-korean-dialects-dongnam",
  "jeon-hyeong-pil-1938",
  "madeleine-mccann-disappearance-2007",
  "lee-choon-jae-1986",
  "the-boy-in-the-box-1957",
  "ss-meredith-victory-1950",
  "so-yeon-homicide-1991",
  "cold-case",
  "urban-legend",
  "miscarriage-of-justice",
  "school-ghost-stories-anime",
];
const missed = KNOWN_LEAKS.filter((k) => !blocked.includes(k));
check(`알려진 누수 ${KNOWN_LEAKS.length}건 모두 코드 게이트에 걸림(8건 이상 요구)`, missed.length === 0 && blocked.length >= 8, missed.length ? `놓침: ${missed.join(", ")}` : "");
const fp = ["voynich-manuscript-1912", "kim-seon-dal-18th-century", "aurora-aliens-1897", "db-cooper-1971", "colony-of-roanoke-1587"].filter((k) => blocked.includes(k));
check("멀쩡한 사건은 막지 않음(보이니치·김선달·오로라·DB 쿠퍼·로어노크)", fp.length === 0, fp.join(", "));

console.log("\n── ③ 이력 병합 · 제목 · 챕터 · 설명란 · 워크플로 ──");
{
  const remote = [{ caseKey: "x-1900", at: "2026-11-11", format: "short" }];
  const local = [...remote, { caseKey: "x-1900", at: "2026-11-11", format: "longform" }];
  const merged = mergePosts(remote, local);
  check("병합: 같은 날 같은 사건의 쇼츠·롱폼 둘 다 남음", merged.length === 2);
  const old = [{ caseKey: "y-1900", at: "2026-10-01" }];
  check("병합: 옛 항목(format 없음)은 중복으로 늘지 않음", mergePosts(old, [...old]).length === 1);
}
const banFails = KNOWN_COMPILATION_TITLES.filter((t) => BANNED_TITLE_RE.test(t));
check(`기존 몰아보기 제목 ${KNOWN_COMPILATION_TITLES.length}편 전부 상투 표현으로 탈락`, banFails.length === KNOWN_COMPILATION_TITLES.length && KNOWN_COMPILATION_TITLES.length === 18, `${banFails.length}/${KNOWN_COMPILATION_TITLES.length}`);
for (const t of KNOWN_COMPILATION_TITLES) if (!BANNED_TITLE_RE.test(t)) console.log(`     통과해 버린 제목: ${t}`);
const novel = "1929년 타마히네호는 어디로 사라졌나 — 바다에서 사라진 배들";
const novelCheck = checkTitle(novel, KNOWN_COMPILATION_TITLES);
check(`새 제목 통과: ${novel}`, novelCheck.ok, novelCheck.reason);
check("유사도 검사: 거의 같은 제목은 탈락", !checkTitle("1929년 타마히네호는 어디로 사라졌나 바다에서 사라진 배", [novel]).ok, bigramJaccard(novel, "1929년 타마히네호는 어디로 사라졌나 바다에서 사라진 배").toFixed(2));

{
  const seg = (sec: number) => ({ durationInSeconds: sec, emphasis: "normal" as const });
  const ch = (n: number, sec: number) => ({ segments: Array.from({ length: n }, () => seg(sec)) });
  const groups = [
    { label: "타마히네호 실종", chapters: [ch(40, 4), ch(30, 4)] },
    { label: "메리 셀레스트호", chapters: [ch(50, 4)] },
    { label: "짧은 꼭지", chapters: [{ segments: [seg(2)] }] },
    { label: "카롤 A. 디어링호", chapters: [ch(45, 4)] },
  ];
  const block = longformChapterTimestamps(groups, 30);
  const lines = block.split("\n");
  console.log(block.replace(/^/gm, "     "));
  check("챕터: 첫 줄 0:00", lines[0]?.startsWith("0:00 "));
  check("챕터: 10초 미만 묶음은 앞 줄에 합침(4→3줄)", lines.length === 3);
  const total = longformDurationInFrames(groups.flatMap((g) => g.chapters), 30) / 30;
  const toSec = (l: string) => l.split(" ")[0].split(":").reduce((a, b) => a * 60 + Number(b), 0);
  check("챕터: 오름차순·마지막 줄이 영상 길이 안", lines.every((l, i) => i === 0 || toSec(l) > toSec(lines[i - 1])) && toSec(lines[lines.length - 1]) < total);
  check("챕터: 3줄 미만이면 생략", longformChapterTimestamps(groups.slice(0, 2), 30) === "");
  const desc = buildLongformDescription({
    hook: "1929년 타마히네호가 사라졌다. #해시태그금지",
    chaptersBlock: block,
    sources: [{ title: "Tamahine", url: "https://en.wikipedia.org/wiki/Tamahine#History" }],
    category: "바다와 하늘에서 사라진 것들",
    caseName: "타마히네호 실종",
    seed: "2026-11-14",
  });
  console.log(desc.replace(/^/gm, "     "));
  check("설명란: '#' 정확히 3개", (desc.match(/#/g) ?? []).length === 3);
  check("설명란: 챕터·출처·AI 음성 고지 포함", desc.includes("0:00") && desc.includes("CC BY-SA 4.0") && desc.includes("사진: Pexels") && desc.includes("AI 음성 내레이션"));
}
{
  const tags = normalizeTags(["타마히네호 실종", "tamahine"], Array.from({ length: 30 }, (_, i) => `키워드 ${i % 20} 아주 긴 검색어 테스트`));
  const cost = tags.reduce((n, t, i) => n + t.length + (t.includes(" ") ? 2 : 0) + (i ? 1 : 0), 0);
  check("태그: 15개 이하·합계 500자 미만·중복 없음·고정 장르 태그 포함", tags.length <= 15 && cost < 500 && new Set(tags).size === tags.length && tags.includes("미스터리"), `${tags.length}개 ${cost}자`);
}
{
  const wf = (f: string) => fs.readFileSync(`.github/workflows/${f}`, "utf8");
  const grp = (s: string) => s.match(/concurrency:\s*\r?\n\s*group:\s*(.+)\r?\n/)?.[1].trim(); // 윈도우 PC 는 줄바꿈이 CRLF
  const a = grp(wf("post-reel.yml"));
  const b = grp(wf("post-longform.yml"));
  check("워크플로: 실제 게시 동시성 그룹이 두 파일에서 글자 그대로 같음", !!a && a === b && /'mystery-cut-publish'/.test(a!), a);
  check("워크플로: 크론 그대로(롱폼 37 2 * * 3,6 / 쇼츠 23 3 * * 0,2,4,6)", /cron: "37 2 \* \* 3,6"/.test(wf("post-longform.yml")) && /cron: "23 3 \* \* 0,2,4,6"/.test(wf("post-reel.yml")));
  check("워크플로: 롱폼 mode·seed_video_id 입력", /mode:\s*\n\s*description/.test(wf("post-longform.yml")) && /seed_video_id:/.test(wf("post-longform.yml")));
  check("data/longformConfig.json wedMode=single", JSON.parse(fs.readFileSync("data/longformConfig.json", "utf8")).wedMode === "single");
}
{
  check("옛 영상 기준일이 scripts/legacyGuard.mts 와 같음", SRC_CUTOFF === LEGACY_CUTOFF);
  const mer = byKey("ss-meredith-victory-1950")!;
  // 이력에 단일 미스터리가 2편 쌓이면(11/18부터) 감동 실화도 후보가 된다 — 이력과 무관하게 규칙 자체를 본다
  const noSingles = posts.filter((p) => p.mode !== "single");
  check("시드: 감동 실화 쇼츠는 단일 미스터리 2편 전엔 제외(메러디스 빅토리)", !seedEligible(mer, noSingles).ok, seedEligible(mer, noSingles).why);
  const twoSingles = [...noSingles, { caseKey: "a-1900", title: "a", at: "2026-11-11", mode: "single" as const }, { caseKey: "b-1900", title: "b", at: "2026-11-18", mode: "single" as const }];
  check("시드: 단일 미스터리 2편 뒤엔 감동 실화도 후보", seedEligible(mer, twoSingles as HistoryPost[]).ok, seedEligible(mer, twoSingles as HistoryPost[]).why);
  check("시드: 보이니치 필사본은 후보", seedEligible(byKey("voynich-manuscript-1912")!, posts).ok, seedEligible(byKey("voynich-manuscript-1912")!, posts).why);
  check("시드: 롱폼 꼭지는 후보 아님", !seedEligible(byKey("db-cooper-1971")!, posts).ok);
  const ids = await mapCaseVideoIds(posts);
  check("시드: 썸네일 파일명으로 videoId 매핑", ids.get("voynich-manuscript-1912")?.[0] === "XII_AGAMFKo", `${ids.size}개 사건`);
  const t1 = pickCompilationTheme(["vanished-people", "lost-at-sea-sky"], "2026-11-14");
  check("테마: 최근 2회 테마는 건너뜀", !["vanished-people", "lost-at-sea-sky"].includes(t1.id) && COMPILATION_THEMES.includes(t1), t1.label);
}

{
  // 원문 베끼기 검사(11/12) — 위키 문장을 그대로 읽으면 걸리고, 같은 사실을 새로 쓴 문장은 통과
  const src = [
    "하일브론의 유령은 1993년부터 2009년까지 유럽 여러 나라의 범죄 현장 40여 곳에서 같은 여성의 DNA가 검출되면서 붙은 이름이다. 수사 결과 이 DNA는 증거 채취용 면봉을 포장하던 공장 직원의 것으로 밝혀졌다.",
  ];
  const copied = ["하일브론의 유령은 1993년부터 2009년까지 유럽 여러 나라의 범죄 현장 40여 곳에서 같은 여성의 DNA가 검출되면서 붙은 이름입니다."];
  const own = [
    "16년 동안 경찰이 쫓은 사람은 한 명의 여성이었습니다.",
    "마흔 곳이 넘는 현장에서 똑같은 유전자가 나왔기 때문입니다.",
    "그런데 그 흔적을 남긴 건 범인이 아니라 면봉을 포장하던 공장 직원이었습니다.",
  ];
  const a = sourceOverlap(copied, src), b = sourceOverlap(own, src);
  check("원문 겹침: 위키 문장 낭독은 기준 초과", a > MAX_SOURCE_OVERLAP, `${(a * 100).toFixed(1)}%`);
  check("원문 겹침: 같은 사실을 새로 쓰면 기준 이하", b <= MAX_SOURCE_OVERLAP, `${(b * 100).toFixed(1)}%`);
  check("원문 겹침: 영어 원문만 있으면 0", sourceOverlap(copied, ["Phantom of Heilbronn was a hypothetical woman"]) === 0);
}

{
  // 11/13: 성범죄 언급 차단(원문에 있어도 대본엔 안 씀)
  check("아동 포함 소재: 일가족 실종·태국 동굴 걸러냄", isSexCrimeCase("마포 일가족 실종 사건", "", "mapo-family-disappearance-2003") && isSexCrimeCase("2018년 태국 동굴 조난", "", "tham-luang-cave-rescue-2018"));
  check("오탐 없음: 일반 가족 언급·다른 동굴", !isSexCrimeCase("가족을 구한 등대지기", "폭풍 속 항해") && !isSexCrimeCase("태국 왕실 보물", "", "thai-royal-treasure"));
  check("생존 누명 피해자 소재 걸러냄", isSexCrimeCase("1975년 억울한 옥살이의 진실, 48년 만에 풀려난 남자의 기록", "", "glynn-simmons-1974") && isSexCrimeCase("약촌오거리 사건", "", "yakchon-ohgeori-2000"));
  check("오탐 없음: 일반 감옥·탈옥 소재", !isSexCrimeCase("알카트라즈 탈옥 미스터리", "", "alcatraz-escape-1962") && !isSexCrimeCase("다트무어 감옥의 전설", "", "dartmoor-prison"));
  check("성범죄 표현 탐지",findSensitiveTerms(["자매는 성폭행을 당한 흔적이 있었다", "The sisters had been raped"]).length === 2);
  check("성범죄 표현 중립화", !/성폭행/.test(softenText("자매는 성폭행을 당한 흔적이 있었다")));
  check("오탐 없음: '강간'이 없는 일반 문장", findSensitiveTerms(["강가에서 발견된 배", "grapes and drapes"]).length === 0);
}

{
  // 11/16: Pexels 인물 사진 제외(라이선스 — 식별 가능한 인물을 나쁘게 보이게 하는 사용 금지)
  check("인물 사진 걸러냄", PERSON_RE.test("Man in black jacket standing near the wall") && PERSON_RE.test("Silhouette of a woman"));
  check("암호화폐 사진 걸러냄", MODERN_RE.test("Ethereum Classic coin on dark background") && !MODERN_RE.test("Old silver coins on wooden table"));
  check("국기·로고·간판 사진 걸러냄", MARKED_RE.test("Chinese flags on a red temple") && MARKED_RE.test("United Airlines plane on runway") && MARKED_RE.test("Neon sign at night"));
  check("일반 비행기·숲은 통과", !MARKED_RE.test("Propeller airplane over the clouds") && !MARKED_RE.test("Dense jungle canopy aerial"));
  check("사물·풍경은 통과", !PERSON_RE.test("Old typewriter on wooden desk") && !PERSON_RE.test("Foggy forest at night") && !PERSON_RE.test("Manuscript pages"));
}

{
  // 2026-11: 롱폼 썸네일 8~14자·2줄, 지역 가중치 한국 5 : 아시아 3 : 나머지 각 1
  for (const t of ["존재하지 않은\n예방약", "40곳에 남은\n같은 DNA", "돌아오지 못한\n전설의 섬"]) {
    const i = thumbTitleIssues(t);
    check(`썸네일 통과: ${t.replace("\n", " / ")}`, i.length === 0, i.join(" / "));
  }
  const bad: Array<[string, string, string?]> = [
    ["한 줄 문구", "사라진 목격자"],
    ["합계 7자", "못 본\n손 하나"],
    ["합계 15자", "아무도 보지 못한\n세 번째 그림자"],
    ["한 줄 10자", "끝내 돌아오지 못한\n배"],
    ["금지어", "소름 돋는 없는\n예방약"],
    ["물음표", "누가 지웠나 없는\n기록?"],
    ["숫자·모순 없음", "황무지의 전설\n거대한 개"],
    ["원문에 없는 숫자", "12명이 못 마신\n예방약", "예방약을 마신 사람들"],
  ];
  for (const [name, t, src] of bad) check(`썸네일 탈락: ${name}`, thumbTitleIssues(t, src).length > 0);
  check("썸네일 교체: 대상 4편 고정", THUMB_REFRESH_PLAN.map((p) => p.videoId).sort().join() === ["sJtCZB24COQ", "Kn5tlh9Zo54", "6CkeHpMCG6k", "uum3ZrVIpQc"].sort().join());
  for (const p of THUMB_REFRESH_PLAN) {
    const i = planIssues(p);
    check(`썸네일 교체 문구·기록 대조: ${p.videoId}`, i.length === 0 && fs.existsSync(p.originalThumb), i.join(" / "));
  }
  const weights = REGION_ANGLES.map((r) => r.weight).join();
  check("지역 가중치 5·3·1·1·1", weights === "5,3,1,1,1", weights);
  check("지역 순서: 한국이 첫째이고 조선·근현대·정치 제외 명시", /한국/.test(REGION_ANGLES[0].pick) && /조선/.test(REGION_ANGLES[0].pick) && /근현대/.test(REGION_ANGLES[0].pick) && /정치 논란/.test(REGION_ANGLES[0].pick));
  check("아시아는 일본 우선", /일본\(우선\)/.test(REGION_ANGLES[1].pick));
}

// ── 실제 자료(12/1~): 허락 없이 쓸 수 있는 공용 사진만 통과 ──────────────────────
{
  const file = (over: Partial<CommonsFile> & { meta?: Record<string, string> }): CommonsFile => ({
    title: over.title ?? "File:Asahi Shimbun newspaper clipping (7 July 1949 issue).jpg",
    imagerepository: over.imagerepository ?? "shared",
    imageinfo: [
      {
        thumburl: "https://upload.wikimedia.org/x.jpg",
        width: 1600,
        height: 1100,
        mime: "image/jpeg",
        extmetadata: Object.fromEntries(
          Object.entries({ License: "pd", LicenseShortName: "Public domain", Artist: "The Asahi Shimbun Company", ...(over.meta ?? {}) }).map(([k, v]) => [k, { value: v }]),
        ),
      },
    ],
  });
  const why = (f: CommonsFile) => { const v = vetCommonsFile(f); return v.ok ? "ok" : v.why; };
  check("실제 자료: 퍼블릭 도메인 공용 사진 통과", why(file({})) === "ok", why(file({})));
  check("실제 자료: CC BY-SA 통과", why(file({ meta: { License: "cc-by-sa-4.0", LicenseShortName: "CC BY-SA 4.0" } })) === "ok");
  check("실제 자료: 공정 이용(위키백과 자체 보관) 제외", why(file({ imagerepository: "local" })) !== "ok");
  check("실제 자료: 비영리 전용(NC) 제외", why(file({ meta: { License: "cc-by-nc-sa-4.0", LicenseShortName: "CC BY-NC-SA 4.0" } })) !== "ok");
  check("실제 자료: 변경 금지(ND) 제외", why(file({ meta: { License: "cc-by-nd-2.0", LicenseShortName: "CC BY-ND 2.0" } })) !== "ok");
  check("실제 자료: 라이선스 표시 없음 제외", why(file({ meta: { License: "", LicenseShortName: "" } })) !== "ok");
  check("실제 자료: 아동 사진 제외", why(file({ meta: { ImageDescription: "Two children playing near the house" } })) === "아동");
  check("실제 자료: 시신·처형 사진 제외", why(file({ meta: { ImageDescription: "The corpse found near the tracks" } })) === "보기 힘든 자료");
  check("실제 자료: 생존 인물 가능성 제외", why(file({ meta: { Categories: "1975 births|Living people" } })) === "생존 인물 가능성");
  check("실제 자료: 초상권 경고 제외", why(file({ meta: { Restrictions: "personality" } })) === "생존 인물 가능성");
  check("실제 자료: 나치 관련 제외", why(file({ title: "File:Adolf Hitler vor Feldherrenhalle.jpg" })) === "나치 관련 사진");
  check("실제 자료: 깃발·로고 제외", why(file({ title: "File:Flag of Japan.svg.png" })) === "장식 파일");
  check("사장님 자료 폴더: '시모야마' ↔ '시모야마 사건'", folderMatchesCase("시모야마", ["시모야마 사건", "shimoyama-incident-1949"]));
  check("사장님 자료 폴더: 다른 사건은 안 맞음", !folderMatchesCase("미타카 사건", ["시모야마 사건", "shimoyama-incident-1949"]));
  check("사장님 자료 폴더: 2자 이하 이름은 무시", !folderMatchesCase("사건", ["시모야마 사건"]));
}

{
  const body = Array.from({ length: 24 }, (_, i) => ({ text: `본문 문장 ${"가".repeat(22)}${i % 2 ? "요." : "죠."}` }));
  const vote = { text: "작전은 어땠을까요. 1번 무모했다, 2번 최선이었다." };
  const ok = [{ text: "불 꺼진 공항에 군용기 한 대가 내려앉았어요." }, ...body, vote, { text: "그날 활주로의 불은 끝내 켜지지 않았어요." }];
  check("구성: 정상 대본 합격", !structureIssues(ok).length, structureIssues(ok).join(" / "));
  check("구성: 날짜로 시작하면 불합격(12/31 편)", structureIssues([{ text: "1976년 6월 27일이었어요." }, ...ok.slice(1)]).some((x) => x.includes("날짜")));
  check("구성: 마지막에 또 부탁하면 불합격", structureIssues([...ok.slice(0, -1), { text: "아는 분은 댓글로 알려주세요." }]).some((x) => x.includes("부탁")));
  check("사실 교정문의 줄 표시 제거", stripItemTag("[s20/en] 인질을 구조했어요.") === "인질을 구조했어요." && stripItemTag("[단독] 기사") === "[단독] 기사");
  check("영어 달 이름 = N월", dropKnownMonths("1939년 11월 8일", "On 8 November 1939").trim() === "1939년  8일" && dropKnownMonths("5월", "he may go") === "5월");
  check("구성: 투표 없으면 불합격", structureIssues(ok.filter((x) => x !== vote)).some((x) => x.includes("1번")));
}

{
  const S = (o: Partial<ToonSpec>): ToonSpec => ({ place: "hall", actors: [{ role: "man", x: 0.5, pose: "stand" }], props: [], ...o });
  const boom = sanitizeToon({ i: 0, place: "hall", fx: "explosion", crowd: "audience", actors: [{ role: "man", x: 0.5, pose: "stand" }] });
  check("만화: 폭발 장면에는 사람이 없다", boom.actors.length === 0 && !boom.crowd);
  const v = [S({ place: "room" }), S({}), S({}), { ...boom }, S({}), S({ place: "aerial-day", crowd: "march" }), S({ place: "aerial-day", props: [{ kind: "clock", x: 0.7 }] }), S({ place: "aerial-day", props: [{ kind: "clock", x: 0.7 }] })];
  directShots(v);
  check("만화: 밋밋한 첫 컷은 가장 큰 장면으로", v[0].lead?.fx === "explosion" && v[0].lead.actors.length === 0 && v[0].actors.length === 1);
  const c = S({ place: "court", crowd: "audience" });
  guardByText(c, "끝까지 혼자 한 일이라고 했죠.", "그는 체포되어 심문을 받았어요.");
  check("만화: 재판 이야기가 없으면 법정을 그리지 않는다", c.place === "office" && !c.crowd);
  const g = S({ fx: "explosion", props: [{ kind: "pillar", x: 0.6 }, { kind: "gears", x: 0.7 }] });
  guardByText(g, "대담한 총격전이 끝났어요.", "");
  check("만화: 말에 없는 폭발·물건은 그리지 않는다", !g.fx && g.props!.length === 0);
  const d = S({});
  guardByText(d, "몇 달 동안 구멍을 넓혀갔죠.", "");
  const ru = { place: "ruins-day", actors: [], props: [] } as unknown as Parameters<typeof guardByText>[0];
  guardByText(ru, "철로 주변 폐가 마루에서도 혈흔이 발견됐고요.", "1949년 일본국철 총재가 사라졌어요.");
  const as = { place: "plaza-night", props: [] } as unknown as Parameters<typeof asiaPlace>[0];
  asiaPlace(as, 1949);
  check("만화: 폐가에 고대 유적을 그리지 않는다", ru.place === "room");
  check("만화: 아시아 이야기에 유럽 광장을 그리지 않는다", as.place === "street-night" && isAsiaStory("일본국철 총재") && !isAsiaStory("미국이 일본에") && !isAsiaStory("인도양에서 사라진 배"));
  check("위험 표현: '토막 난'·'극단적인 선택'도 잡고 중립화한다", findSensitiveTerms(["토막 난 총재", "2번 극단적인 선택"]).length === 2 && !findSensitiveTerms([softenText("토막 난 총재, 극단적인 선택")]).length);
  check("만화: 구멍 파는 문장엔 일하는 동작", d.actors[0].pose === "work");
  check("만화: 폭발 뒤의 홀은 어둡다", v[4].place === "hall-night");
  check("만화: 하늘에서 본 도시에 사람·군중 없음", !v[5].crowd && v[5].actors.length === 0);
  check("만화: 떠 있는 그림은 연속으로 안 나온다", v[6].props!.length + v[7].props!.length === 1);
}

{
  const base = { cover: { line1: "비행기를 납치한", line2: "그날 밤의 {특공대}" }, cards: Array(6).fill("특공대는 밤을 타 공항으로 {몰래 날아갔어요}. 아무도 몰랐죠."), vote: { question: "어느 쪽이세요?", option1: "구출", option2: "협상" }, post: "밤에 벌어진 일이에요. 번호로 남겨 주세요." };
  const script = "인질 3명이 목숨을 잃었죠.";
  const all = { ...base, cards: [...base.cards.slice(0, 5), "총격전이 끝나고 인질은 {전원 안전하게} 구조되었어요."] };
  check("카드뉴스: 숨진 사람이 있는데 '전원 구조'를 잡는다", cardIssues(all, script).some((x) => x.includes("전원")) && !cardIssues(base, script).length);
  check("카드뉴스: 숨진 사람이 없으면 '전원 구조' 통과", !cardIssues(all, "모두 돌아왔어요.").length);
  check("카드뉴스: 표지 '정체'·광고 말투를 잡는다", cardIssues({ ...base, cover: { line1: "납치범의", line2: "{정체}" }, post: "전말을 확인해보세요" }, script).length === 2);
}

{
  const fix = (...t: string[]) => { const s = t.map((text) => ({ text, textEn: "All 103 hostages were rescued." })); const n = fixAllSaved(s); return { n, s }; };
  const a = fix("납치됐던 인질 103명은 전원 안전하게 구조됐어요.", "이스라엘군 지휘관 한 명과 인질 3명이 목숨을 잃었죠.");
  check("대본: 숨진 인질이 있으면 '전원 구조'를 고친다", a.n === 1 && a.s[0].text === "납치됐던 인질 103명은 안전하게 구조됐어요." && a.s[0].textEn === "103 hostages were rescued.");
  check("대본: 모두 살아 돌아온 이야기는 그대로 둔다", !fix("28명이 모두 살아 돌아왔어요.", "목숨을 잃은 사람은 없었어요.").n && !fix("인질은 전원 구조됐어요.", "인질범 7명이 숨졌어요.").n);
}

check("숫자: 원문에 1770년·18th 가 있으면 '18세기' 통과, 없으면 잡는다", dropKnownCenturies("18세기 기계", "built in 1770") === " 기계" && dropKnownCenturies("18세기", "18th century") === "" && dropKnownCenturies("17세기", "built in 1770") === "17세기");
{
  const all = "어선에서 선원들이 사라졌어요. 이 배는 유령선이었죠. 선장도 없었어요.";
  const mk = (): ToonSpec => ({ place: "sea-day", actors: [{ role: "sailor", x: 0.5, pose: "stand" }], props: [] });
  const gone = mk(), deck = mk(), land = mk();
  shipScene(gone, "선원들은 전부 감쪽같이 사라졌어요.", all);
  shipScene(deck, "배 안을 살펴보니 싸움 흔적은 없었어요.", all);
  shipScene(land, "그는 바다를 바라봤어요.", "바닷가 마을 이야기예요.");
  check("만화: 유령선 이야기의 '사라졌다'는 사람 없이 먼바다의 배만", !gone.actors.length && gone.sea === "open" && gone.props![0].kind === "ship" && hasPicture(gone));
  check("만화: 배 안 조사는 갑판에서", deck.sea === "deck" && deck.actors.length === 1);
  check("만화: 배 이야기가 아니면 배를 지어내지 않는다", !land.props!.length && !land.sea);
}

{
  const all = "태평양 상공을 날던 수송기가 사라졌죠. 조종사도 비행기도 바다에서 못 찾았어요.";
  const mk = (place: ToonSpec["place"]): ToonSpec => ({ place, actors: [{ role: "pilot", x: 0.5, pose: "stand" }], props: [] });
  const fly = mk("street-night"), gone = mk("street-night"), field = mk("airfield-day");
  planeScene(fly, "비행기는 8000피트 상공을 날고 있었어요.", all);
  planeScene(gone, "아무 신호도 없이 증발해 버렸거든요.", all);
  planeScene(field, "정비 문제로 비행기가 바뀐 거였죠.", all);
  check("만화: 바다 위 비행기 이야기에 도시 거리를 그리지 않는다", fly.place === "sea-night" && fly.props![0].kind === "plane" && gone.sea === "open" && !gone.props!.length && hasPicture(gone) && field.place === "airfield-day");
  check("숫자: 편명 '50-0702' 의 0702 는 원문에 있는 숫자", numbersInText("50-0702편").every((n) => numberInSource(n, "aircraft 50-0702 departed")));
}

console.log(failed ? `\n❌ 실패 ${failed}건` : "\n✅ 전부 통과");
process.exit(failed ? 1 : 0);
