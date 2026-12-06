/** 썸네일 시험판 비교(12/6): 같은 문구·사진으로 기존 / 사진 밝게+빨강 / 사진 밝게+빨강 없음 을 그린다. 사용: npx tsx scripts/thumbStyleSample.mts <outDir> */
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill } from "@remotion/renderer";
import { config } from "../src/config.js";
import { deriveGrade } from "../src/lib/grade.js";
import type { LongformInputProps } from "../src/types.js";

const outDir = process.argv[2] ?? "scratchpad/thumbs";
const CASES: Array<[string, string, string, string]> = [
  ["ship", "정원 60명 배에\n탄 14000명", "역사 기록", "broll/t-ship.jpg"],
  ["vault", "단 17분의 범행\n사라진 거액", "사건 모음", "broll/t-vault.png"],
];
const serveUrl = await bundle({
  entryPoint: config.paths.remotionEntry,
  publicDir: config.paths.public,
  webpackOverride: (c) => ({ ...c, resolve: { ...c.resolve, extensionAlias: { ".js": [".ts", ".tsx", ".js"], ".jsx": [".tsx", ".jsx"] } } }),
});
for (const [name, thumbTitle, thumbBadge, bg] of CASES) {
  for (const style of [undefined, "photoRed", "photoCalm"] as const) {
    const props: LongformInputProps = {
      title: "", thumbTitle, thumbBadge, centralQuestion: "", thumbQuery: "", thumbBgSrc: bg,
      chapters: [{ heading: "", visualQuery: "", bgSrc: bg, segments: [] }],
      grade: deriveGrade(name, thumbBadge), ...(style ? { thumbStyle: style } : {}),
    };
    const composition = await selectComposition({ serveUrl, id: "LongformThumb", inputProps: props });
    const file = `${name}-${style ?? "now"}.png`;
    await renderStill({ composition, serveUrl, output: path.resolve(outDir, file), inputProps: props, imageFormat: "png", frame: 0 });
    console.log(file);
  }
}
