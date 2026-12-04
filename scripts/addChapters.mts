/**
 * 챕터 없는 옛 롱폼(2026-10~11 초)에 설명란 챕터(시간표)를 붙인다 — 수익창출 심사 대비(12/4 사장님 승인: 비공개 대신 챕터 추가).
 * 영상에 이미 올라가 있는 자막 트랙(시각 포함)을 받아, 무료 Gemini 가 5~8개 구간으로 나눈다.
 * 시각은 반드시 자막에 있는 시작 시각 중에서만 고르게 하고 코드가 유튜브 규칙(0:00 시작·오름차순·10초 이상·3개 이상)을 검사한다.
 * 옛 '새미했다' 영상(2026-01-01 이전)은 건드리지 않는다(legacyGuard).
 *
 * 사용: npx tsx scripts/addChapters.mts            (미리보기)
 *       npx tsx scripts/addChapters.mts --apply    (실제 수정)   [--only=<videoId>]
 */
import fs from "node:fs";
import { z } from "zod";
import { getYoutubeAccessToken } from "../src/assistants/youtubePublisher.js";
import { generateStructured } from "../src/lib/llm.js";
import { softenText } from "../src/lib/safeText.js";
import { isLegacyVideo } from "./legacyGuard.mjs";

const BAD = /시신|살해|살인|몰살|참극|참살|잔인|충격|소름|자살|성폭|사망/;

const apply = process.argv.includes("--apply");
const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7);
const token = await getYoutubeAccessToken();
const H = { Authorization: `Bearer ${token}` };
const get = async <T,>(url: string): Promise<T> => {
  const r = await fetch(url, { headers: H });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return (await r.json()) as T;
};

// 1) 최근 업로드 50개 중 롱폼(3분 이상)·공개·챕터 없음
const ch = await get<{ items: Array<{ contentDetails: { relatedPlaylists: { uploads: string } } }> }>(
  "https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true",
);
const uploads = ch.items[0].contentDetails.relatedPlaylists.uploads;
const pl = await get<{ items: Array<{ contentDetails: { videoId: string } }> }>(
  `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}`,
);
type Snippet = { title: string; description: string; tags?: string[]; categoryId: string; defaultLanguage?: string; publishedAt?: string };
const vids = await get<{ items: Array<{ id: string; snippet: Snippet; contentDetails: { duration: string }; status: { privacyStatus: string } }> }>(
  `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${pl.items.map((i) => i.contentDetails.videoId).join(",")}`,
);
const secs = (iso: string) => {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};
const targets = vids.items.filter(
  (v) =>
    !isLegacyVideo(v.snippet.publishedAt) &&
    v.status.privacyStatus === "public" &&
    secs(v.contentDetails.duration) >= 180 &&
    !/^0:00 /m.test(v.snippet.description) &&
    (!only || v.id === only),
);
console.log(`챕터 없는 공개 롱폼 ${targets.length}편${apply ? " (실제 수정)" : " (미리보기)"}`);

const stamp = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const Schema = z.object({ chapters: z.array(z.object({ start: z.number(), label: z.string() })) });
let done = 0;
// 미리보기 결과를 파일로 남기고(--plan=파일), 실제 수정은 그 파일 그대로 적용한다(확인한 내용만 올라가게)
const planPath = process.argv.find((a) => a.startsWith("--plan="))?.slice(7);
const plan: Record<string, string> = planPath && apply ? JSON.parse(fs.readFileSync(planPath, "utf8")) : {};

