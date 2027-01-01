/**
 * 만화 장면 설계도(ToonSpec) — 대본 단계(Gemini)가 문장마다 채우고, src/remotion/Toon.tsx 가 그대로 그린다.
 * 그림 파일·그림 AI 없이 코드로 그리므로 고를 수 있는 것은 아래 목록이 전부다.
 */
import { z } from "zod";

export const TOON_OUTDOOR = ["rail-night", "street-night", "city-day", "farm-dusk", "field-day", "forest-night", "snow-mountain", "sea-day", "sea-night", "desert-day", "mountain-day", "cliff-day", "battlefield", "plaza-day", "plaza-night", "aerial-day", "aerial-night", "camp-night", "border-night", "ruins-day", "airfield-day", "airfield-night"] as const;
export const TOON_INDOOR = ["room", "court", "office", "hospital", "prison", "hall", "hall-night", "palace", "archive", "factory", "cave", "station"] as const;
export const TOON_PLACES = [...TOON_OUTDOOR, ...TOON_INDOOR] as const;
export const TOON_ROLES = ["man", "woman", "thief", "police", "judge", "detective", "worker", "shadow", "doctor", "soldier", "sailor", "elder", "child", "farmer", "pilot"] as const;
export const TOON_POSES = ["stand", "walk", "run", "point", "shock", "carry", "cheer", "sneak", "think", "talk", "read", "wave", "rescue", "work", "sit", "crouch", "mourn", "speech"] as const;
export const TOON_FACES = ["neutral", "scared", "angry", "happy", "sly", "sad"] as const;
export const TOON_PROPS = [
  "train", "truck", "car", "ship", "boat", "plane", "moneybags", "signal", "house", "table", "desk", "tree", "rock", "tent",
  "crate", "safe", "bed", "campfire", "lighthouse", "footprints", "medkit", "stretcher", "rope", "sandbags", "magnifier", "question", "document", "clock", "medal",
  "podium", "pillar", "gears", "statue", "fountain", "object",
] as const;
export const TOON_CAMS = ["right", "left", "push", "reveal", "dolly", "tilt"] as const;
export const TOON_CROWDS = ["audience", "onlookers", "panic", "cheer", "march"] as const;
export const TOON_FX = ["explosion", "fire", "rain", "storm", "fog", "searchlight", "spotlight", "sparks", "confetti", "leaves"] as const;
export const TOON_SHOTS = ["epic", "wide", "medium", "close"] as const;
/** 이야기 속 물건 그림(Fluent Emoji, MIT) — src/remotion/assets/toonObjects.json 에 있는 것만 */
export const TOON_OBJECTS = ["airplane", "amphora", "anchor", "axe", "balance-scale", "bell", "bomb", "bone", "books", "bow-and-arrow", "briefcase", "broken-chain", "bus", "camera", "candle", "castle", "chains", "classical-building", "closed-book", "coffin", "coin", "compass", "crown", "crystal-ball", "deer", "diya-lamp", "dna", "dog-face", "door", "dove", "eagle", "envelope", "eye", "fire", "flashlight", "fountain-pen", "framed-picture", "gear", "gem-stone", "ghost", "globe-showing-europe-africa", "hammer-and-wrench", "hammer-and-pick", "hole", "hourglass-not-done", "identification-card", "key", "ladder", "light-bulb", "link", "locked", "locomotive", "love-letter", "luggage", "magnifying-glass-tilted-left", "mantelpiece-clock", "medical-symbol", "megaphone", "microscope", "military-helmet", "military-medal", "moai", "money-bag", "motorcycle", "movie-camera", "necktie", "newspaper", "oil-drum", "old-key", "open-book", "package", "parachute", "passenger-ship", "paw-prints", "pick", "pill", "police-car", "postbox", "ring", "rocket", "rose", "sailboat", "scroll", "shield", "ship", "skull", "snake", "speedboat", "spider", "stethoscope", "stopwatch", "studio-microphone", "telescope", "television", "test-tube", "thermometer", "ticket", "toolbox", "top-hat", "tractor", "trophy", "umbrella", "volcano", "warning", "watch", "wolf", "wood", "world-map", "wrench", "t-rex", "tiger", "bear", "owl", "cat", "snow-capped-mountain"] as const;

export type ToonPlace = (typeof TOON_PLACES)[number];
export type ToonRole = (typeof TOON_ROLES)[number];
export type ToonPose = (typeof TOON_POSES)[number];
export type ToonFace = (typeof TOON_FACES)[number];
export type ToonPropKind = (typeof TOON_PROPS)[number];

export type ToonCrowd = (typeof TOON_CROWDS)[number];
export type ToonFx = (typeof TOON_FX)[number];
export type ToonShot = (typeof TOON_SHOTS)[number];
export type ToonObject = (typeof TOON_OBJECTS)[number];

