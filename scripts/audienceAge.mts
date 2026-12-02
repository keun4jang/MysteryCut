/**
 * 시청자 나이대·성별 (YouTube Analytics, 읽기 전용·무료).
 * 사장님 '나이대별 기준'(20대 자연스러움 · 30대 근거 · 40대 실용 · 50대 혜택 · 60대 신뢰)을
 * 영상에 적용하려면 먼저 주 시청 연령대를 알아야 한다.
 * 사용: npx tsx scripts/audienceAge.mts
 */
import { getYoutubeAccessToken } from "../src/assistants/youtubePublisher.js";

const token = await getYoutubeAccessToken();
const day = (o: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + o);
  return d.toISOString().slice(0, 10);
};

async function ages(label: string, start: string, filters?: string) {
  const qs = new URLSearchParams({
    ids: "channel==MINE",
    startDate: start,
    endDate: day(0),
    metrics: "viewerPercentage",
    dimensions: "ageGroup,gender",
    ...(filters ? { filters } : {}),
  });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  console.log(`\n=== ${label} ===`);
  if (!res.ok) return console.log(`실패 HTTP ${res.status}: ${text.slice(0, 200)}`);
  const rows = ((JSON.parse(text) as { rows?: [string, string, number][] }).rows ?? []);
  if (!rows.length) return console.log("(데이터 없음 — 표본이 적으면 유튜브가 숨긴다)");
  const byAge = new Map<string, { f: number; m: number; o: number }>();
  for (const [age, g, p] of rows) {
    const e = byAge.get(age) ?? { f: 0, m: 0, o: 0 };
    if (g === "female") e.f += p; else if (g === "male") e.m += p; else e.o += p;
    byAge.set(age, e);
  }
  for (const [age, e] of [...byAge].sort()) {
    const t = e.f + e.m + e.o;
    console.log(`${age.replace("age", "").padEnd(6)} ${t.toFixed(1).padStart(5)}%  (여 ${e.f.toFixed(1)} · 남 ${e.m.toFixed(1)})`);
  }
}

await ages("최근 90일 전체", day(-90));
await ages("최근 90일 쇼츠", day(-90), "creatorContentType==shorts");
await ages("최근 90일 롱폼", day(-90), "creatorContentType==videoOnDemand");
await ages("최근 365일 전체", day(-365));
