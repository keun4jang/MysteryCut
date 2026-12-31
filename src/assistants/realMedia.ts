import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { config } from "../config.js";
import { generateStructured } from "../lib/llm.js";
import type { SourceDoc } from "../lib/sources.js";
import type { NarratedSegment } from "../types.js";
import { CHILD_RE } from "./broll.js";

/**
 * 실제 자료 어시스트(12/1 사장님 요청: "실제 사건이면 실제 자료를 넣어 내용을 풍부하게").
 *
 * 두 갈래:
 *  ① 사장님 자료 폴더 — 사장님이 직접 허락받았거나 구입한 사진·영상. 저장소 밖
 *     `../자료/<사건 이름>/` 에 넣어 두면 그 사건 영상에 가장 먼저 쓴다.
 *     (저장소는 공개라 이 자료는 절대 커밋하지 않는다 — 그래서 저장소 밖에 둔다.)
 *     같은 폴더에 `출처.txt` 가 있으면 첫 줄을 화면 출처 표시로 쓴다.
 *  ② 위키미디어 공용 — 사건 원문(위키백과 문서)에 실린 사진 중 허락 없이 쓸 수 있는
 *     것만(퍼블릭 도메인·CC0·CC BY·CC BY-SA). 영문 위키백과가 '공정 이용'으로 올려 둔
 *     비자유 이미지는 공용(shared)이 아니라서 걸러진다.
 *
 * 방송 뉴스·다른 유튜브 영상·통신사 사진은 자동으로 가져오지 않는다(저작권 경고 위험).
 * 화면에는 항상 '실제 자료 · 출처'를 함께 띄운다(CC BY 저작자 표시 의무 + 시청자 신뢰).
 */

const BROLL_DIR = path.join(config.paths.public, "broll");
const UA = "MysteryCutBot/1.0 (https://github.com/keun4jang/MysteryCut; educational documentary)";

export interface RealAsset {
  /** public/ 상대경로 */
  src: string;
  kind: "image" | "video";
  origin: "owner" | "commons";
  /** 화면에 띄우는 짧은 출처(예: "Wikimedia Commons · John Doe · CC BY-SA 4.0") */
  credit: string;
  /** 설명란에 적는 긴 출처 한 줄 */
  creditLine: string;
  /** 파일 이름(무슨 사진인지 알려 주는 유일한 단서 — 만화 방식에서 어느 문장에 넣을지 고를 때 쓴다) */
  name?: string;
  /** 영상 길이(초) — 영상일 때만 */
  duration?: number;
  /** 세로로 긴 사진 — 액자에 넣으면 너무 작아져 화면 가득 보여 준다 */
  tall?: boolean;
}

/** 사장님 자료 폴더 위치: MYSTERYCUT_ASSETS_DIR 또는 저장소 옆 `자료` 폴더 */
export function ownerAssetsRoot(): string {
  return process.env.MYSTERYCUT_ASSETS_DIR?.trim() || path.resolve(config.paths.root, "..", "자료");
}

const normName = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣぀-ヿ一-鿿]/g, "");

/**
 * 폴더 이름이 사건을 가리키는가 — 폴더 이름(3자 이상)이 사건 제목·식별자·원문 제목 중
 * 하나에 통째로 들어 있거나 그 반대면 같은 사건으로 본다. 예: 폴더 "시모야마" ↔ "시모야마 사건".
 */
export function folderMatchesCase(folder: string, keys: string[]): boolean {
  const f = normName(folder);
  if (f.length < 3) return false;
  return keys.some((k) => {
    const n = normName(k);
    return n.length >= 3 && (n.includes(f) || f.includes(n));
  });
}

const IMG_EXT = /\.(jpe?g|png|webp)$/i;
const VID_EXT = /\.(mp4|webm)$/i;