export interface ToonActor {
  role: ToonRole;
  /** 가로 위치 0~1 (시작) */
  x: number;
  /** 움직이는 장면이면 도착 위치 0~1 */
  toX?: number;
  /** 깊이 0(가까움)~1(멂). 안 주면 순서대로 조금씩 뒤로 */
  z?: number;
  toZ?: number;
  pose: ToonPose;
  face?: ToonFace;
  scale?: number;
  /** 1960년 이전 이야기: 안전모·형광 조끼 대신 납작모자·조끼 */
  old?: boolean;
  /** 바닥에서 들어 올린 높이(단상 위) */
  h?: number;
}
export interface ToonProp {
  kind: ToonPropKind;
  x: number;
  toX?: number;
  z?: number;
  scale?: number;
  /** kind 가 object 일 때 어떤 물건인지 */
  icon?: ToonObject;
}
export interface ToonSpec {
  place: ToonPlace;
  actors: ToonActor[];
  props?: ToonProp[];
  /** 카메라: 오른쪽/왼쪽으로 흐르기, 다가가기 */
  cam?: (typeof TOON_CAMS)[number];
  /** 화면 크기: 1 = 넓게, 1.35 = 가까이(한 사람 중심) */
  zoom?: number;
  /** 배경 좌우 뒤집기 — 같은 장소가 이어질 때 반대쪽에서 본 느낌 */
  flip?: boolean;
  /** 화면 크기: epic = 사람은 작고 장소가 거대하게, close = 얼굴 가까이 */
  shot?: ToonShot;
  crowd?: ToonCrowd;
  fx?: ToonFx;
  /** 1960년 이전 이야기(군중 옷·비행기) */
  old?: boolean;
  /** 바다 장면의 발밑: 없으면 물가 모래, open = 사방이 물(먼바다), deck = 배 갑판 위 */
  sea?: "open" | "deck";
  /** 영상 첫 컷: 앞 2초 동안 먼저 보여 줄 큰 장면(그 뒤 이 컷으로 넘어간다) */
  lead?: ToonSpec;
}

export const isIndoor = (p: ToonPlace) => (TOON_INDOOR as readonly string[]).includes(p);
export const isSea = (p: ToonPlace) => p === "sea-day" || p === "sea-night";

/** 화면 위에 떠 있는 소품(바닥에 놓이지 않음) */
export const OVERLAY_PROPS: readonly ToonPropKind[] = ["magnifier", "question", "document", "clock", "medal", "gears", "object"];
const OUTDOOR_ONLY: readonly ToonPropKind[] = ["train", "truck", "car", "ship", "boat", "plane", "house", "tree", "rock", "tent", "campfire", "lighthouse", "signal", "footprints", "sandbags", "statue", "fountain"];
/** 인물 옆에 놓여야 보이는 작은 소품 */
const SIDE_PROPS: readonly ToonPropKind[] = ["medkit", "rope", "stretcher", "sandbags", "crate", "moneybags", "safe", "campfire"];
const INDOOR_ONLY: readonly ToonPropKind[] = ["table", "desk", "safe", "bed", "pillar"];
const SEA_ONLY: readonly ToonPropKind[] = ["ship", "boat", "lighthouse"];

/** LLM 이 채우는 모양(느슨하게 받고 sanitizeToon 이 다듬는다) */
export const ToonLlmSchema = z.object({
  shots: z.array(
    z.object({
      i: z.number(),
      place: z.enum(TOON_PLACES),
      cam: z.enum(TOON_CAMS).optional(),
      actors: z.array(
        z.object({
          role: z.enum(TOON_ROLES),
          x: z.number(),
          toX: z.number().optional(),
          pose: z.enum(TOON_POSES),
          face: z.enum(TOON_FACES).optional(),
        }),
      ),
      props: z.array(z.object({ kind: z.enum(TOON_PROPS), x: z.number(), toX: z.number().optional(), object: z.string().optional() })).optional(),
      crowd: z.enum(["none", ...TOON_CROWDS]).optional(),
      fx: z.enum(["none", ...TOON_FX]).optional(),
      shot: z.enum(TOON_SHOTS).optional(),
    }),
  ),
});
export type ToonLlmShot = z.infer<typeof ToonLlmSchema>["shots"][number];

const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : (lo + hi) / 2));

/**
 * LLM 이 준 한 컷을 그릴 수 있는 범위로 다듬는다(결정적, 네트워크 없음).
 * - 인물·소품 최대 3개, 위치는 화면 안팎 범위로 자름
 * - 장소에 안 맞는 소품은 뺌(실내에 기차, 바다 아닌 곳에 배 등)
 * - 서 있는 인물끼리 겹치면 옆으로 벌림
 */
