/**
 * 롱폼이 '안 보여서' 안 보는지 '보여도 안 눌러서' 안 보는지 — 노출수·클릭률(썸네일) 진단. 읽기 전용.
 * 사용: npx tsx scripts/impressionsDiag.mts
 */
import { getYoutubeAccessToken } from "../src/assistants/youtubePublisher.js";
const token = await getYoutubeAccessToken();
const day = (o: number) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + o); return d.toISOString().slice(0, 10); };
async function q(label: string, params: Record<string, string>) {
  const qs = new URLSearchParams({ ids: "channel==MINE", startDate: day(-90), endDate: day(0), ...params });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  console.log(`\n=== ${label} ===`);
  if (!res.ok) return console.log(`실패 HTTP ${res.status}: ${text.slice(0, 260)}`);
  const j = JSON.parse(text) as { columnHeaders?: Array<{ name: string }>; rows?: unknown[][] };
  console.log((j.columnHeaders ?? []).map((c) => c.name).join(" | "));
  for (const r of j.rows ?? []) console.log(r.join(" | "));
}
const M = "videoThumbnailImpressions,videoThumbnailImpressionsClickRate,views,estimatedMinutesWatched,averageViewDuration";
await q("유형별 노출·클릭률", { metrics: M, dimensions: "creatorContentType" });
await q("롱폼 영상별(시청시간 상위 25)", { metrics: M, dimensions: "video", filters: "creatorContentType==videoOnDemand", sort: "-estimatedMinutesWatched", maxResults: "25" });
await q("롱폼 유입 경로", { metrics: "views,estimatedMinutesWatched,averageViewDuration", dimensions: "insightTrafficSourceType", filters: "creatorContentType==videoOnDemand", sort: "-views" });
