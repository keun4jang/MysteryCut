/**
 * 만화 장면(12/26 사장님 지시: 사진 자료화면 대신 '움직이는 만화').
 * 그림 파일·그림 AI 없이 전부 코드(SVG)로 그린다 — 비용 0, 렌더 결정적(프레임 번호만으로 계산).
 * 대본 단계가 세그먼트마다 ToonSpec(장소·등장인물·소품)을 채우면 이 컴포넌트가 그대로 그린다.
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing } from "remotion";

export type ToonPlace = "rail-night" | "farm-dusk" | "room" | "court" | "street-night" | "field-day";
export type ToonRole = "man" | "woman" | "thief" | "police" | "judge" | "detective" | "worker";
export type ToonPose = "stand" | "walk" | "run" | "point" | "shock" | "carry" | "cheer" | "sneak";
export type ToonFace = "neutral" | "scared" | "angry" | "happy" | "sly";
export interface ToonActor {
  role: ToonRole;
  /** 가로 위치 0~1 (시작) */
  x: number;
  /** 움직이는 장면이면 도착 위치 0~1 */
  toX?: number;
  pose: ToonPose;
  face?: ToonFace;
  /** 크기 배율(멀리 있는 인물은 작게) */
  scale?: number;
}
export type ToonPropKind = "train" | "truck" | "moneybags" | "signal" | "house" | "table" | "desk" | "magnifier";
export interface ToonProp {
  kind: ToonPropKind;
  x: number;
  toX?: number;
  scale?: number;
}
export interface ToonSpec {
  place: ToonPlace;
  actors: ToonActor[];
  props?: ToonProp[];
}

const INK = "#15151c";
const W = 1080;
const GROUND = 1120; // 인물 발이 닿는 높이(자막은 그 아래)

const ease = Easing.bezier(0.3, 0, 0.2, 1);

/** 종이 오림 느낌: 굵은 테두리 + 어긋난 그림자 */
const paper = { stroke: INK, strokeWidth: 7, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const Sky: React.FC<{ place: ToonPlace; f: number }> = ({ place, f }) => {
  const night = place === "rail-night" || place === "street-night";
  const dusk = place === "farm-dusk";
  const indoor = place === "room" || place === "court";
  if (indoor) {
    const wall = place === "court" ? ["#7a4a2c", "#5a3520"] : ["#3d4a63", "#2a3347"];
    return (
      <g>
        <rect width={W} height={GROUND} fill={wall[0]} />
        {/* 벽 판자 무늬 */}
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x={i * 135 - 10} y={0} width={6} height={GROUND} fill={wall[1]} opacity={0.6} />
        ))}
        {/* 창문 + 흔들리는 빛 */}
        <g transform="translate(700,330)">
          <rect width={250} height={330} rx={10} fill={place === "court" ? "#ffe9a8" : "#1b2540"} {...paper} />
          <line x1={125} y1={0} x2={125} y2={330} {...paper} />
          <line x1={0} y1={165} x2={250} y2={165} {...paper} />
        </g>
        {/* 천장 등 */}
        <g transform={`translate(330,0) rotate(${Math.sin(f / 22) * 3})`}>
          <line x1={0} y1={0} x2={0} y2={300} {...paper} />
          <path d="M-70,360 L-40,300 L40,300 L70,360 Z" fill="#ffd400" {...paper} />
          <path d="M-70,360 L70,360 L210,820 L-210,820 Z" fill="#ffe68a" opacity={0.13 + 0.03 * Math.sin(f / 9)} />
        </g>
        <rect y={GROUND} width={W} height={1920 - GROUND} fill={place === "court" ? "#3b2416" : "#1d2333"} />
        <line x1={0} y1={GROUND} x2={W} y2={GROUND} {...paper} />
      </g>
    );
  }
  const top = night ? "#0d1436" : dusk ? "#3b2a5c" : "#69b7ea";
  const bottom = night ? "#27356e" : dusk ? "#f08a4b" : "#d6f0ff";
  const ground = night ? "#18223f" : dusk ? "#4a3a2a" : "#7fc46a";
  return (
    <g>
      <defs>
        <linearGradient id={`sky-${place}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width={W} height={GROUND} fill={`url(#sky-${place})`} />
      {night
        ? Array.from({ length: 26 }, (_, i) => {
            const x = (i * 197) % W;
            const y = 240 + ((i * 131) % 420);
            return <circle key={i} cx={x} cy={y} r={3 + (i % 3)} fill="#fff" opacity={0.5 + 0.5 * Math.sin(f / 9 + i)} />;
          })
        : null}
      {/* 달/해 */}
      <circle cx={night ? 820 : 240} cy={night ? 420 : dusk ? 900 : 430} r={night ? 72 : 110} fill={night ? "#fff3c4" : dusk ? "#ffd27a" : "#fff4a8"} {...paper} />
      {/* 먼 언덕(천천히 흐름 = 시차) */}
      <path
        d={`M${-200 - (f * 0.25) % 400},${GROUND} q200,-190 400,0 q200,-150 400,0 q200,-210 400,0 q200,-160 400,0 q200,-190 400,0 V${GROUND} Z`}
        fill={night ? "#111a3a" : dusk ? "#5b3f63" : "#58a85a"}
        {...paper}
      />
      <rect y={GROUND} width={W} height={1920 - GROUND} fill={ground} />
      <line x1={0} y1={GROUND} x2={W} y2={GROUND} {...paper} />
      {place === "rail-night" ? (
        <g>
          <rect y={GROUND + 26} width={W} height={12} fill="#8c8fa3" stroke={INK} strokeWidth={4} />
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={i * 100 - 20} y={GROUND + 38} width={46} height={18} fill="#5a4636" stroke={INK} strokeWidth={4} />
          ))}
        </g>
      ) : null}
    </g>
  );
};

