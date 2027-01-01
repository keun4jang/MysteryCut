/** 대본(out/project.json 모양 파일)에 만화 설계만 새로 받아 저장한다(그림·게시 없음). 게시 폴더에서 실행해야 키를 읽는다.
 *   (cd 게시폴더 && npx tsx ../MysteryCut-toon/scripts/toonSpecOnly.mts <project.json> <저장할 project.json>) */
import fs from "node:fs";
import { attachToon } from "../src/assistants/toon.js";
const [inp, out] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(inp, "utf8"));
for (const s of j.inputProps.segments) delete s.toon;
await attachToon(j.inputProps.segments, j.idea);
fs.writeFileSync(out, JSON.stringify(j));
j.inputProps.segments.forEach((s: { text: string; toon?: unknown; bgReal?: unknown }, i: number) => console.log(i, s.bgReal ? "REAL" : "", s.text, "\n    ", JSON.stringify(s.toon)));
