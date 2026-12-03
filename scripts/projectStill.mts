/**
 * 시험 제작 결과(out/project.json)를 그대로 써서 원하는 시각의 화면만 뽑는다 — 영상을 다시 렌더하지 않고 화면 수정 확인.
 * 사용법: tsx scripts/projectStill.mts <프로젝트 폴더(out·public 이 있는 곳)> <출력 폴더> <초,초,...>
 */
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill } from "@remotion/renderer";
import { config } from "../src/config.js";

const root = path.resolve(process.argv[2] ?? ".");
const outDir = path.resolve(process.argv[3] ?? "scratchpad/stills");
const secs = (process.argv[4] ?? "1").split(",").map(Number);
fs.mkdirSync(outDir, { recursive: true });
const { inputProps } = JSON.parse(fs.readFileSync(path.join(root, "out", "project.json"), "utf8"));

// 시험용: TALL_SRC 에 적은 사진을 세로 사진(화면 가득)으로 표시해 본다
for (const s of inputProps.segments) if (process.env.TALL_SRC && s.bgSrc === process.env.TALL_SRC && s.bgReal) s.bgReal.tall = true;

// 시험용: NO_EN=1 이면 영어 자막을 뺀다
if (process.env.NO_EN === "1") for (const s of inputProps.segments) delete s.textEn;

const serveUrl = await bundle({
  entryPoint: config.paths.remotionEntry,
  publicDir: path.join(root, "public"),
  webpackOverride: (c) => ({
    ...c,
    resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } },
  }),
});
const composition = await selectComposition({ serveUrl, id: "MysteryReel", inputProps });
for (const s of secs) {
  const frame = Math.min(Math.round(s * composition.fps), composition.durationInFrames - 1);
  await renderStill({ composition, serveUrl, inputProps, frame, output: path.join(outDir, `t${s}.png`) });
}
console.log(`화면 ${secs.length}장 → ${outDir}`);