export function sanitizeToon(shot: ToonLlmShot): ToonSpec {
  const place = shot.place;
  const indoor = isIndoor(place);
  // 업고 가는 컷은 업힌 사람까지 한 인물로 그리므로 다른 인물을 빼서 겹쳐 보이지 않게
  const rescuer = shot.actors.find((a) => a.pose === "rescue");
  const actors: ToonActor[] = (rescuer ? [rescuer] : shot.actors.slice(0, 3)).map((a) => {
    const x = clampN(a.x, -0.5, 1.5);
    const toX = a.toX === undefined ? undefined : clampN(a.toX, -0.5, 1.5);
    const moves = toX !== undefined && Math.abs(toX - x) > 0.05;
    // 움직이는 동작인데 갈 곳이 없으면 제자리걸음이 되므로 서 있는 동작으로
    const cyc = a.pose === "walk" || a.pose === "run" || a.pose === "sneak";
    // 짊어지거나 업고 가는 동작은 늘 앞으로 나아가게(제자리걸음 방지)
    if ((a.pose === "rescue" || a.pose === "carry") && !moves) {
      const sx = clampN(x, 0.2, 0.8);
      return { role: a.role, x: sx, toX: sx > 0.5 ? sx - 0.3 : sx + 0.3, pose: a.pose, face: a.face };
    }
    return { role: a.role, x: moves ? x : clampN(x, 0.1, 0.9), toX: moves ? toX : undefined, pose: cyc && !moves ? "stand" : a.pose, face: a.face };
  });
  // 제자리 인물끼리 너무 붙으면 벌린다
  const still = actors.filter((a) => a.toX === undefined).sort((p, q) => p.x - q.x);
  for (let k = 1; k < still.length; k++) if (still[k].x - still[k - 1].x < 0.24) still[k].x = Math.min(0.92, still[k - 1].x + 0.24);
  if (still.length && still[still.length - 1].x > 0.9) {
    const over = still[still.length - 1].x - 0.9;
    for (const a of still) a.x = Math.max(0.08, a.x - over);
  }
  let overlay = 0;
  const props: ToonProp[] = [];
  for (const p of shot.props ?? []) {
    if (props.length >= 3) break;
    if (indoor && OUTDOOR_ONLY.includes(p.kind)) continue;
    if (!indoor && INDOOR_ONLY.includes(p.kind)) continue;
    if (!isSea(place) && SEA_ONLY.includes(p.kind)) continue;
    if (isSea(place) && (p.kind === "train" || p.kind === "truck" || p.kind === "car" || p.kind === "house")) continue;
    if (OVERLAY_PROPS.includes(p.kind) && overlay++ > 0) continue;
    if (props.some((q) => q.kind === p.kind)) continue;
    const x = clampN(p.x, -0.6, 1.6);
    const toX = p.toX === undefined ? undefined : clampN(p.toX, -0.8, 1.8);
    const icon = TOON_OBJECTS.find((o) => o === p.object?.trim().toLowerCase().replace(/[\s_]+/g, "-"));
    if (p.kind === "object" && !icon) continue;
    props.push({ kind: p.kind, icon: p.kind === "object" ? icon : undefined, x, toX: toX !== undefined && Math.abs(toX - x) > 0.05 ? toX : undefined });
  }
  // 바닥에 놓인 작은 소품이 인물 뒤에 숨지 않게 옆으로 비킨다
  const near = (x: number) => Math.min(1, ...actors.flatMap((a) => (a.toX === undefined ? [a.x] : [a.toX])).map((ax) => Math.abs(ax - x)));
  for (const p of props) {
    if (!SIDE_PROPS.includes(p.kind) || p.toX !== undefined || near(p.x) >= 0.3) continue;
    const free = [0.78, 0.22, 0.5].filter((x) => !props.some((q) => q !== p && !OVERLAY_PROPS.includes(q.kind) && Math.abs(q.x - x) < 0.25));
    if (free.length) p.x = free.reduce((best, x) => (near(x) > near(best) + 0.02 ? x : best));
  }
  // 떠 있는 소품은 인물 머리에서 가장 먼 쪽으로(서류가 얼굴을 가리던 문제, 12/27)
  for (const p of props) {
    if (!OVERLAY_PROPS.includes(p.kind)) continue;
    const gap = (x: number) => Math.min(1, ...actors.flatMap((a) => [a.x, a.toX ?? a.x]).map((ax) => Math.abs(ax - x)));
    p.x = [0.76, 0.24, 0.5].reduce((best, x) => (gap(x) > gap(best) + 0.02 ? x : best));
    p.toX = undefined;
  }
  // 기둥 파기: 사람은 왼쪽, 기둥은 오른쪽
  const pillar = props.find((p) => p.kind === "pillar");
  if (pillar && actors.length) {
    actors.length = 1;
    actors[0].x = 0.33;
    actors[0].toX = undefined;
    pillar.x = 0.61;
  }
  const crowd = shot.crowd && shot.crowd !== "none" ? shot.crowd : undefined;
  const fx = shot.fx && shot.fx !== "none" ? shot.fx : undefined;
  // 폭발은 빈 곳에서만(사람이 다치는 그림 금지)
  if (fx === "explosion") return { place, actors: [], props: [], fx };
  const sky = fx === "rain" || fx === "storm" || fx === "searchlight" || fx === "leaves";
  // 연설하는 사람이 맨 앞(무대 위 인물)
  actors.sort((p, q) => Number(q.pose === "speech") - Number(p.pose === "speech"));
  // 동상 앞을 가리지 않게 옆으로
  if (props.some((p) => p.kind === "statue")) actors.forEach((a, i) => { if (a.toX === undefined) a.x = i ? 0.8 : 0.24; });
  return { place, cam: shot.cam, actors, props, crowd: fx === "fire" && crowd !== "panic" ? undefined : crowd, fx: sky && indoor ? undefined : fx };
}

