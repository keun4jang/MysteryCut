/**
 * 만화 장면 설계도(ToonSpec) — 대본 단계(Gemini)가 문장마다 채우고, src/remotion/Toon.tsx 가 그대로 그린다.
 * 그림 파일·그림 AI 없이 코드로 그리므로 고를 수 있는 것은 아래 목록이 전부다.
 */
import { z } from "zod";

export const TOON_OUTDOOR = ["rail-night", "street-night", "city-day", "farm-dusk", "field-day", "forest-night", "snow-mountain", "sea-day", "sea-night", "desert-day"] as const;
export const TOON_INDOOR = ["room", "court", "office", "hospital", "prison"] as const;
export const TOON_PLACES = [...TOON_OUTDOOR, ...TOON_INDOOR] as const;
export const TOON_ROLES = ["man", "woman", "thief", "police", "judge", "detective", "worker", "shadow", "doctor", "soldier", "sailor", "elder", "child", "farmer", "pilot"] as const;
export const TOON_POSES = ["stand", "walk", "run", "point", "shock", "carry", "cheer", "sneak", "think", "talk", "read", "wave"] as const;
export const TOON_FACES = ["neutral", "scared", "angry", "happy", "sly", "sad"] as const;
export const TOON_PROPS = [
  "train", "truck", "car", "ship", "boat", "plane", "moneybags", "signal", "house", "table", "desk", "tree", "rock", "tent",
  "crate", "safe", "bed", "campfire", "lighthouse", "footprints", "magnifier", "question", "document", "clock",
] as const;
export const TOON_CAMS = ["right", "left", "push"] as const;

export type ToonPlace = (typeof TOON_PLACES)[number];
export type ToonRole = (typeof TOON_ROLES)[number];
export type ToonPose = (typeof TOON_POSES)[number];
export type ToonFace = (typeof TOON_FACES)[number];
export type ToonPropKind = (typeof TOON_PROPS)[number];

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
}
export interface ToonProp {
  kind: ToonPropKind;
  x: number;
  toX?: number;
  z?: number;
  scale?: number;
}
export interface ToonSpec {
  place: ToonPlace;
  actors: ToonActor[];
  props?: ToonProp[];
  /** 카메라: 오른쪽/왼쪽으로 흐르기, 다가가기 */
  cam?: (typeof TOON_CAMS)[number];
}

export const isIndoor = (p: ToonPlace) => (TOON_INDOOR as readonly string[]).includes(p);
export const isSea = (p: ToonPlace) => p === "sea-day" || p === "sea-night";

/** 화면 위에 떠 있는 소품(바닥에 놓이지 않음) */
export const OVERLAY_PROPS: readonly ToonPropKind[] = ["magnifier", "question", "document", "clock"];
const OUTDOOR_ONLY: readonly ToonPropKind[] = ["train", "truck", "car", "ship", "boat", "plane", "house", "tree", "rock", "tent", "campfire", "lighthouse", "signal", "footprints"];
const INDOOR_ONLY: readonly ToonPropKind[] = ["table", "desk", "safe", "bed"];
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
      props: z.array(z.object({ kind: z.enum(TOON_PROPS), x: z.number(), toX: z.number().optional() })).optional(),
    }),
  ),
  /** 기록 사진마다 그 사진이 실제로 보여 주는 문장 번호(없으면 -1) */
  photos: z.array(z.object({ p: z.number(), i: z.number() })).optional(),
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
  const actors: ToonActor[] = shot.actors.slice(0, 3).map((a) => {
    const x = clampN(a.x, -0.5, 1.5);
    const toX = a.toX === undefined ? undefined : clampN(a.toX, -0.5, 1.5);
    const moves = toX !== undefined && Math.abs(toX - x) > 0.05;
    // 움직이는 동작인데 갈 곳이 없으면 제자리걸음이 되므로 서 있는 동작으로
    const cyc = a.pose === "walk" || a.pose === "run" || a.pose === "sneak";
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
    props.push({ kind: p.kind, x, toX: toX !== undefined && Math.abs(toX - x) > 0.05 ? toX : undefined });
  }
  return { place, cam: shot.cam, actors, props };
}
