/**
 * 쇼츠 게시가 끝난 뒤 run-post.ps1 이 부른다: 실행 로그의 대본 → 카드뉴스 그림 → 내일 저녁 예약.
 *   npx tsx scripts/cardAuto.mts <실행 로그> [--check]
 * 단계마다 제한 시간이 있어 뒤에 기다리는 롱폼 게시를 오래 막지 않는다.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const log = path.resolve(process.argv[2]);
const out = path.join(path.dirname(log), "cards", path.basename(log, ".log"));
const run = (script: string, args: string[], minutes: number) =>
  spawnSync(process.execPath, ["--import", "tsx", path.join(here, script), ...args], { stdio: "inherit", timeout: minutes * 60_000, windowsHide: true }).status === 0;

// 만들기는 Gemini 혼잡이나 글 불합격으로 실패할 수 있어 한 번 더. 예약은 두 번 올라갈 수 있어 다시 하지 않는다
const made = run("cardNews.mts", [log, out], 12) || run("cardNews.mts", [log, out], 12);
if (!made) { console.error("카드뉴스 만들기 실패"); process.exit(1); }
process.exit(run("cardPost.mts", [out, ...process.argv.slice(3)], 22) ? 0 : 1);
