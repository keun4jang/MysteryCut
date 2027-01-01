/**
 * 카드뉴스 그림을 유튜브 '게시물'에 예약한다(1/2 사장님 지시 '카드뉴스도 항상 올라가게').
 *   npx tsx scripts/cardPost.mts <카드 폴더> [--at "2027-01-03 20:30"] [--check]
 * 유튜브 게시물 API 는 협력사 전용(2027 일반 공개 예정)이라 ego lite 브라우저로 올린다. 클로드는 쓰지 않는다.
 * - 이 브라우저는 여러 채널이 함께 쓴다: 미스터리컷으로 바꿔 올리고, 끝나면 반드시 원래 채널로 되돌린다.
 * - 채널·날짜·시각·장수가 하나라도 다르면 예약 버튼을 누르지 않는다.
 * - --check: 화면을 다 채우고 확인만 한 뒤 취소한다(게시 안 함).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHANNEL = "UCch_MXbuLwBQOZDMPXbFmCQ";
const HANDLE = "@미스터리컷";

const args = process.argv.slice(2);
const dir = path.resolve(args[0] ?? "");
const check = args.includes("--check");
const atArg = args.includes("--at") ? args[args.indexOf("--at") + 1] : "";
const marker = path.join(dir, "posted.json");
if (fs.existsSync(marker)) {
  // 예약 버튼을 누른 뒤 결과를 못 본 경우도 포함 — 두 번 올리는 것보다 한 번 빠지는 게 낫다
  console.log(`이미 예약(또는 시도)한 카드뉴스라 건너뜀: ${fs.readFileSync(marker, "utf8")}`);
  process.exit(0);
}
const files = fs.readdirSync(dir).filter((f) => /^\d\d\.png$/.test(f)).sort().map((f) => path.join(dir, f).replace(/\\/g, "/"));
const text = fs.readFileSync(path.join(dir, "게시글.txt"), "utf8").trim();
if (files.length < 4 || files.length > 10) throw new Error(`카드 ${files.length}장(4~10장이어야 함)`);
if (!text) throw new Error("게시글이 비어 있음");

// 예약 시각: 내일 17:00~22:45 사이 15분 단위(유튜브 선택지), 매번 다르게
const at = atArg ? new Date(atArg.replace(" ", "T")) : new Date();
if (!atArg) {
  at.setDate(at.getDate() + 1);
  const q = Math.floor(Math.random() * 24);
  at.setHours(17 + Math.floor(q / 4), (q % 4) * 15, 0, 0);
}
if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() + 15 * 60_000 || at.getMinutes() % 15) throw new Error("예약 시각이 잘못됨");
const pad = (n: number) => String(n).padStart(2, "0");
const date = at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s+/g, " ");
const shown = `${at.getFullYear()}. ${at.getMonth() + 1}. ${at.getDate()}. ${pad(at.getHours())}:${pad(at.getMinutes())}`;
const space = `mysterycut card ${Date.now()}`;

/** ego-browser 안에서 도는 코드. 바깥 변수는 P 로만 받는다 */
const script = `
const P = ${JSON.stringify({ CHANNEL, HANDLE, files, text, date, time, shown, check, marker: marker.replace(/\\/g, "/"), space })};
const fsp = await import("node:fs/promises");
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const SWITCH = "https://www.youtube.com/channel_switcher?next=%2Faccount&feature=settings";
// 다른 작업이 브라우저를 쓰는 중이면 채널을 바꾸지 않고 기다린다
for (let i = 0; ; i++) {
  const busy = (await listTaskSpaces()).filter((s) => s.ownership === "agent");
  if (!busy.length) break;
  if (i >= 20) throw new Error("다른 작업이 브라우저를 계속 쓰는 중");
  await w(30000);
}
const task = await createTaskSpace(P.space);
const page = task.page("p1");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
const current = async () => {
  // 목록이 가끔 안 뜬다(1/2 시험에서 1번) — 다시 열어 본다. 쓰다 만 글의 '나가시겠습니까' 창도 닫는다
  for (let i = 1; ; i++) {
    try {
      await page.acceptDialog().catch(() => {});
      await page.goto(SWITCH);
      await page.waitForSelector("ytd-account-item-renderer", { timeout: 20000 });
      break;
    } catch (e) { console.log("채널 목록 다시 열기", i, String(e).slice(0, 120)); if (i >= 4) throw e; await w(5000); }
  }
  return page.evaluate(() => [...document.querySelectorAll("ytd-account-item-renderer")].filter((e) => e.data?.isSelected).map((e) => e.innerText.match(/@\\S+/)?.[0])[0] ?? null);
};
const switchTo = async (handle) => {
  const now = await current();
  if (now === handle) return;
  await page.evaluate((h) => {
    const e = [...document.querySelectorAll("ytd-account-item-renderer")].find((x) => x.innerText.match(/@\\S+/)?.[0] === h);
    if (!e) throw new Error("채널 목록에 없음: " + h);
    e.scrollIntoView({ block: "center" });
    e.setAttribute("data-mc", "1");
  }, handle);
  await page.click("css:ytd-account-item-renderer[data-mc] tp-yt-paper-icon-item");
  await page.waitForFunction(() => !location.pathname.includes("channel_switcher"), undefined, { timeout: 20000 }).catch(async () => {
    // 관리자 채널은 확인 창이 뜨기도 한다
    await page.evaluate(() => [...document.querySelectorAll("yt-confirm-dialog-renderer button")].find((b) => b.innerText.trim() === "확인")?.click());
    await w(5000);
  });
  if ((await current()) !== handle) throw new Error("채널을 바꾸지 못함: " + handle);
};
const before = await current();
console.log("원래 채널:", before);
let failed = null;
try {
  await switchTo(P.HANDLE);
  await page.goto("https://www.youtube.com/channel/" + P.CHANNEL + "/posts?show_create_dialog=1");
  await page.waitForSelector('role:button[name="이미지 추가"]', { timeout: 30000 });
  await page.click('role:button[name="이미지 추가"]');
  const box = "css:ytd-backstage-post-dialog-renderer #contenteditable-root";
  await page.waitForSelector(box, { timeout: 15000 });
  await page.click(box);
  await page.keyboard.insertText(P.text);
  const fc = page.waitForFileChooser({ timeout: 15000 });
  await page.click('role:button[name="컴퓨터에서 선택"]');
  await (await fc).setFiles(P.files);
  // 작은 그림 단추가 장수만큼 생기고 게시 단추가 켜질 때까지
  await page.waitForFunction(() => !!document.querySelector('ytd-backstage-post-dialog-renderer button[aria-label="게시"]:not([disabled])'), undefined, { timeout: 90000 });
  await w(3000);
  const survey = () => page.evaluate(() => [...document.querySelectorAll("tp-yt-paper-dialog")].filter((d) => /만족하시나요/.test(d.innerText)).forEach((d) => d.querySelector('button[aria-label="닫기"]')?.click()));
  await survey();
  await page.click('role:button[name="작업 메뉴"]');
  await page.waitForSelector('role:menuitem[name="게시물 예약"]', { timeout: 10000 });
  await page.click('role:menuitem[name="게시물 예약"]');
  await page.waitForSelector("css:ytd-calendar-date-picker #date-picker", { timeout: 10000 });
  await page.click("css:ytd-calendar-date-picker #date-picker");
  await w(1000);
  await page.evaluate(() => { const i = document.querySelector("ytd-calendar-date-picker #date-input input"); i.focus(); i.select(); });
  await page.keyboard.insertText(P.date);
  await page.keyboard.press("Enter");
  await w(1000);
  await page.click("css:ytd-date-time-picker-renderer #time-picker");
  await w(1000);
  await page.evaluate((t) => [...document.querySelectorAll("#time-listbox tp-yt-paper-item")].find((x) => x.textContent.replace(/\\s+/g, " ").trim() === t)?.click(), P.time);
  await w(1000);
  await survey();
  await w(800);
  const st = await page.evaluate(() => {
    const n = (t) => (t ?? "").replace(/\\s+/g, " ").trim();
    const d = document.querySelector("ytd-backstage-post-dialog-renderer");
    return {
      url: location.href,
      date: n(document.querySelector("#date-label-text")?.innerText),
      time: n(document.querySelector("#time-label-text")?.innerText),
      text: n(d.querySelector("#contenteditable-root")?.innerText),
      thumbs: [...d.querySelectorAll("img")].filter((i) => i.src.startsWith("data:image") && i.closest("button,[role=button]")).length,
      ready: !!d.querySelector('button[aria-label="예약"]:not([disabled])'),
    };
  });
  console.log("확인:", JSON.stringify(st));
  const wrong = [
    !st.url.includes(P.CHANNEL) && "채널", st.date !== P.date && "날짜", st.time !== P.time && "시각",
    st.text !== P.text.replace(/\\s+/g, " ").trim() && "글", st.thumbs !== P.files.length && "장수", !st.ready && "예약 단추",
  ].filter(Boolean);
  if (wrong.length) throw new Error("화면이 예상과 달라 올리지 않음: " + wrong.join(", "));
  if (P.check) {
    await page.click('css:ytd-backstage-post-dialog-renderer button[aria-label="취소"]').catch(() => {});
    console.log("시험 통과(게시 안 함)");
  } else {
    await fsp.writeFile(P.marker, JSON.stringify({ state: "예약 단추 누름", at: P.shown }));
    await page.click('css:ytd-backstage-post-dialog-renderer button[aria-label="예약"]');
    await w(9000);
    await page.goto("https://www.youtube.com/channel/" + P.CHANNEL + "/posts");
    await page.waitForSelector('role:tab[name="예약됨"]', { timeout: 30000 });
    await page.click('role:tab[name="예약됨"]');
    await w(5000);
    const url = await page.evaluate((shown) => [...document.querySelectorAll("ytd-backstage-post-renderer")].filter((e) => e.innerText.includes(shown + " 예정")).map((e) => e.querySelector("a[href*='/post/']")?.href)[0] ?? null, P.shown);
    if (!url) throw new Error("예약 단추는 눌렀지만 예약 목록에서 찾지 못함 — 유튜브 게시물 탭 확인 필요");
    await fsp.writeFile(P.marker, JSON.stringify({ state: "예약됨", at: P.shown, url }));
    console.log("예약됨:", P.shown, url);
  }
} catch (e) { failed = e; }
// 무슨 일이 있어도 원래 채널로 되돌린다
if (before && before !== P.HANDLE) {
  for (let i = 1; i <= 3; i++) {
    try { await switchTo(before); console.log("채널 되돌림:", before); break; }
    catch (e) {
      console.log("⚠ 원래 채널로 되돌리지 못함:", before, i, String(e).slice(0, 200));
      // 다른 프로젝트가 엉뚱한 채널에 올릴 수 있으므로 실패로 알린다
      if (i === 3) failed ??= new Error("카드뉴스 처리는 끝났지만 브라우저 채널을 " + before + " 로 되돌리지 못함 — 직접 바꿔야 함");
      await w(5000);
    }
  }
}
await task.finish({ keep: [] });
if (failed) throw failed;
console.log("CARD_OK");
`;

const bin = path.join(os.homedir(), ".local/share/ego/active_version_dir/ego-browser");
const exe = [`${bin}.exe`, bin].find((f) => fs.existsSync(f));
if (!exe) throw new Error("ego-browser 를 찾지 못함");
console.log(`카드 ${files.length}장 → ${shown}${check ? " (시험)" : ""}`);
const r = spawnSync(exe, ["nodejs"], { input: script, encoding: "utf8", timeout: 20 * 60_000, windowsHide: true, maxBuffer: 1 << 24 });
console.log((r.stdout ?? "").trim());
if (!/CARD_OK/.test(r.stdout ?? "")) {
  console.error(`카드뉴스 예약 실패: ${r.error?.message ?? ""} ${(r.stderr ?? "").trim().slice(0, 1500)}`);
  process.exit(1);
}