/** 대본 어디에도 눈·겨울 이야기가 없으면 눈산을 쓰지 않는다(오키나와 전투가 눈밭으로 나온 일, 12/27) */
const SNOW_RE = /눈\s?(보라|사태|덮|밭|길|속|더미|이 내|이 쌓|이 오)|설산|설원|폭설|겨울|한파|빙하|빙벽|얼음|영하|동상|얼어|히말라야|에베레스트|알프스|안나푸르나|K2|남극|북극|시베리아|스키|등반/;
export const hasSnow = (text: string) => SNOW_RE.test(text);

const GRAND: readonly ToonPlace[] = ["hall", "hall-night", "court", "palace", "archive", "prison", "factory", "hospital", "office", "cave", "plaza-day", "plaza-night", "camp-night", "border-night", "ruins-day", "airfield-day", "airfield-night", "station", "battlefield", "snow-mountain", "desert-day", "mountain-day", "field-day", "forest-night"];
const AERIAL: readonly ToonPlace[] = ["aerial-day", "aerial-night"];
const WIDE_ONLY: readonly ToonFx[] = ["explosion", "fire", "searchlight"];

/**
 * 연출: 컷마다 화면 크기와 카메라를 정한다(결정적).
 * - 새 장소 첫 컷은 장소 전체를 거대하게(물러나며 드러내기 / 안으로 밀고 들어가기 / 위에서 아래로)
 * - 이어지는 컷은 중간 → 얼굴 가까이 → 넓게 → 안으로 … 를 돌려 이웃 컷의 크기가 늘 다르게
 * - 군중·큰 사건 컷은 언제나 넓게
 */
export function directShots(specs: Array<ToonSpec | undefined>): void {
  tidyScenes(specs);
  let run = 0;
  let opens = 0;
  let n = 0;
  const seen = new Set<ToonPlace>();
  let prev: ToonSpec | undefined;
  for (const s of specs) {
    if (!s) continue;
    n++;
    // 거대한 컷은 '처음 보는 장소'에서만, 바로 앞이 거대한 컷이면 쉬어 간다(다 크면 아무것도 안 커 보인다)
    const fresh = !seen.has(s.place) && prev?.shot !== "epic";
    seen.add(s.place);
    run = prev && prev.place === s.place ? run + 1 : 0;
    const a = s.actors[0];
    const grand = GRAND.includes(s.place);
    const overlay = (s.props ?? []).some((p) => OVERLAY_PROPS.includes(p.kind));
    const travels = s.actors.some((q) => q.toX !== undefined) || (s.props ?? []).some((p) => p.toX !== undefined);
    const big = !!s.crowd || (!!s.fx && WIDE_ONLY.includes(s.fx)) || (s.props ?? []).some((p) => p.kind === "statue" || p.kind === "fountain");
    const soft: ToonCamName = run % 2 ? "left" : "right";
    if (AERIAL.includes(s.place)) {
      // 하늘에서 본 도시에는 사람을 세우지 않는다
      s.actors = [];
      s.shot = "epic";
      s.cam = soft;
    } else if (s.crowd === "audience" && a?.pose === "speech") {
      s.shot = "epic";
      s.cam = "dolly";
    } else if (!s.actors.length) {
      const calm = !s.fx && prev && !prev.actors.length;
      s.shot = calm && prev?.shot === "epic" ? "wide" : "epic";
      s.cam = s.fx === "explosion" ? "push" : calm ? (prev?.cam === "push" ? soft : "push") : "dolly";
    } else if (fresh && grand && a.pose !== "work") {
      const k = opens++ % 3;
      const plaza = s.place === "plaza-day" || s.place === "plaza-night";
      // 영상 첫 컷은 늘 도시 위에서 주인공에게 밀고 들어간다
      s.cam = n === 1 || s.actors.length > 1 ? "dolly" : plaza && k !== 1 ? "tilt" : k === 1 ? "dolly" : "reveal";
      s.shot = s.cam === "tilt" ? "wide" : "epic";
    } else if (big) {
      s.shot = "wide";
      s.cam = prev?.cam === "dolly" ? "reveal" : "dolly";
    } else if (a.pose === "work") {
      s.shot = "medium";
      s.cam = "push";
    } else {
      const solo = s.actors.length === 1 && !travels && !(s.props ?? []).some((p) => p.kind === "pillar");
      const order: ToonShot[] = a.pose === "sneak" ? ["wide", "medium"] : solo && !overlay ? ["medium", "close", "wide"] : ["medium", "wide"];
      let shot = order[n % order.length];
      if (solo && !overlay && (a.pose === "shock" || a.pose === "mourn" || a.face === "sad" || a.face === "scared")) shot = "close";
      if (shot === prev?.shot) shot = order[(order.indexOf(shot) + 1) % order.length];
      s.shot = shot;
      s.cam = shot === "wide" ? (grand ? (run % 2 ? "reveal" : "dolly") : "push") : shot === "close" ? "push" : soft;
    }
    // 사람 뒤의 배가 화면 밖으로 밀려나지 않게
    if (isSea(s.place) && s.shot === "close" && (s.props ?? []).some((p) => p.kind === "ship" || p.kind === "boat")) s.shot = prev?.shot === "medium" ? "wide" : "medium";
    // 떠 있는 물건은 얼굴 가까이 잡으면 얼굴을 덮는다
    if (overlay && s.shot === "close") s.shot = "medium";
    prev = s;
  }
  // 먼바다의 배: 가까이 → 아주 멀리 작게 → 중간을 돌려 같은 그림이 이어지지 않게, 한 번씩 반대쪽에서
  let sail = 0;
  for (const s of specs) {
    if (s?.sea !== "open") continue;
    const ship = (s.props ?? []).find((p) => p.kind === "ship" || p.kind === "boat");
    if (!ship) {
      // 비행기·빈 바다: 비행기가 화면 위로 잘리지 않게 넓게
      s.shot = "wide";
      s.cam = (["push", "right", "left"] as const)[sail++ % 3];
      continue;
    }
    const k = sail++ % 4;
    ship.z = [1.15, 4.2, 0.3, 2][k];
    if (ship.toX === undefined) ship.x = [0.5, 0.62, 0.42, 0.4][k];
    s.flip = k % 2 === 1;
    s.shot = "epic";
    s.cam = k === 2 ? "left" : k === 1 ? "push" : k === 0 ? "dolly" : "reveal";
  }
}
type ToonCamName = (typeof TOON_CAMS)[number];

