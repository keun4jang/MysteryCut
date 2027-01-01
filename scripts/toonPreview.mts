/**
 * 만화 장면 미리보기(게시 안 함): 마지막으로 만든 쇼츠(out/project.json)의 대본으로
 * Gemini 에게 만화 설계를 받아, 컷마다 화면 한 장씩 뽑는다. 인자에 video 를 주면 전체 영상도 만든다.
 *   npx tsx scripts/toonPreview.mts <출력폴더> [video] [reuse]
 * reuse: 앞서 받은 설계(out/toon-specs.json)를 다시 쓴다(Gemini 호출 없음).
 */
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { config } from "../src/config.js";
import { attachToon } from "../src/assistants/toon.js";
import { THUMB_FRAMES, breathFramesAfter } from "../src/remotion/timing.js";

const out = process.argv[2];
const flags = process.argv.slice(3);
const { inputProps, idea } = JSON.parse(fs.readFileSync("out/project.json", "utf8"));
const S = inputProps.segments;
const specFile = "out/toon-specs.json";
if (flags.includes("reuse") && fs.existsSync(specFile)) {
  const specs = JSON.parse(fs.readFileSync(specFile, "utf8"));
  S.forEach((s: { toon?: unknown; bgReal?: unknown }, i: number) => {
    if (specs[i]) {
      s.toon = specs[i];
      delete s.bgReal;
    }
  });
} else {
  for (const s of S) delete s.toon;
  await attachToon(S, idea);
  fs.writeFileSync(specFile, JSON.stringify(S.map((s: { toon?: unknown }) => s.toon ?? null), null, 1));
}
const serveUrl = await bundle({
  entryPoint: config.paths.remotionEntry,
  publicDir: config.paths.public,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } } }),
});
const composition = await selectComposition({ serveUrl, id: "MysteryReel", inputProps });
fs.mkdirSync(out, { recursive: true });
if (flags.includes("video")) {
  // FROM/TO(초)를 주면 그 구간만
  const range = process.env.FROM ? ([Math.round(Number(process.env.FROM) * 30), Math.round(Number(process.env.TO) * 30)] as [number, number]) : undefined;
  await renderMedia({ composition, serveUrl, codec: "h264", inputProps, frameRange: range, outputLocation: `${out}/toon-full.mp4`, concurrency: 2 });
} else {
  // 컷마다 60% 지점 한 장
  let f = inputProps.thumbTitle ? THUMB_FRAMES : 0;
  for (let i = 0; i < Math.min(S.length, Number(process.env.MAXCUT ?? 99)); i++) {
    const d = Math.max(1, Math.round(S[i].durationInSeconds * 30));
    await renderStill({ composition, serveUrl, output: `${out}/s${String(i).padStart(2, "0")}.jpg`, inputProps, frame: f + Math.round(d * 0.6), imageFormat: "jpeg", jpegQuality: 70 });
    f += d + (i < S.length - 1 ? breathFramesAfter(S[i].emphasis, 30) : 0);
  }
}
console.log("OK");