for (const v of targets) {
  const total = secs(v.contentDetails.duration);
  console.log(`\n▶ ${v.id} ${v.snippet.publishedAt?.slice(0, 10)} ${v.snippet.title.slice(0, 40)} (${stamp(total)})`);
  try {
    if (apply && planPath) {
      if (!plan[v.id]) { console.log("   ⏭️ 계획에 없음"); continue; }
      await write(v, plan[v.id]);
      continue;
    }
    // 2) 자막 트랙(한국어 우선, 없으면 영어) 받기
    const tracks = await get<{ items: Array<{ id: string; snippet: { language: string; trackKind: string } }> }>(
      `https://www.googleapis.com/youtube/v3/captions?part=snippet&videoId=${v.id}`,
    );
    const track = tracks.items.find((t) => t.snippet.language.startsWith("ko")) ?? tracks.items.find((t) => t.snippet.language.startsWith("en")) ?? tracks.items[0];
    if (!track) { console.log("   ⏭️ 자막 트랙 없음 — 건너뜀"); continue; }
    const r = await fetch(`https://www.googleapis.com/youtube/v3/captions/${track.id}?tfmt=srt`, { headers: H });
    if (!r.ok) { console.log(`   ⏭️ 자막 받기 실패 HTTP ${r.status}`); continue; }
    const cues = [...(await r.text()).matchAll(/(\d+):(\d+):(\d+)[,.]\d+ --> [^\n]*\n([\s\S]*?)(?:\n\n|$)/g)].map((m) => ({
      t: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]),
      text: m[4].replace(/\s+/g, " ").trim(),
    }));
    if (cues.length < 20) { console.log(`   ⏭️ 자막이 너무 짧음(${cues.length}줄)`); continue; }

    // 3) 구간 나누기
    const { chapters } = await generateStructured({
      schema: Schema,
      system:
        "너는 다큐멘터리 영상의 챕터(목차)를 만드는 편집자다. 아래는 영상 자막이고 각 줄 앞의 숫자는 그 문장이 시작하는 시각(초)이다.\n" +
        "- 내용이 바뀌는 지점으로 5~8개 구간을 나눠라. 첫 구간의 start 는 반드시 0.\n" +
        "- start 는 반드시 자막 줄 앞에 적힌 숫자 중에서만 골라라(0 제외). 구간 사이는 최소 40초.\n" +
        "- label 은 한국어 6~16자. 그 구간에서 다루는 내용을 담백하게(예: '사건이 알려진 날', '첫 번째 단서', '남은 의문'). 자막에 없는 사실·결말 누설 금지. ★사람 이름·지명·단체명 같은 고유명사는 쓰지 마라(영어 자막을 옮기다 표기가 틀린다) — '담당 형사', '사라진 화물기'처럼 일반 명사로. ★시신·살해·몰살·참극·잔인·충격·소름 같은 자극적 낱말 금지('발견', '사건', '사고'로 담백하게). ★13자를 넘기지 말고 반드시 명사로 끝내라(예: '첫 번째 단서', '뒤집힌 판결'). 문장을 중간에 끊지 마라. 기호·번호·따옴표 없이.",
      user: `영상 제목: ${v.snippet.title}\n영상 길이: ${total}초\n\n${cues.map((c) => `${c.t} ${c.text}`).join("\n")}`,
    });

    // 4) 규칙 검사
    const cueTimes = cues.map((c) => c.t);
    const rows = chapters
      .map((c, i) => {
        // 시각은 가장 가까운 자막 시작 시각으로 맞춘다(첫 줄은 0)
        const near = i === 0 ? 0 : cueTimes.reduce((b, t) => (Math.abs(t - c.start) < Math.abs(b - c.start) ? t : b), cueTimes[0]);
        let label = softenText(c.label.replace(/[#<>"'“”‘’]/g, "").replace(/\s+/g, " ").trim());
        if (label.length > 16) label = ""; // 잘라 쓰면 말이 끊긴다 — 긴 것은 버린다
        return { start: near, label };
      })
      .filter((c) => c.label.length >= 3 && !BAD.test(c.label) && c.start < total - 10)
      .sort((a, b) => a.start - b.start)
      .filter((c, i, a) => i === 0 || c.start - a[i - 1].start >= 10);
    if (rows[0]?.start !== 0 || rows.length < 3) { console.log("   ⏭️ 규칙에 맞는 구간을 못 만듦 — 건너뜀"); continue; }
    const block = rows.map((c) => `${stamp(c.start)} ${c.label}`).join("\n");
    console.log(block.split("\n").map((l) => `   ${l}`).join("\n"));
    plan[v.id] = block;
    if (!apply) continue;
    await write(v, block);
  } catch (e) {
    console.log(`   ❌ ${e instanceof Error ? e.message : e}`);
  }
}
if (!apply && planPath) fs.writeFileSync(planPath, JSON.stringify(plan, null, 2));
console.log(`\n완료: ${apply ? `${done}편 수정` : "미리보기 — --apply 로 실제 수정"}`);

/** 설명란 맨 앞 문단 다음에 챕터를 끼워 넣는다(쓰기 가능한 필드만 되돌려보냄) */
async function write(v: (typeof targets)[number], block: string) {
  if (!/^0:00 /.test(block) || block.split("\n").length < 3) return console.log("   ⏭️ 계획이 규칙에 안 맞음");
  const [head, ...rest] = v.snippet.description.split("\n\n");
  const description = [head, block, ...rest].join("\n\n").slice(0, 4900);
  const s = v.snippet;
  const up = await fetch("https://www.googleapis.com/youtube/v3/videos?part=snippet", {
    method: "PUT",
    headers: { ...H, "Content-Type": "application/json" },
    body: JSON.stringify({ id: v.id, snippet: { title: s.title, description, tags: s.tags ?? [], categoryId: s.categoryId, ...(s.defaultLanguage ? { defaultLanguage: s.defaultLanguage } : {}) } }),
  });
  if (up.ok) { done++; console.log("   ✅ 설명란에 챕터 추가"); }
  else console.log(`   ❌ 수정 실패 HTTP ${up.status} ${(await up.text()).slice(0, 160)}`);
}
