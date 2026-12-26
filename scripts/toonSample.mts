import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { config } from "../src/config.js";
const { inputProps } = JSON.parse(fs.readFileSync("out/project.json", "utf8"));
const S = inputProps.segments;
const toon: Record<number, unknown> = {
  6: { place: "rail-night", props: [{ kind: "train", x: 0.45 }, { kind: "signal", x: 0.9, scale: 0.9 }],
       actors: [{ role: "thief", x: -0.15, toX: 0.3, pose: "run", face: "angry" }, { role: "thief", x: -0.4, toX: 0.08, pose: "run", face: "sly", scale: 0.92 }, { role: "worker", x: 0.72, pose: "shock", face: "scared" }] },
  7: { place: "rail-night", props: [{ kind: "train", x: -0.1 }, { kind: "truck", x: 0.86, scale: 0.8 }],
       actors: [{ role: "thief", x: 0.1, toX: 0.6, pose: "carry", face: "sly" }, { role: "thief", x: -0.15, toX: 0.36, pose: "carry", face: "neutral", scale: 0.95 }, { role: "thief", x: -0.4, toX: 0.12, pose: "carry", face: "sly", scale: 0.9 }] },
  8: { place: "street-night", props: [{ kind: "truck", x: 0.2, toX: 1.5 }], actors: [{ role: "thief", x: 0.05, pose: "cheer", face: "happy", scale: 0.8 }] },
  9: { place: "farm-dusk", props: [{ kind: "house", x: 0.68 }], actors: [{ role: "thief", x: -0.1, toX: 0.4, pose: "sneak", face: "sly" }, { role: "thief", x: -0.35, toX: 0.2, pose: "sneak", face: "neutral", scale: 0.92 }] },
  10: { place: "room", props: [{ kind: "moneybags", x: 0.5 }], actors: [{ role: "thief", x: 0.16, pose: "cheer", face: "happy" }, { role: "thief", x: 0.84, pose: "point", face: "sly" }] },
};
for (const [i, t] of Object.entries(toon)) { const s = S[Number(i)]; s.toon = t; delete s.bgSrc; delete s.bgReal; delete s.bgVideoSrc; s.sceneIndex = 100 + Number(i); }
const serveUrl = await bundle({ entryPoint: config.paths.remotionEntry, publicDir: config.paths.public,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } } }) });
const composition = await selectComposition({ serveUrl, id: "MysteryReel", inputProps });
const out = process.argv[2];
for (const f of [1030, 1250, 1420, 1560, 1730]) await renderStill({ composition, serveUrl, output: `${out}/f${f}.png`, inputProps, frame: f });
if (process.argv[3] === "video") await renderMedia({ composition, serveUrl, codec: "h264", inputProps, outputLocation: `${out}/toon-sample.mp4`, frameRange: [960, 1800], concurrency: 2 });
console.log("OK");
