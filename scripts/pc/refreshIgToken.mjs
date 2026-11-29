// 인스타 장기 토큰 갱신(PC용) — GitHub 의 refresh-token.yml 이 하던 일.
// 새 토큰을 이 PC의 .env 에 바꿔 넣고, GitHub 시크릿(IG_ACCESS_TOKEN)도 같이 갱신한다
// (PC가 고장 나 GitHub 게시로 되돌릴 때를 위한 대비). 토큰 값은 어디에도 출력하지 않는다.
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const envPath = path.join(repo, ".env");

const token = execSync("npx tsx src/tools/refreshInstagramToken.ts", {
  cwd: repo,
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
  timeout: 120_000,
}).trim();
if (!token || /\s/.test(token) || token.length < 40) {
  console.error("새 토큰을 받지 못했습니다(.env 는 그대로 둡니다).");
  process.exit(1);
}

const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
const line = `IG_ACCESS_TOKEN='${token}'`;
const i = lines.findIndex((l) => l.startsWith("IG_ACCESS_TOKEN="));
if (i >= 0) lines[i] = line;
else lines.push(line);
const tmp = `${envPath}.tmp`;
fs.writeFileSync(tmp, lines.join("\n"), { mode: 0o600 });
fs.renameSync(tmp, envPath);
console.log("PC .env 의 IG_ACCESS_TOKEN 갱신 완료");

const r = spawnSync("gh", ["secret", "set", "IG_ACCESS_TOKEN", "--repo", "keun4jang/MysteryCut"], {
  input: token,
  encoding: "utf8",
  shell: false,
});
console.log(r.status === 0 ? "GitHub 시크릿도 갱신 완료(대비용)" : "주의: GitHub 시크릿 갱신 실패(PC 게시에는 영향 없음)");