/**
 * 문장에 없는 사실을 그림이 지어내지 않게 막는다(결정적).
 * all = 대본 전체. 재판 이야기가 없는데 법정이 나오거나, 군대 이야기가 아닌데 군인이 행진하는 일 등.
 */
const FX_WORDS: Partial<Record<ToonFx, RegExp>> = {
  explosion: /폭발|폭탄이 터|터졌|터지|터뜨|폭파|폭격|포격|포탄|굉음/,
  fire: /불길|화재|불타|불에|불이 (?:나|붙|번)|방화|타올|타버|화염|연기/,
  storm: /폭풍|번개|천둥|벼락|비바람|악천후|태풍|허리케인|기상|날씨|거센 파도/,
  rain: /비가|빗|장마|폭우|비바람|소나기|기상|날씨/,
  fog: /안개|흐린|뿌연|은밀|몰래|기상|날씨/,
};
/** 떠 있는 그림은 문장에 그 물건 이야기가 있을 때만 */
const PROP_WORDS: Partial<Record<ToonPropKind, RegExp>> = {
  gears: /장치|기계|시계|시한|톱니|엔진|부품|발명|설계/,
  clock: /시각|시간|\d+\s?시|\d+\s?분|자정|새벽|예정|순간|동안|늦|일찍/,
  document: /문서|서류|편지|기록|보고|진술|요구|조건|신문|기사|계획|작전|조사|일기|쪽지|메모|논문|증거|명단|지도|서명|협정|계약/,
  medal: /훈장|메달|영웅|공로|명예|용기|기리|기억|수여|표창|상을/,
  magnifier: /조사|수사|단서|증거|추적|찾|밝혀|분석|감식|발견|살펴/,
  pillar: /기둥|벽/,
  question: /[?？]|까요|을까|일까/,
  moneybags: /돈|현금|지폐|금괴|금화|보석|몸값|거액|우편|파운드|달러|상금|훔/,
};
type Guarded = { place: ToonPlace; crowd?: string; fx?: string; actors: Array<{ role: ToonRole; pose: ToonPose; face?: ToonFace; toX?: number }>; props?: Array<{ kind: ToonPropKind }> };
/** 아시아 이야기 — 유럽 성당 광장·첨탑 도시를 그리면 안 된다(1/1 시험: 1949년 도쿄에 유럽 광장이 나옴) */
const ASIA_RE = /일본|도쿄|오사카|교토|중국|베이징|상하이|홍콩|대만|타이베이|한국|조선|고려|신라|백제|서울|부산|대구|평양|한양|경성|인도(?!양|네|하|적|주)|태국|베트남|필리핀|말레이시아|싱가포르|몽골|티베트/;
const WEST_RE = /미국|미 ?(?:공군|해군|육군)|미군|영국|프랑스|독일|이탈리아|스페인|러시아|소련|폴란드|네덜란드|벨기에|스위스|오스트리아|스웨덴|노르웨이|유럽|런던|파리|뉴욕|캐나다|멕시코|브라질/;
/** 아시아만 나오는 이야기인가(서양 나라가 같이 나오면 어느 쪽 장면인지 알 수 없어 바꾸지 않는다) */
export const isAsiaStory = (all: string) => ASIA_RE.test(all) && !WEST_RE.test(all);
/** firstYear: 이야기에서 가장 이른 해. 옛날이면 현대 빌딩도 못 쓴다 */
export function asiaPlace(s: Pick<ToonSpec, "place" | "props">, firstYear = 2000): void {
  const day = firstYear < 1960 ? "field-day" : "city-day";
  const night = firstYear < 1900 ? "forest-night" : "street-night";
  const swap: Partial<Record<ToonPlace, ToonPlace>> = { "plaza-day": day, "plaza-night": night, "aerial-day": day, "aerial-night": night, "city-day": day, "street-night": night };
  s.place = swap[s.place] ?? s.place;
  s.props = s.props?.filter((p) => p.kind !== "statue");
}