async function ownerAssets(keys: string[], max: number): Promise<RealAsset[]> {
  const root = ownerAssetsRoot();
  let dirs: string[] = [];
  try {
    dirs = (await fs.readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return []; // 폴더가 없으면 조용히 건너뜀
  }
  const dir = dirs.find((d) => folderMatchesCase(d, keys));
  if (!dir) return [];
  const abs = path.join(root, dir);
  const files = (await fs.readdir(abs)).filter((f) => IMG_EXT.test(f) || VID_EXT.test(f)).sort();
  let credit = "";
  try {
    credit = (await fs.readFile(path.join(abs, "출처.txt"), "utf8")).split(/\r?\n/)[0].trim().slice(0, 60);
  } catch {
    /* 출처 파일 없음 — 화면 출처 표시 생략 */
  }
  const out: RealAsset[] = [];
  for (const f of files.slice(0, max)) {
    const ext = path.extname(f).toLowerCase();
    const name = `real-owner-${out.length}${ext}`;
    const dest = path.join(BROLL_DIR, name);
    await fs.copyFile(path.join(abs, f), dest);
    const asset: RealAsset = {
      src: `broll/${name}`,
      kind: VID_EXT.test(f) ? "video" : "image",
      origin: "owner",
      credit,
      creditLine: credit ? `${f} — ${credit}` : "",
      name: f,
    };
    if (asset.kind === "video") {
      try {
        const { getVideoMetadata } = await import("@remotion/renderer");
        const meta = await getVideoMetadata(dest);
        if (!meta.durationInSeconds || meta.durationInSeconds < 2 || meta.codec === "unknown") throw new Error("읽을 수 없음");
        asset.duration = meta.durationInSeconds;
      } catch {
        console.log(`   📁 사장님 자료 "${f}" — 영상을 읽지 못해 건너뜀`);
        await fs.rm(dest, { force: true });
        continue;
      }
    }
    out.push(asset);
  }
  if (out.length) console.log(`   📁 사장님 자료 폴더 "${dir}" → ${out.length}개 사용`);
  return out;
}

// ── 위키미디어 공용 ─────────────────────────────────────────────────────────

interface ExtMeta {
  [k: string]: { value?: string } | undefined;
}
export interface CommonsFile {
  title: string;
  imagerepository?: string;
  imageinfo?: Array<{
    thumburl?: string;
    url?: string;
    descriptionurl?: string;
    width?: number;
    height?: number;
    mime?: string;
    extmetadata?: ExtMeta;
  }>;
}

const stripHtml = (s = "") =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** 허락 없이 쓸 수 있는 라이선스인가(비영리 전용·변경 금지·공정 이용은 제외) */
export function freeLicense(meta: ExtMeta = {}): string | undefined {
  const code = (meta.License?.value ?? "").toLowerCase();
  const short = stripHtml(meta.LicenseShortName?.value ?? "");
  const both = `${code} ${short.toLowerCase()}`;
  if (/\b(nc|nd)\b|non-?commercial|no ?deriv|fair use|non-free|copyrighted free use provided/.test(both.replace(/-/g, " ")))
    return undefined;
  if (/^cc0|^pd|public domain|no restrictions/.test(code) || /public domain|^pd\b|cc0|no restrictions/i.test(short))
    return short || "Public domain";
  if (/^cc-by(-sa)?-\d/.test(code) || /^cc by(-sa)? \d/i.test(short)) return short || code.toUpperCase();
  return undefined;
}

/** 아이콘·깃발·로고 같은 장식 파일(사건 자료가 아님) */
const DECOR_RE =
  /(logo|icon|location[ _]map|locator|flag[ _]of|coat[ _]of[ _]arms|seal[ _]of|emblem|insignia|pictogram|symbol|stub|commons-|wiki(pedia|source|news|quote|data)|ambox|padlock|nuvola|crystal|signature|blank|question[ _]book|edit-clear|gnome-|oojs|red[ _]pog|location[ _]dot|disambig|folder[ _]hexagonal|speaker|loudspeaker)/i;
/** 시청자가 보기 힘든 자료(시신·처형 등) — 연령 제한·수익 제한 위험 */
const GORY_RE = /\b(corpse|cadaver|dead bod(y|ies)|autopsy|post-?mortem|execut(ion|ed)|hanging|lynch\w*|decapitat\w*|beheading|mutilat\w*|nude|naked|victims? bod(y|ies)|human remains|skeleton of)\b/i;
/** 살아 있는 인물일 수 있는 사진 — 채널 규칙(생존 인물 특정 금지) */
const LIVING_RE = /living people|\b(19[4-9]\d|20[0-2]\d) births\b/i;

/**
 * 공용 파일 1개 → 쓸 수 있으면 출처 정보, 아니면 이유.
 * 네트워크 없이 검사할 수 있게 순수 함수로 둔다(testSafetyGates 에서 호출).
 */
export function vetCommonsFile(f: CommonsFile): { ok: true; license: string; artist: string } | { ok: false; why: string } {
  const info = f.imageinfo?.[0];
  if (!info) return { ok: false, why: "정보 없음" };
  if (f.imagerepository !== "shared") return { ok: false, why: "공용 파일 아님(공정 이용 등)" };
  if (!/^image\/(jpeg|png|tiff|webp)$/.test(info.mime ?? "")) return { ok: false, why: "사진 형식 아님" };
  if ((info.width ?? 0) < 500 || (info.height ?? 0) < 380) return { ok: false, why: "너무 작음" };
  if (DECOR_RE.test(f.title)) return { ok: false, why: "장식 파일" };
  const meta = info.extmetadata ?? {};
  const license = freeLicense(meta);
  if (!license) return { ok: false, why: "자유 라이선스 아님" };
  const text = [f.title, stripHtml(meta.ImageDescription?.value), meta.Categories?.value ?? "", stripHtml(meta.ObjectName?.value)].join(" ");
  const restrictions = (meta.Restrictions?.value ?? "").toLowerCase();
  if (CHILD_RE.test(text)) return { ok: false, why: "아동" };
  // 나치 상징·지도부 사진은 광고 제한·신고 위험(1/1 시험에서 경례·깃발 사진이 들어옴)
  if (/hitler|himmler|goebbels|heydrich|\bnazi|nsdap|swastika|hakenkreuz|waffen-ss/i.test(text)) return { ok: false, why: "나치 관련 사진" };
  if (GORY_RE.test(text)) return { ok: false, why: "보기 힘든 자료" };
  if (LIVING_RE.test(text) || restrictions.includes("personality")) return { ok: false, why: "생존 인물 가능성" };
  if (restrictions.includes("trademark")) return { ok: false, why: "상표" };
  // 작가 이름이 '미상'이거나 설명문처럼 길면 화면에는 생략한다(설명란 출처에 파일 주소가 남는다)
  const rawArtist = stripHtml(meta.Artist?.value);
  const artist = /unknown|anonymous|미상/i.test(rawArtist) || rawArtist.length > 40 ? "" : rawArtist;
  return { ok: true, license, artist };
}

interface WikiPage {
  host: string;
  title: string;
}

/** 원문 문서 → 위키백과 문서 위치(위키뉴스·위키문헌 문서에는 사건 사진이 거의 없어 제외) */
function wikiPageOf(doc: SourceDoc): WikiPage | undefined {
  try {
    const host = new URL(doc.url).host;
    return /\.wikipedia\.org$/.test(host) ? { host, title: doc.title } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 같은 사건의 다른 언어판 문서 — 사건이 일어난 나라의 언어판에 기록 사진이 더 많다
 * (12/1 실측: 시모야마 사건은 한국어·영어판에 쓸 사진이 거의 없음).
 */
const EXTRA_LANGS = ["ja", "en", "ko", "zh", "de", "fr", "es", "ru", "it"];
async function otherLanguagePages(page: WikiPage): Promise<WikiPage[]> {
  const qs = new URLSearchParams({
    format: "json",
    origin: "*",
    action: "query",
    titles: page.title,
    redirects: "1",
    prop: "langlinks",
    lllimit: "500",
  });
  const res = await fetch(`https://${page.host}/w/api.php?${qs}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { query?: { pages?: Record<string, { langlinks?: Array<{ lang: string; "*": string }> }> } };
  const links = Object.values(json.query?.pages ?? {}).flatMap((p) => p.langlinks ?? []);
  return EXTRA_LANGS.flatMap((lang) => {
    const hit = links.find((l) => l.lang === lang);
    return hit ? [{ host: `${lang}.wikipedia.org`, title: hit["*"] }] : [];
  });
}

async function commonsFilesOf(page: WikiPage): Promise<CommonsFile[]> {
  const { host } = page;
  const qs = new URLSearchParams({
    format: "json",
    origin: "*",
    action: "query",
    titles: page.title,
    redirects: "1",
    generator: "images",
    gimlimit: "50",
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "1600",
  });
  const res = await fetch(`https://${host}/w/api.php?${qs}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { query?: { pages?: Record<string, CommonsFile> } };
  return Object.values(json.query?.pages ?? {});
}

async function commonsAssets(sources: SourceDoc[], max: number): Promise<RealAsset[]> {
  const out: RealAsset[] = [];
  const seen = new Set<string>();
  const pages = sources.flatMap((d) => wikiPageOf(d) ?? []);
  // 원문 문서들 다음에, 첫 문서의 다른 언어판을 이어서 본다
  if (pages[0]) {
    const more = await otherLanguagePages(pages[0]).catch(() => []);
    for (const m of more) if (!pages.some((p) => p.host === m.host)) pages.push(m);
  }
  for (const doc of pages.slice(0, 8)) {
    if (out.length >= max) break;
    let files: CommonsFile[] = [];
    try {
      files = await commonsFilesOf(doc);
    } catch {
      continue;
    }
    let skipped = 0;
    for (const f of files) {
      if (out.length >= max) break;
      // 같은 공용 파일이 언어판마다 다른 접두어로 온다(File:·파일:·Datei:) — 접두어를 떼고 비교
      // (12/1 드라이런: 자판기 사진 한 장이 4번 들어감)
      const key = f.title.replace(/^[^:]+:/, "").replace(/_/g, " ").trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const v = vetCommonsFile(f);
      if (!v.ok) {
        skipped++;
        continue;
      }
      const info = f.imageinfo![0];
      const link = info.thumburl ?? info.url;
      if (!link) continue;
      try {
        const img = await fetch(link, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
        if (!img.ok) continue;
        const buf = Buffer.from(await img.arrayBuffer());
        if (buf.length < 8_000 || buf.length > 12 * 1024 * 1024) continue;
        const ext = buf[0] === 0x89 ? "png" : "jpg";
        const name = `real-commons-${out.length}.${ext}`;
        await fs.writeFile(path.join(BROLL_DIR, name), buf);
        const fileName = f.title.replace(/^[^:]+:/, "");
        const credit = ["Wikimedia Commons", v.artist, v.license].filter(Boolean).join(" · ");
        out.push({
          src: `broll/${name}`,
          kind: "image",
          origin: "commons",
          credit,
          tall: (info.height ?? 0) > (info.width ?? 0) * 1.15,
          name: fileName,
          creditLine: `${fileName} — ${v.artist || "작가 미상"}, ${v.license} (${info.descriptionurl ?? "Wikimedia Commons"})`,
        });
        console.log(`   🏛️  실제 자료: "${fileName}" (${v.license})`);
      } catch {
        /* 한 장 실패는 건너뜀 */
      }
    }
    if (skipped) console.log(`   🏛️  "${doc.title}" 문서 사진 ${skipped}장은 쓰지 않음(라이선스·장식·인물·크기)`);
  }
  return out;
}

/** 사건의 실제 자료 모으기 — 사장님 자료가 먼저, 그다음 위키미디어 공용. 실패해도 빈 목록(게시는 계속). */
export async function gatherRealMedia(
  sources: SourceDoc[],
  keys: string[],
  max = 6,
): Promise<RealAsset[]> {
  await fs.mkdir(BROLL_DIR, { recursive: true });
  const own = await ownerAssets([...keys, ...sources.map((s) => s.title)], max).catch(() => []);
  const rest = own.length < max ? await commonsAssets(sources, max - own.length).catch(() => []) : [];
  return [...own, ...rest];
}

const MatchSchema = z.object({ photos: z.array(z.object({ p: z.number(), i: z.number() })) });

/**
 * 사진마다 '그 사진이 보여 주는 것을 말하는 문장'을 무료 Gemini 에게 묻는다(파일 이름으로 판단).
 * 돌려주는 값: 자료 번호 → 문장 번호. 맞는 문장이 없는 사진은 들어 있지 않다.
 */
async function matchAssets(segments: NarratedSegment[], assets: RealAsset[], limit: number): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const named = assets.map((a, k) => ({ a, k })).filter((x) => x.a.name);
  if (!named.length) return out;
  const res = await generateStructured({
    schema: MatchSchema,
    system: [
      "You place record photos into a narrated true-story video. You only see each photo's file name.",
      "For each photo p, return the line i whose words name the very thing the photo shows (a place, object, building, vehicle, document or person named in that line).",
      "Example: a photo named 'Monopoly.jpg' belongs to the line that mentions the Monopoly board, not to any other line.",
      "If no line names what the photo shows, or the file name does not tell you what it shows, return i = -1. Never guess: a photo on the wrong line is worse than no photo.",
      "Use each line at most once. Return an entry for every photo.",
    ].join("\n"),
    user: `Narration lines:\n${segments.slice(0, limit).map((s, i) => `[${i}] ${s.text}`).join("\n")}\n\nPhotos:\n${named.map((x) => `P${x.k}: ${x.a.name}`).join("\n")}`,
    temperature: 0.2,
    maxRetries: 1,
  });
  const taken = new Set<number>();
  for (const m of res.photos) {
    const k = Math.round(m.p);
    const i = Math.round(m.i);
    if (!named.some((x) => x.k === k) || out.has(k) || i < 0 || i >= limit || taken.has(i)) continue;
    out.set(k, i);
    taken.add(i);
  }
  return out;
}

/**
 * 쇼츠에 실제 자료 배치 — 사진은 '그 사진이 나오는 문장'에만 넣는다
 * (12/27 사장님 지시 "맞는 것만 넣어": 기관실 습격 문장에 모노폴리 판 사진이 나왔음. 전에는 내용과
 * 상관없이 앞에서부터 고르게 뿌렸다). 맞는 문장이 없는 위키미디어 사진은 쓰지 않는다.
 * 사장님 자료는 사장님이 그 사건용으로 직접 넣은 것이라, 맞는 문장을 못 찾으면 예전처럼 장면에 고르게 넣는다.
 * 마지막 3컷(댓글 유도 + 롱폼 안내 배지)은 건드리지 않는다. 돌려주는 값: 실제로 화면에 쓴 자료.
 */
export async function placeRealMedia(segments: NarratedSegment[], assets: RealAsset[]): Promise<RealAsset[]> {
  if (!assets.length || !segments.length) return [];
  const limit = Math.max(1, segments.length - 3);
  const put = (s: NarratedSegment, a: RealAsset) => {
    if (a.kind === "video") {
      s.bgVideoSrc = a.src;
      s.bgVideoDuration = a.duration;
    } else {
      s.bgSrc = a.src;
      delete s.bgVideoSrc;
      delete s.bgVideoDuration;
    }
    delete s.bgBlur;
    s.bgReal = { credit: a.credit, origin: a.origin, ...(a.tall ? { tall: true } : {}), ...(a.name ? { name: a.name } : {}) };
  };
  let match = new Map<number, number>();
  try {
    match = await matchAssets(segments, assets, limit);
  } catch (e) {
    console.warn(`   ⚠️ 사진-문장 맞추기 실패 — 위키미디어 사진은 쓰지 않음: ${e instanceof Error ? e.message : e}`);
  }
  const used: RealAsset[] = [];
  const taken = new Set<number>();
  for (const [k, i] of match) {
    put(segments[i], assets[k]);
    taken.add(i);
    used.push(assets[k]);
    console.log(`   🏛️  ${i + 1}번째 문장 ← 실제 자료 "${assets[k].name}"`);
  }
  // 맞는 문장을 못 찾은 사장님 자료: 아직 비어 있는 장면에 고르게
  const rest = assets.filter((a, k) => a.origin === "owner" && !match.has(k));
  if (rest.length) {
    const sceneOf = (s: NarratedSegment, i: number) => s.sceneIndex ?? i;
    const busy = new Set([...taken].map((i) => sceneOf(segments[i], i)));
    const free = [...new Set(segments.slice(0, limit).map(sceneOf))].filter((sc) => !busy.has(sc));
    const n = Math.min(rest.length, Math.ceil(free.length / 2));
    for (let k = 0; k < n; k++) {
      const scene = free[Math.floor((k * free.length) / n)];
      for (const [i, s] of segments.entries()) if (i < limit && sceneOf(s, i) === scene) put(s, rest[k]);
      used.push(rest[k]);
      console.log(`   🏛️  장면 ${scene + 1} ← 사장님 자료 ${rest[k].src}`);
    }
  }
  const dropped = assets.length - used.length;
  if (dropped) console.log(`   🏛️  맞는 문장이 없는 사진 ${dropped}장은 쓰지 않음`);
  return used;
}

/** 설명란 참고자료에 실제 자료 출처를 덧붙이고, '자료 이미지' 안내 문구를 실제와 맞게 바꾼다 */
export function withRealMediaCredits(citation: string, used: RealAsset[]): string {
  const lines = used.map((a) => a.creditLine).filter(Boolean);
  if (!used.length) return citation;
  const fixed = citation.replace(
    "영상 속 인물·장소 이미지는 실제 사건 자료가 아닌 내용 이해를 위한 자료 이미지입니다.",
    "화면에 '관련 기록 사진'·'실제 자료'라고 표시된 이미지만 사건과 관련된 기록 자료이며, 그 밖의 화면은 내용 이해를 위한 자료 이미지입니다.",
  );
  return lines.length ? `${fixed}\n\n영상 속 실제 자료 출처\n${lines.map((l) => `- ${l}`).join("\n")}` : fixed;
}