const Prop: React.FC<{ p: ToonProp; f: number; total: number }> = ({ p, f, total }) => {
  const t = interpolate(f, [0, total * 0.8], [0, 1], { extrapolateRight: "clamp", easing: ease });
  const x = (p.x + ((p.toX ?? p.x) - p.x) * t) * W;
  const moving = p.toX !== undefined && t < 1;
  const s = p.scale ?? 1;
  const g = (children: React.ReactNode, dy = 0) => (
    <g transform={`translate(${x},${GROUND + dy}) scale(${s})`}>{children}</g>
  );
  switch (p.kind) {
    case "train":
      return g(
        <g transform={`translate(0,${moving ? Math.sin(f / 2) * 2 : 0})`}>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${i * 470},0)`}>
              <rect x={-220} y={-330} width={440} height={290} rx={22} fill={i === 0 ? "#b8322a" : "#7a2d2a"} {...paper} />
              {[-140, -20, 100].map((wx) => (
                <rect key={wx} x={wx} y={-280} width={80} height={90} rx={8} fill="#ffd98a" {...paper} />
              ))}
              <rect x={-220} y={-130} width={440} height={22} fill="#f2c230" stroke={INK} strokeWidth={5} />
              {[-130, 130].map((cx) => (
                <g key={cx} transform={`translate(${cx},-20) rotate(${moving ? f * 14 : 0})`}>
                  <circle r={38} fill="#2b2b36" {...paper} />
                  <line x1={-30} y1={0} x2={30} y2={0} stroke="#8c8fa3" strokeWidth={6} />
                </g>
              ))}
            </g>
          ))}
        </g>,
      );
    case "truck":
      return g(
        <g transform={`translate(0,${moving ? Math.sin(f / 1.5) * 3 : Math.sin(f / 3) * 1.2})`}>
          <rect x={-250} y={-290} width={330} height={230} rx={14} fill="#4f6b4a" {...paper} />
          <path d="M80,-220 h110 l60,80 v80 h-170 Z" fill="#6f8f68" {...paper} />
          <rect x={110} y={-195} width={70} height={55} rx={6} fill="#bfe4ff" {...paper} />
          <circle cx={235} cy={-110} r={12} fill="#ffe68a" stroke={INK} strokeWidth={5} />
          <path d="M250,-110 l260,-60 v130 Z" fill="#ffe68a" opacity={0.25} />
          {[-160, 150].map((cx) => (
            <g key={cx} transform={`translate(${cx},-40) rotate(${moving ? f * 16 : 0})`}>
              <circle r={44} fill="#2b2b36" {...paper} />
              <line x1={-34} y1={0} x2={34} y2={0} stroke="#8c8fa3" strokeWidth={6} />
            </g>
          ))}
        </g>,
      );
    case "moneybags":
      return g(
        <g>
          {[
            [-90, 0, 1],
            [0, 0, 1.1],
            [90, 0, 1],
            [-45, -95, 1],
            [45, -95, 1],
            [0, -185, 0.95],
          ].map(([bx, by, bs], i) => {
            const drop = interpolate(f - i * 5, [0, 8], [-500, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
            return (
              <g key={i} transform={`translate(${bx},${by + drop}) scale(${bs})`}>
                <path d="M-50,0 q-22,-70 22,-96 h56 q44,26 22,96 Z" fill="#c9a36a" {...paper} />
                <path d="M-18,-96 l-12,-26 h60 l-12,26 Z" fill="#a8844f" {...paper} />
                <text x={0} y={-28} textAnchor="middle" fontSize={50} fontWeight={900} fill={INK}>£</text>
              </g>
            );
          })}
        </g>,
      );
    case "signal":
      return g(
        <g>
          <rect x={-10} y={-430} width={20} height={430} fill="#5d6072" {...paper} />
          <rect x={-46} y={-560} width={92} height={150} rx={18} fill="#2b2b36" {...paper} />
          <circle cx={0} cy={-520} r={26} fill="#ff3b30" opacity={0.55 + 0.45 * Math.sin(f / 5)} stroke={INK} strokeWidth={5} />
          <circle cx={0} cy={-520} r={70} fill="#ff3b30" opacity={0.14 + 0.1 * Math.sin(f / 5)} />
          <circle cx={0} cy={-455} r={22} fill="#39424e" stroke={INK} strokeWidth={5} />
        </g>,
      );
    case "house":
      return g(
        <g>
          <rect x={-200} y={-250} width={400} height={250} fill="#8a6a4a" {...paper} />
          <path d="M-240,-250 L0,-420 L240,-250 Z" fill="#5a3a2a" {...paper} />
          <rect x={-40} y={-130} width={80} height={130} fill="#3b2416" {...paper} />
          <rect x={80} y={-190} width={80} height={80} fill="#ffd98a" opacity={0.75 + 0.25 * Math.sin(f / 7)} {...paper} />
          <rect x={-160} y={-190} width={80} height={80} fill="#2a2030" {...paper} />
          <rect x={120} y={-400} width={40} height={80} fill="#5a3a2a" {...paper} />
        </g>,
      );
    case "table":
    case "desk":
      return g(
        <g>
          <rect x={-190} y={-150} width={380} height={26} rx={6} fill="#9b6b3f" {...paper} />
          <rect x={-170} y={-124} width={22} height={124} fill="#7a5230" {...paper} />
          <rect x={148} y={-124} width={22} height={124} fill="#7a5230" {...paper} />
        </g>,
      );
    case "magnifier":
      return g(
        <g transform={`translate(${Math.sin(f / 14) * 60},${-520 + Math.cos(f / 11) * 30}) rotate(-20)`}>
          <circle r={110} fill="rgba(190,230,255,0.35)" stroke={INK} strokeWidth={16} />
          <rect x={-14} y={110} width={28} height={170} rx={12} fill="#9b6b3f" {...paper} />
        </g>,
      );
  }
};

const ROLE_STYLE: Record<ToonRole, { body: string; hat?: "cap" | "mask" | "wig" | "fedora" | "helmet" | "bun" }> = {
  man: { body: "#3f6fb5" },
  woman: { body: "#c0507a", hat: "bun" },
  thief: { body: "#2b2b36", hat: "mask" },
  police: { body: "#1f3a7a", hat: "cap" },
  judge: { body: "#1c1c22", hat: "wig" },
  detective: { body: "#8a6a3a", hat: "fedora" },
  worker: { body: "#d98a2b", hat: "helmet" },
};

const Actor: React.FC<{ a: ToonActor; f: number; total: number; i: number }> = ({ a, f, total, i }) => {
  const t = interpolate(f, [0, total * 0.85], [0, 1], { extrapolateRight: "clamp" });
  const travelling = a.toX !== undefined && t < 1;
  const xN = a.x + ((a.toX ?? a.x) - a.x) * t;
  const dir = a.toX !== undefined ? Math.sign(a.toX - a.x) || 1 : a.x > 0.5 ? -1 : 1;
  const s = (a.scale ?? 1) * 1.0;
  const st = ROLE_STYLE[a.role];
  const speed = a.pose === "run" ? 2.2 : a.pose === "sneak" ? 6 : 3.6;
  const ph = f / speed + i * 1.7;
  const moving = (a.pose === "walk" || a.pose === "run" || a.pose === "sneak" || a.pose === "carry") && (travelling || a.toX === undefined);
  const sw = moving ? Math.sin(ph) : 0;
  const bob = moving ? Math.abs(Math.cos(ph)) * -10 : Math.sin(f / 14 + i) * 3;
  const lean = a.pose === "run" ? 14 : a.pose === "sneak" ? 18 : a.pose === "carry" ? 6 : 0;
  const shake = a.pose === "shock" ? Math.sin(f * 1.6) * 4 : 0;
  const jump = a.pose === "cheer" ? -Math.abs(Math.sin(f / 5 + i)) * 46 : 0;

  // 관절 좌표(발=0 기준 위로 음수)
  const hip = { x: 0, y: -150 };
  const neck = { x: 0, y: -300 };
  const legA = a.pose === "run" ? 46 : 30;
  const footL = { x: sw * legA * 1.6, y: moving ? -Math.max(0, -sw) * 26 : 0 };
  const footR = { x: -sw * legA * 1.6, y: moving ? -Math.max(0, sw) * 26 : 0 };
  const stance = moving ? 0 : 26;
  let handL = { x: -46 - sw * 40, y: -175 };
  let handR = { x: 46 + sw * 40, y: -175 };
  if (a.pose === "point") handR = { x: 120, y: -330 + Math.sin(f / 6) * 6 };
  if (a.pose === "shock") {
    handL = { x: -90, y: -400 };
    handR = { x: 90, y: -400 };
  }
  if (a.pose === "cheer") {
    handL = { x: -80, y: -420 + Math.sin(f / 4) * 14 };
    handR = { x: 80, y: -420 - Math.sin(f / 4) * 14 };
  }
  if (a.pose === "carry") {
    handL = { x: 70, y: -215 };
    handR = { x: 84, y: -235 };
  }
  const limb = { stroke: INK, strokeWidth: 20, strokeLinecap: "round" as const, fill: "none" };
  const face = a.face ?? "neutral";
  const blink = (f + i * 37) % 96 < 4;
  return (
    <g transform={`translate(${xN * W + shake},${GROUND + bob + jump}) scale(${s * dir},${s})`}>
      <ellipse cx={0} cy={6 - bob - jump} rx={80} ry={14} fill="rgba(0,0,0,0.28)" />
      <g transform={`rotate(${lean},0,-150)`}>
        {/* 다리 */}
        <path d={`M${hip.x},${hip.y} L${footL.x - stance},${footL.y}`} {...limb} />
        <path d={`M${hip.x},${hip.y} L${footR.x + stance},${footR.y}`} {...limb} />
        {/* 몸통(종이 오림 옷) */}
        <path d={`M-46,${neck.y + 14} q46,-22 92,0 l14,${hip.y - neck.y - 4} h-120 Z`} fill={st.body} {...paper} />
        {/* 팔 */}
        <path d={`M-40,${neck.y + 30} L${handL.x},${handL.y}`} {...limb} />
        <path d={`M40,${neck.y + 30} L${handR.x},${handR.y}`} {...limb} />
        {a.pose === "carry" ? (
          <g transform={`translate(110,-250) rotate(${sw * 5})`}>
            <path d="M-50,60 q-22,-70 22,-96 h56 q44,26 22,96 Z" fill="#c9a36a" {...paper} />
            <path d="M-18,-36 l-12,-26 h60 l-12,26 Z" fill="#a8844f" {...paper} />
          </g>
        ) : null}
        {/* 머리 */}
        <g transform={`translate(0,${neck.y - 78}) rotate(${a.pose === "shock" ? -6 : sw * 3})`}>
          <circle r={92} fill="#fffdf5" {...paper} strokeWidth={9} />
          {st.hat === "mask" ? <path d="M-90,-22 h180 v44 q-90,30 -180,0 Z" fill={INK} /> : null}
          {/* 눈 */}
          {blink ? (
            <g stroke={st.hat === "mask" ? "#fff" : INK} strokeWidth={7} strokeLinecap="round">
              <line x1={8} y1={-4} x2={34} y2={-4} />
              <line x1={48} y1={-4} x2={70} y2={-4} />
            </g>
          ) : (
            <g fill={st.hat === "mask" ? "#fff" : INK}>
              <ellipse cx={22} cy={-4} rx={face === "scared" ? 15 : 10} ry={face === "scared" ? 19 : face === "sly" ? 6 : 14} />
              <ellipse cx={58} cy={-4} rx={face === "scared" ? 13 : 9} ry={face === "scared" ? 17 : face === "sly" ? 6 : 13} />
            </g>
          )}
          {face === "angry" ? (
            <g stroke={INK} strokeWidth={8} strokeLinecap="round">
              <line x1={4} y1={-36} x2={36} y2={-24} />
              <line x1={46} y1={-24} x2={74} y2={-36} />
            </g>
          ) : null}
          {/* 입 */}
          {face === "scared" ? (
            <ellipse cx={40} cy={44} rx={16} ry={22 + Math.sin(f / 3) * 3} fill={INK} />
          ) : face === "happy" || face === "sly" ? (
            <path d="M14,34 q26,30 52,0" fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
          ) : face === "angry" ? (
            <path d="M16,50 q24,-22 48,0" fill="none" stroke={INK} strokeWidth={8} strokeLinecap="round" />
          ) : (
            <line x1={22} y1={42} x2={58} y2={42} stroke={INK} strokeWidth={8} strokeLinecap="round" />
          )}
          {/* 모자·머리 */}
          {st.hat === "cap" ? (
            <g>
              <path d="M-88,-52 q88,-96 176,0 Z" fill="#1f3a7a" {...paper} />
              <path d="M10,-52 h110 q8,18 -20,22 h-90 Z" fill="#162a5a" {...paper} />
              <circle cx={30} cy={-84} r={12} fill="#ffd400" stroke={INK} strokeWidth={4} />
            </g>
          ) : null}
          {st.hat === "fedora" ? (
            <g>
              <path d="M-66,-62 q0,-76 66,-76 q66,0 66,76 Z" fill="#6b4a25" {...paper} />
              <path d="M-128,-58 h256 q-20,26 -128,26 q-108,0 -128,-26 Z" fill="#7d5a30" {...paper} />
            </g>
          ) : null}
          {st.hat === "helmet" ? <path d="M-94,-40 q94,-130 188,0 h20 v18 h-228 v-18 Z" fill="#ffd400" {...paper} /> : null}
          {st.hat === "wig" ? (
            <path d="M-100,60 q-40,-190 100,-190 q140,0 100,190 q-30,10 -40,-20 q10,-110 -60,-110 q-70,0 -60,110 q-10,30 -40,20 Z" fill="#e9e6dc" {...paper} />
          ) : null}
          {st.hat === "bun" ? (
            <g>
              <circle cx={-30} cy={-104} r={34} fill="#3a2a22" {...paper} />
              <path d="M-92,-10 q-6,-96 92,-90 q98,-6 92,60 q-70,-70 -184,30 Z" fill="#3a2a22" {...paper} />
            </g>
          ) : null}
        </g>
      </g>
    </g>
  );
};

/** 만화 장면 한 컷. sceneOffset: 같은 장면이 여러 컷에 이어질 때 장면 첫 컷부터 지난 프레임, sceneFrames: 장면 전체 길이 */
export const ToonScene: React.FC<{ spec: ToonSpec; sceneOffset: number; sceneFrames: number }> = ({ spec, sceneOffset, sceneFrames }) => {
  const f = useCurrentFrame() + sceneOffset;
  const { fps } = useVideoConfig();
  // 장면 전체가 아주 천천히 다가온다(정지 화면처럼 보이지 않게)
  const zoom = interpolate(f, [0, Math.max(fps, sceneFrames)], [1, 1.06], { extrapolateRight: "clamp" });
  const actors = [...spec.actors].sort((p, q) => (p.scale ?? 1) - (q.scale ?? 1));
  return (
    <AbsoluteFill style={{ backgroundColor: "#0d1020" }}>
      <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ transform: `scale(${zoom})`, transformOrigin: "50% 58%" }}>
        <Sky place={spec.place} f={f} />
        {(spec.props ?? []).map((p, i) => (
          <Prop key={i} p={p} f={f} total={sceneFrames} />
        ))}
        {actors.map((a, i) => (
          <Actor key={i} a={a} f={f} total={sceneFrames} i={i} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
