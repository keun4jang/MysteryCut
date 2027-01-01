/**
 * 게시한 쇼츠 대본 → 카드뉴스 그림(1080×1080) + 게시물 글. 게시는 하지 않는다.
 *   (cd 게시폴더 && npx tsx ../MysteryCut-toon/scripts/cardNews.mts <project.json 또는 실행 로그> <저장 폴더>)
 * 저장 폴더에 cards.json 이 있으면 글·그림 설계를 다시 받지 않고 그리기만 한다(손으로 고친 뒤 다시 그릴 때).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { writeCards } from "../src/assistants/cardNews.js";
import { attachToon } from "../src/assistants/toon.js";
import { OVERLAY_PROPS } from "../src/lib/toonSpec.js";
import type { CardProps } from "../src/remotion/CardNews.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [input, outArg] = process.argv.slice(2);
const out = path.resolve(outArg);
fs.mkdirSync(out, { recursive: true });
const saved = path.join(out, "cards.json");

function readScript(file: string): { title: string; badge: string; lines: string[] } {
  const raw = fs.readFileSync(file, "utf8");
  if (file.endsWith(".json")) {
    const j = JSON.parse(raw);
    return { title: j.idea.title, badge: j.idea.thumbBadge ?? "실화 기록", lines: j.script.segments.map((s: { text: string }) => s.text) };
  }
  if (!raw.includes("검토용 원고")) throw new Error("로그에 완성 대본이 없음(쇼츠가 만들어지지 않은 실행)");
  const part = raw.slice(raw.lastIndexOf("검토용 원고"));
  return {
    title: part.match(/제목: (.+)/)![1].trim(),
    badge: part.match(/썸네일: .*\[(.+)\]/)?.[1] ?? "실화 기록",
    lines: [...part.matchAll(/^\s*\d\d\. (.+)$/gm)].map((m) => m[1].trim()),
  };
}

let cards: CardProps[];
if (fs.existsSync(saved)) cards = JSON.parse(fs.readFileSync(saved, "utf8")).cards;
else {
  const src = readScript(input);
  const copy = await writeCards(src.title, src.lines);
  const texts = [`${copy.cover.line1} ${copy.cover.line2}`, ...copy.cards, copy.vote.question].map((t) => t.replace(/[{}]/g, ""));
  const segs = texts.map((text) => ({ text })) as Parameters<typeof attachToon>[0];
  await attachToon(segs, { title: src.title, hook: src.lines[0] } as Parameters<typeof attachToon>[1]);
  const total = texts.length;
  // 표지 그림을 못 받았거나 사람도 사건도 없는 풍경이면 본문에서 가장 움직임이 큰 장면을 쓴다(빈 표지 방지)
  const busy = (s: (typeof segs)[number]) => (s.toon?.fx ? 3 : 0) + (s.toon?.actors.some((a) => a.pose === "rescue" || a.pose === "run") ? 2 : 0) + (s.toon?.crowd ? 1 : 0);
  if (!segs[0].toon || segs[0].toon.place.startsWith("aerial")) segs[0].toon = structuredClone([...segs.slice(1)].filter((x) => x.toon).sort((a, b) => busy(b) - busy(a))[0]?.toon);
  if (!segs[0].toon) throw new Error("표지 그림이 없음");
  cards = texts.map((_, i): CardProps => {
    const spec = segs[i].toon ?? null;
    if (spec) {
      delete spec.lead;
      // 멈춘 그림에서는 허공에 뜬 물건이 어색하고 글자·쪽수와 겹친다
      spec.props = (spec.props ?? []).filter((p) => !OVERLAY_PROPS.includes(p.kind));
      if (spec.shot === "close" && spec.actors.some((a) => a.pose === "crouch" || a.pose === "rescue")) spec.shot = "medium";
    }
    if (i === 0) return { kind: "cover", label: src.badge, text: `${copy.cover.line1}\n${copy.cover.line2}`, page: 1, total, spec };
    if (i === total - 1) return { kind: "vote", text: copy.vote.question, options: [copy.vote.option1, copy.vote.option2], page: total, total, spec };
    return { kind: "story", text: copy.cards[i - 1], page: i + 1, total, spec };
  });
  fs.writeFileSync(saved, JSON.stringify({ title: src.title, post: copy.post, cards }, null, 2));
  fs.writeFileSync(path.join(out, "게시글.txt"), copy.post);
}

const serveUrl = await bundle({
  entryPoint: path.join(root, "src/remotion/CardNews.tsx"),
  publicDir: path.join(root, "public"),
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"] } } }),
});
const browser = await openBrowser("chrome");
for (const c of cards) {
  const inputProps = c as unknown as Record<string, unknown>;
  const composition = await selectComposition({ serveUrl, id: "Card", inputProps, puppeteerInstance: browser });
  await renderStill({ composition, serveUrl, inputProps, puppeteerInstance: browser, frame: 72, imageFormat: "png", output: path.join(out, `${String(c.page).padStart(2, "0")}.png`) });
}
await browser.close({ silent: true });
console.log(`카드 ${cards.length}장: ${out}`);
