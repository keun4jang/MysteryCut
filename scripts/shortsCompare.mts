/** 쇼츠 시험군별 조회수 비교(읽기 전용): 동물 그림/사진, 제목 시험, 감동/미스터리. 사용: npx tsx scripts/shortsCompare.mts */
import fs from "node:fs";
import { getYoutubeAccessToken } from "../src/assistants/youtubePublisher.js";
const token = await getYoutubeAccessToken();
const hist = (JSON.parse(fs.readFileSync("data/history.json", "utf8")).posts as Array<Record<string, string>>)
  .filter((p) => p.format === "short" && p.videoId && p.at >= "2026-11-01");
const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${hist.map((p) => p.videoId).join(",")}`, { headers: { Authorization: `Bearer ${token}` } });
const views = new Map<string, number>(((await r.json()) as { items: Array<{ id: string; statistics: { viewCount: string } }> }).items.map((v) => [v.id, Number(v.statistics.viewCount)]));
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2)) : 0; };
for (const p of hist) console.log(p.at.slice(5, 10), String(views.get(p.videoId) ?? "?").padStart(6), p.visual ?? "-", p.titleTest ?? "-", p.title.slice(0, 34));
const old = hist.filter((p) => Date.now() - Date.parse(p.at) >= 3 * 86400000);
const g = (f: (p: Record<string, string>) => boolean) => { const a = old.filter(f).map((p) => views.get(p.videoId) ?? 0); return `${a.length}편 중앙값 ${med(a)} (최소 ${Math.min(...a)}~최대 ${Math.max(...a)})`; };
console.log("\n동물 그림:", g((p) => p.visual === "animal"), "\n사진·영상:", g((p) => p.visual !== "animal"));
console.log("움직이는 만화(12/27~):", g((p) => p.visual === "toon"), "\n같은 기간 사진:", g((p) => p.visual === "photo" && p.at >= "2026-12-27"));
console.log("한 줄 반전:", g((p) => p.titleTest === "twist"), "\n기존 제목:", g((p) => p.titleTest === "control"));
