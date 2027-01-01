/**
 * 만화 장면을 대본 없이 한 컷씩 그려 본다(게시 안 함, 네트워크 안 씀).
 *   npx tsx scripts/toonLab.mts <출력폴더> <설계.json> [지점,지점…]
 * 설계.json = { "이름": ToonSpec, … }, 지점 = 컷의 몇 % 에서 찍을지(기본 15,60,95)
 */
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
const [out, file, at = "15,60,95"] = process.argv.slice(2);
const specs = JSON.parse(fs.readFileSync(file, "utf8"));
fs.mkdirSync(out, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve("src/remotion/toonLab.tsx"), webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"] } } }) });
const browser = await openBrowser("chrome");
for (const [name, spec] of Object.entries(specs)) {
  const inputProps = { spec, frames: 120 } as Record<string, unknown>;
  const composition = await selectComposition({ serveUrl, id: "Lab", inputProps, puppeteerInstance: browser });
  for (const a of at.split(",")) await renderStill({ composition, serveUrl, inputProps, puppeteerInstance: browser, scale: 0.4, frame: Math.min(119, Math.round(Number(a) * 1.2)), imageFormat: "jpeg", output: `${out}/${name}-${a.padStart(2, "0")}.jpg` });
}
await browser.close({ silent: true });
console.log("OK");
