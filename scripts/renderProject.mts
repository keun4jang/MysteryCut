/** 저장된 대본·설계 그대로 전체(또는 FROM~TO 초) 영상을 뽑는다(게시 없음): npx tsx scripts/renderProject.mts <project.json> <출력.mp4> */
import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { config } from "../src/config.js";
const [inp, out] = process.argv.slice(2);
const { inputProps } = JSON.parse(fs.readFileSync(inp, "utf8"));
const serveUrl = await bundle({ entryPoint: config.paths.remotionEntry, publicDir: config.paths.public, webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } } }) });
const composition = await selectComposition({ serveUrl, id: "MysteryReel", inputProps });
const frameRange = process.env.FROM ? ([Math.round(Number(process.env.FROM) * 30), Math.round(Number(process.env.TO) * 30)] as [number, number]) : undefined;
const t = Date.now();
let last = 0;
await renderMedia({ composition, serveUrl, codec: "h264", crf: 24, x264Preset: "veryfast", jpegQuality: 80, inputProps, frameRange, outputLocation: out, concurrency: 2, onProgress: ({ progress }) => { if (progress - last > 0.1) { last = progress; console.log(`${Math.round(progress * 100)}% ${Math.round((Date.now() - t) / 1000)}s`); } } });
console.log("OK", Math.round((Date.now() - t) / 1000), "s");
