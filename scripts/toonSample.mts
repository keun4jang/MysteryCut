import fs from "node:fs";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { config } from "../src/config.js";
const { inputProps } = JSON.parse(fs.readFileSync("out/project.json", "utf8"));
const S = inputProps.segments;
const toon: Record<number, unknown> = {
  6: { place: "rail-night", cam: "right", props: [{ kind: "train", x: 0.42 }, { kind: "signal", x: 0.9 }],
       actors: [{ role: "thief", x: -0.2, toX: 0.34, z: 0.1, pose: "run", face: "angry" }, { role: "thief", x: -0.5, toX: 0.1, z: 0.3, pose: "run", face: "sly" }, { role: "worker", x: 0.7, z: 0.2, pose: "shock", face: "scared" }] },
  7: { place: "rail-night", cam: "left", props: [{ kind: "train", x: -0.1 }, { kind: "truck", x: 0.92, z: 0.34, scale: 0.9 }],
       actors: [{ role: "thief", x: 0.05, toX: 0.56, z: 0.06, pose: "carry", face: "sly" }, { role: "thief", x: -0.2, toX: 0.34, z: 0.2, pose: "carry", face: "neutral" }, { role: "thief", x: -0.45, toX: 0.12, z: 0.36, pose: "carry", face: "sly" }] },
  8: { place: "street-night", cam: "right", props: [{ kind: "truck", x: 0.1, toX: 1.5, z: 0.7 }], actors: [{ role: "thief", x: 0.22, z: 0.12, pose: "cheer", face: "happy" }, { role: "police", x: 1.25, toX: 0.8, z: 0.3, pose: "run", face: "angry" }] },
  9: { place: "farm-dusk", cam: "push", props: [{ kind: "house", x: 0.62 }], actors: [{ role: "thief", x: -0.15, toX: 0.4, z: 0.1, toZ: 0.3, pose: "sneak", face: "sly" }, { role: "thief", x: -0.4, toX: 0.2, z: 0.25, toZ: 0.45, pose: "sneak", face: "neutral" }] },
  10: { place: "room", cam: "left", props: [{ kind: "table", x: 0.5, z: 0.5 }, { kind: "moneybags", x: 0.5, z: 0.16 }], actors: [{ role: "thief", x: 0.17, z: 0.08, pose: "cheer", face: "happy" }, { role: "thief", x: 0.84, z: 0.22, pose: "point", face: "sly" }] },
};
for (const [i, t] of Object.entries(toon)) { const s = S[Number(i)]; s.toon = t; delete s.bgSrc; delete s.bgReal; delete s.bgVideoSrc; s.sceneIndex = 100 + Number(i); }
const serveUrl = await bundle({ entryPoint: config.paths.remotionEntry, publicDir: config.paths.public,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } } }) });
const composition = await selectComposition({ serveUrl, id: "MysteryReel", inputProps });
const out = process.argv[2];
for (const f of [1030, 1250, 1420, 1560, 1730]) await renderStill({ composition, serveUrl, output: `${out}/f${f}.png`, inputProps, frame: f });
if (process.argv[3] === "video") await renderMedia({ composition, serveUrl, codec: "h264", inputProps, outputLocation: `${out}/toon-sample.mp4`, frameRange: [960, 1800], concurrency: 2 });
console.log("OK");