/** 사람이 없어도 그 자체로 장면이 되는 큰 것(빈 배·기차·집). 이것만 있는 컷을 '빈 그림'으로 버리면 안 된다 */
const BIG_PROPS: readonly ToonPropKind[] = ["ship", "boat", "train", "plane", "house", "lighthouse"];
export const hasPicture = (s: { place: ToonPlace; fx?: string; sea?: ToonSpec["sea"]; actors: unknown[]; props?: Array<{ kind: ToonPropKind }> }) =>
  s.actors.length > 0 || s.sea === "open" || !!(s.fx && s.fx !== "none") || s.place.startsWith("aerial") || (s.props ?? []).some((p) => BIG_PROPS.includes(p.kind));

const SHIP_WORDS = /어선|선박|유령선|여객선|화물선|범선|군함|표류선|요트|선원|선장|갑판|돛대|출항|항해/g;
/** 배 이야기인가(배 낱말이 3번 이상) */
export const isShipStory = (all: string) => (all.match(SHIP_WORDS) ?? []).length >= 3;
/**
 * 배 이야기의 바다 장면에는 배가 보여야 한다(1/2 예행연습: 유령선 편 25컷에 배가 한 번도 안 나오고 빈 바닷가에 사람만 서 있었음).
 * 아무도 없었다·사라졌다는 문장과 배 자체를 말하는 문장은 사람 없이 배만 보여 준다.
 */
export function shipScene(s: ToonSpec, text: string, all: string): void {
  if (!isShipStory(all)) return;
  if (!isSea(s.place) && /항구|부두|예인|갑판|배 안|선내|배에 (?:올|탔|오)|배를 (?:올|타)/.test(text)) { s.place = "sea-day"; s.crowd = undefined; }
  if (!isSea(s.place) || s.fx === "explosion") return;
  const props = (s.props ?? []).filter((p) => p.kind !== "crate");
  let ship = props.find((p) => p.kind === "ship" || p.kind === "boat");
  if (!ship) { ship = { kind: "ship", x: 0.55 }; props.unshift(ship); }
  const deck = /배 안|선내|갑판|창고|소지품|식량|연료|올라탔|올라타|승선|키마저|조타|싸움|선실|배를 뒤|배를 수색/.test(text);
  const empty = /아무도|한 명도 (?:없|안|보이)|사람이 없|사람은 없|텅 비|증발|감쪽같이|사라졌|사라진|흔적도 없/.test(text);
  const aboutShip = /(?:이|그) 배|배의 이름|배가|배는|어선|유령선|표류|엔진|모터|출발한|출항|항해/.test(text) && !/경찰|해경|수사|선장|기관장|조사/.test(text);
  const searchSea = /해리|바다를 뒤|해역|수색(?!.*배 안)/.test(text) && !deck;
  if (empty || aboutShip || searchSea) s.actors = [];
  // 사람이 배 위에서 하는 일은 갑판에서, 배만 보이는 컷은 먼바다에서
  if (s.actors.length && deck) { s.sea = "deck"; s.props = props.filter((p) => p !== ship).slice(0, 2); return; }
  if (!s.actors.length) s.sea = "open";
  if (!s.actors.length) { ship.x = /모터|움직|출항|항해|출발|떠났|표류|예인/.test(text) ? 0.3 : 0.5; ship.toX = ship.x < 0.5 ? 0.66 : undefined; }
  else if (s.actors.length === 1 && s.actors[0].toX === undefined) { s.actors[0].x = 0.26; ship.x = 0.66; ship.toX = undefined; }
  s.props = (s.actors.length ? props : props.filter((p) => !OVERLAY_PROPS.includes(p.kind))).slice(0, 3);
}

/**
 * 바다 위에서 사라진 비행기 이야기(1/2 예행연습: 태평양 상공 이야기에 도시 밤거리가 6컷). 하늘을 나는 문장은 먼바다 위 비행기,
 * 사라졌다는 문장은 비행기도 없는 텅 빈 바다로 보여 준다. 공항·사무실 장면은 그대로 둔다.
 */
export function planeScene(s: ToonSpec, text: string, all: string): void {
  const planes = all.match(/비행기|수송기|여객기|항공기|전투기|폭격기|조종사|상공|기체/g) ?? [];
  if (planes.length < 3 || !/태평양|대서양|인도양|카리브해|지중해|바다|해상|해안|해역/.test(all) || isShipStory(all)) return;
  const town: readonly ToonPlace[] = ["street-night", "city-day", "plaza-day", "plaza-night", "aerial-day", "aerial-night", "field-day", "forest-night"];
  const gone = /사라졌|사라진|증발|감쪽같이|그게 끝|끝이었|신호(?:조차|도) |교신이 끊|아무것도 (?:안|찾지|없)|찾지 못/.test(text);
  const flying = /상공|비행|날던|날고|향하던|고도|피트|교신|번개|난류|구름|결빙|날씨|해안에서|대가|바다를/.test(text);
  if (!town.includes(s.place) && !(isSea(s.place) && (gone || flying))) return;
  if (s.crowd || (!gone && !flying && !town.slice(0, 6).includes(s.place))) return;
  // 밤에 난 사건이면 수색 전까지는 밤하늘
  const nightCase = /밤 \d|한밤|자정|새벽/.test(all) && !/수색|뒤졌|찾|대가/.test(text);
  s.place = nightCase || /night/.test(s.place) || s.fx === "storm" || s.fx === "rain" ? "sea-night" : "sea-day";
  s.sea = "open";
  s.actors = [];
  s.props = gone ? [] : [{ kind: "plane", x: 0.1, toX: 0.72 }];
}

export function guardByText(s: Guarded, text: string, all: string): void {
  const need = s.fx ? FX_WORDS[s.fx as ToonFx] : undefined;
  if (need && !need.test(text)) s.fx = undefined;
  s.props = (s.props ?? []).filter((p) => PROP_WORDS[p.kind]?.test(text) ?? true);
  if (/체포|붙잡|검거|연행|추궁/.test(text)) for (const a of s.actors) if ((a.role === "police" || a.role === "detective") && a.pose === "stand") a.pose = "point";
  // 파고 뚫고 깎는 문장인데 가만히 서 있으면 일하는 동작으로
  if (/파내|파냈|파기|구멍|뚫|깎|땅굴|파고/.test(text)) for (const a of s.actors.slice(0, 1)) if (a.toX === undefined && (a.pose === "stand" || a.pose === "think")) a.pose = "work";
  if (s.place === "court" && !/재판|법정|판결|선고|판사|기소|배심|공판|무죄|유죄/.test(all)) {
    s.place = "office";
    if (s.crowd === "audience") s.crowd = undefined;
    for (const a of s.actors) {
      if (a.role === "judge") a.role = "detective";
      if (a.pose === "speech") a.pose = "talk";
    }
  }
  // 수용소 그림(철조망·감시탑)은 갇힌 이야기에만. 군대 이야기면 전장으로(카드뉴스 시험: 미군 의무병이 수용소에 서 있었음)
  if (s.place === "camp-night" && !/수용소|포로|갇|감금|감옥|수감|탈출/.test(all)) s.place = /전쟁|전투|전장|병사|의무병|입대|참전/.test(all) ? "battlefield" : "plaza-night";
  // 약가방 앞에서는 망치질이 아니라 몸을 숙여 돌보는 동작
  if (s.props.some((p) => p.kind === "medkit" || p.kind === "stretcher")) for (const a of s.actors) if (a.pose === "work") a.pose = "crouch";
  // 고대 유적(기둥·피라미드)은 유적 이야기에만 — '폐가'에 이집트 유적이 나왔다
  if (s.place === "ruins-day" && !/유적|신전|피라미드|고대|사원|발굴|고고학|문명|왕릉|무덤|기원전/.test(all)) s.place = /폐가|집|마루|방/.test(text) ? "room" : "field-day";
  if (s.crowd === "march" && !/군|병사|부대|전쟁|전투|행진|진격|특공|침공|점령/.test(text)) s.crowd = "onlookers";
  if (/폭탄|폭발|폭약|희생|사망|숨지|숨졌|죽|납치|체포|감금|처형|살해|실종|비극|위험|전쟁|찝찝|묻혔|미제|의문/.test(text)) for (const a of s.actors) if (a.face === "happy") a.face = "neutral";
}

/** 연출 전에 장면 내용을 다듬는다(1/1 전체 영상을 보고 고친 것들) */
function tidyScenes(specs: Array<ToonSpec | undefined>): void {
  let lastOverlay = -9;
  let blown = false;
  let pillarAt: ToonPlace | undefined;
  let first = true;
  // 첫 5초: 첫 컷이 밋밋하면 이야기에서 가장 큰 장면(폭발·불·폭풍·행진·대피)을 먼저 보여 준다
  const head = specs[0];
  const loud = (s: ToonSpec) => (s.fx === "explosion" ? 4 : s.fx === "fire" ? 3 : s.crowd === "panic" || s.crowd === "march" ? 2 : s.fx === "storm" ? 1 : 0);
  if (head && !loud(head)) {
    const best = specs.slice(2).reduce<ToonSpec | undefined>((b, s) => (s && loud(s) > (b ? loud(b) : 0) ? s : b), undefined);
    if (best) {
      const copy = JSON.parse(JSON.stringify(best)) as ToonSpec;
      // 뒤에서 다시 나올 때 똑같아 보이지 않게 밤의 빈 홀로
      if (copy.place === "hall") copy.place = "hall-night";
      if (copy.place.startsWith("airfield") && copy.fx === "storm") copy.place = "airfield-night";
      copy.props = (copy.props ?? []).filter((p) => !OVERLAY_PROPS.includes(p.kind));
      head.lead = { ...copy, lead: undefined, flip: true, shot: "epic", cam: copy.fx === "explosion" ? "push" : "dolly" };
    }
  }
  specs.forEach((s, i) => {
    if (!s) return;
    // 비·폭풍인데 하늘이 맑지 않게
    if (s.fx === "storm" || s.fx === "rain") {
      const dark: Partial<Record<ToonPlace, ToonPlace>> = { "airfield-day": "airfield-night", "aerial-day": "aerial-night", "plaza-day": "plaza-night", "sea-day": "sea-night", "city-day": "street-night" };
      s.place = dark[s.place] ?? s.place;
    }
    // 하늘에서 본 도시에는 땅 위의 것이 떠 보인다. 동상이 있으면 광장으로
    if (AERIAL.includes(s.place)) {
      if ((s.props ?? []).some((p) => p.kind === "statue")) s.place = "plaza-day";
      else {
        s.crowd = undefined;
        s.props = (s.props ?? []).filter((p) => p.kind === "plane" || OVERLAY_PROPS.includes(p.kind));
      }
    }
    // 연단이 사람을 가리지 않게 옆으로
    const pod = (s.props ?? []).find((p) => p.kind === "podium");
    if (pod && s.actors[0] && Math.abs(pod.x - (s.actors[0].toX ?? s.actors[0].x)) < 0.28) {
      if (s.actors.length === 1 && s.actors[0].toX === undefined) s.actors[0].x = 0.34;
      pod.x = 0.7;
    }
    const post = (s.props ?? []).some((p) => p.kind === "pillar");
    // 기둥 장면에는 기둥이 주인공 — 톱니(시한장치)만 같이 띄운다
    if (post) s.props = s.props!.filter((p) => !OVERLAY_PROPS.includes(p.kind) || p.kind === "gears");
    if (s.place.startsWith("airfield")) s.props = (s.props ?? []).filter((p) => p.kind !== "plane");
    const isOver = (p: ToonProp) => OVERLAY_PROPS.includes(p.kind);
    const plaza = s.place === "plaza-day" || s.place === "plaza-night";
    // 첫 컷: 떠 있는 그림 없이, 주인공이 걸어 들어온다
    if (first) {
      first = false;
      s.props = (s.props ?? []).filter((p) => !isOver(p));
      const a = s.actors[0];
      if (a && s.actors.length === 1 && (a.pose === "stand" || a.pose === "think")) {
        a.pose = "walk";
        a.x = 0.34;
        a.toX = 0.56;
      }
    }
    // 떠 있는 그림은 두 컷에 한 번까지. 광장엔 시계탑이 있으니 시계를 또 띄우지 않고, 슬퍼하는 장면엔 돋보기를 빼고
    const grief = s.actors.some((a) => a.pose === "mourn");
    s.props = (s.props ?? []).filter((p) => {
      if (!isOver(p)) return true;
      if (p.kind === "question") return true;
      if (grief || (p.kind === "clock" && plaza) || i - lastOverlay < 2) return false;
      lastOverlay = i;
      return true;
    });
    // 폭발이 지나간 홀은 그 뒤로 불이 꺼진 어두운 홀
    if (s.place === "hall" && blown) s.place = "hall-night";
    if (s.fx === "explosion") blown = true;
    // 감시탑이 있는 곳은 탐조등이 이미 돈다
    if (s.fx === "searchlight" && (s.place === "camp-night" || s.place === "border-night")) s.fx = undefined;
    // 같은 자리에서 이어 하는 일이면 앞에서 파던 기둥을 그대로(기둥이 갑자기 상자로 바뀌지 않게)
    if (s.props.some((p) => p.kind === "pillar")) pillarAt = s.place;
    else if (pillarAt === s.place && s.actors.length === 1 && s.actors[0].pose === "work") {
      s.actors[0].x = 0.33;
      s.actors[0].toX = undefined;
      s.props = [...s.props.filter((p) => p.kind === "gears"), { kind: "pillar", x: 0.61 }];
    }
    // 허공에 망치질하지 않게 작업할 상자를 앞에 둔다
    const w = s.actors.find((a) => a.pose === "work");
    if (w && !s.props.some((p) => p.kind === "pillar")) {
      if (s.actors.length === 1) w.x = 0.38;
      s.props = s.props.filter((p) => p.kind !== "crate" && p.kind !== "desk" && p.kind !== "table");
      s.props.push({ kind: "crate", x: w.x > 0.5 ? w.x - 0.25 : w.x + 0.25, z: 0.16, scale: 0.84 });
    }
  });
}
