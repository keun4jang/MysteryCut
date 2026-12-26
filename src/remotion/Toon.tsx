/**
 * 만화 장면 v2 — "3D 느낌의 2D"(12/27 사장님 지시).
 * 그림 파일·그림 AI 없이 전부 코드(SVG)로 그린다 — 비용 0, 렌더 결정적(프레임 번호만으로 계산).
 *
 * 입체감을 내는 방법(전부 2D 계산):
 *  - 소실점 원근: 지평선(HZ) 한 점으로 모이는 바닥·벽, 멀수록 작게(sOf) 위로(yOf)
 *  - 깊이(z)마다 다른 카메라 이동(가까울수록 많이 움직임) + 천천히 다가가기
 *  - 상자 물체(기차·트럭·집·탁자)는 소실점 쪽 옆면·윗면을 따로 그림(Box3D)
 *  - 인물은 무릎·팔꿈치가 꺾이는 관절, 빛 받는 쪽/그늘 쪽 음영, 바닥 그림자
 *  - 빛(달·가로등·창문 빛줄기), 안개, 떠다니는 먼지, 흐릿한 앞쪽 물체(초점 효과)
 *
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
  /** 깊이 0(가까움)~1(멂). 안 주면 순서대로 조금씩 뒤로 */
  z?: number;
  toZ?: number;
  pose: ToonPose;
  face?: ToonFace;
  scale?: number;
}
export type ToonPropKind = "train" | "truck" | "moneybags" | "signal" | "house" | "table" | "desk" | "magnifier";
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
  cam?: "right" | "left" | "push";
}

const INK = "#12121a";
const W = 1080;
const H = 1920;
const HZ = 800; // 지평선(=카메라 눈높이)
const VPX = 540; // 소실점 가로
const NEAR = 350; // z=0 인물 발이 지평선에서 내려온 거리

/** 깊이 z 의 크기 배율·발 높이(한 점 원근) */
const sOf = (z: number) => 1 / (1 + 1.2 * Math.max(-0.6, z));
const yOf = (z: number) => HZ + NEAR * sOf(z);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const ease = Easing.bezier(0.3, 0, 0.2, 1);
/** 결정적 난수(프레임마다 같은 값) */
const rnd = (i: number, k = 1) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** 색 밝게(+)/어둡게(-) */
const tone = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

interface Cam {
  x: number;
}
interface Light {
  /** 빛이 오는 쪽 */
  key: "left" | "right";
  rim: string;
  fog: string;
  shadow: number;
  shadowLen: number;
  /** 화면에서 빛나는 곳(번짐) */
  bloom?: { x: number; y: number; r: number; color: string; par: number };
  grade: [string, string];
  speck: string;
}
const LIGHTS: Record<ToonPlace, Light> = {
  "rail-night": { key: "right", rim: "#a9c8ff", fog: "#5a6fb5", shadow: 0.42, shadowLen: 0.5, bloom: { x: 820, y: 330, r: 420, color: "#cfe0ff", par: 0.03 }, grade: ["rgba(10,16,60,0.16)", "rgba(20,10,40,0.10)"], speck: "#dfe9ff" },
  "street-night": { key: "left", rim: "#ffcf8a", fog: "#4b4f86", shadow: 0.5, shadowLen: 0.7, bloom: { x: 250, y: 470, r: 380, color: "#ffd9a0", par: 0.4 }, grade: ["rgba(12,14,50,0.14)", "rgba(30,14,10,0.10)"], speck: "#ffe9c4" },
  "farm-dusk": { key: "left", rim: "#ffb46a", fog: "#f2a070", shadow: 0.4, shadowLen: 1.6, bloom: { x: 230, y: 760, r: 520, color: "#ffc27a", par: 0.03 }, grade: ["rgba(60,20,70,0.14)", "rgba(255,140,60,0.10)"], speck: "#ffe0b0" },
  "field-day": { key: "left", rim: "#fff6d0", fog: "#d9f1ff", shadow: 0.3, shadowLen: 0.4, bloom: { x: 220, y: 300, r: 460, color: "#fffbe0", par: 0.03 }, grade: ["rgba(40,90,160,0.08)", "rgba(255,240,200,0.06)"], speck: "#ffffff" },
  room: { key: "left", rim: "#ffd98a", fog: "#3a4666", shadow: 0.45, shadowLen: 0.5, bloom: { x: 330, y: 520, r: 430, color: "#ffe2a0", par: 0.5 }, grade: ["rgba(10,14,40,0.14)", "rgba(40,20,0,0.08)"], speck: "#ffeec4" },
  court: { key: "right", rim: "#ffe6b0", fog: "#8a6a4a", shadow: 0.38, shadowLen: 0.7, bloom: { x: 760, y: 500, r: 460, color: "#fff0c8", par: 0.4 }, grade: ["rgba(40,20,10,0.22)", "rgba(255,220,160,0.06)"], speck: "#fff2d0" },
};

const line = { stroke: INK, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const pts = (p: number[][]) => p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");

/** 모든 장면이 같이 쓰는 음영·흐림 정의 */
const Defs: React.FC = () => (
  <defs>
    <linearGradient id="tn-shL" x1="0" y1="0" x2="1" y2="0.25">
      <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
      <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
      <stop offset="0.6" stopColor="#000" stopOpacity="0.04" />
      <stop offset="1" stopColor="#000" stopOpacity="0.42" />
    </linearGradient>
    <linearGradient id="tn-shR" x1="1" y1="0" x2="0" y2="0.25">
      <stop offset="0" stopColor="#fff" stopOpacity="0.3" />
      <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
      <stop offset="0.6" stopColor="#000" stopOpacity="0.04" />
      <stop offset="1" stopColor="#000" stopOpacity="0.42" />
    </linearGradient>
    <radialGradient id="tn-ballL" cx="0.32" cy="0.28" r="0.85">
      <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
      <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
      <stop offset="0.72" stopColor="#000" stopOpacity="0.1" />
      <stop offset="1" stopColor="#000" stopOpacity="0.42" />
    </radialGradient>
    <radialGradient id="tn-ballR" cx="0.68" cy="0.28" r="0.85">
      <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
      <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
      <stop offset="0.72" stopColor="#000" stopOpacity="0.1" />
      <stop offset="1" stopColor="#000" stopOpacity="0.42" />
    </radialGradient>
    <linearGradient id="tn-down" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
      <stop offset="0.5" stopColor="#000" stopOpacity="0" />
      <stop offset="1" stopColor="#000" stopOpacity="0.34" />
    </linearGradient>
    <radialGradient id="tn-glow">
      <stop offset="0" stopColor="#fff" stopOpacity="1" />
      <stop offset="0.25" stopColor="#fff" stopOpacity="0.45" />
      <stop offset="1" stopColor="#fff" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="tn-cone" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
      <stop offset="1" stopColor="#fff" stopOpacity="0" />
    </linearGradient>
    <filter id="tn-b3" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" />
    </filter>
    <filter id="tn-b8" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="8" />
    </filter>
    <filter id="tn-b18" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
    <filter id="tn-b40" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="40" />
    </filter>
    <clipPath id="tn-torso">
      <path d={TORSO} />
    </clipPath>
  </defs>
);

/** 번지는 빛(더하기 합성) */
const Glow: React.FC<{ x: number; y: number; r: number; color: string; o?: number }> = ({ x, y, r, color, o = 1 }) => (
  <g style={{ mixBlendMode: "screen" }} opacity={o}>
    <circle cx={x} cy={y} r={r} fill={color} opacity={0.5} filter="url(#tn-b40)" />
    <circle cx={x} cy={y} r={r * 0.4} fill={color} opacity={0.55} filter="url(#tn-b18)" />
  </g>
);

/* ───────────────────────── 배경 ───────────────────────── */

const Outdoor: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, f, cam }) => {
  const night = place === "rail-night" || place === "street-night";
  const dusk = place === "farm-dusk";
  const sky = night ? ["#070b26", "#1a2a6a", "#3b4f9a"] : dusk ? ["#2a2152", "#b0507a", "#ffae5e"] : ["#3f95e0", "#8fd0f5", "#e4f6ff"];
  const far = night ? "#1b2760" : dusk ? "#8a4a78" : "#8fc0dc";
  const mid = night ? "#101a46" : dusk ? "#55305c" : "#5e9a78";
  const near = night ? "#0a1130" : dusk ? "#33203f" : "#3f7d50";
  const ground = night ? (place === "street-night" ? ["#2a2f52", "#141831"] : ["#2b3566", "#12183a"]) : dusk ? ["#b0683f", "#4a2c2a"] : ["#a6dc7a", "#4f9a48"];
  const L = LIGHTS[place];
  const hill = (seed: number, amp: number, base: number, shift: number, step = 180) => {
    let d = `M-400,${HZ + 30}`;
    for (let x = -400; x <= W + 400; x += step) {
      const y = base - amp * (0.35 + 0.65 * rnd(Math.round(x / step), seed));
      d += ` L${x - shift},${y.toFixed(1)}`;
    }
    return d + ` L${W + 400},${HZ + 30} Z`;
  };
  return (
    <g>
      <defs>
        <linearGradient id={`tn-sky-${place}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="0.62" stopColor={sky[1]} />
          <stop offset="1" stopColor={sky[2]} />
        </linearGradient>
        <linearGradient id={`tn-gr-${place}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={ground[0]} />
          <stop offset="0.55" stopColor={ground[1]} />
          <stop offset="1" stopColor={tone("#000000", 0)} stopOpacity="1" />
        </linearGradient>
        <linearGradient id={`tn-haze-${place}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={L.fog} stopOpacity="0" />
          <stop offset="0.5" stopColor={L.fog} stopOpacity="0.55" />
          <stop offset="1" stopColor={L.fog} stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={HZ + 40} fill={`url(#tn-sky-${place})`} />
      {night
        ? Array.from({ length: 46 }, (_, i) => (
            <circle key={i} cx={rnd(i, 2) * W - cam.x * 0.02} cy={rnd(i, 3) * (HZ - 160)} r={1.5 + rnd(i, 4) * 3} fill="#fff" opacity={0.35 + 0.6 * Math.abs(Math.sin(f / (9 + (i % 5)) + i))} />
          ))
        : null}
      {/* 달·해 */}
      {L.bloom ? (
        <g transform={`translate(${-cam.x * L.bloom.par},0)`}>
          <circle cx={L.bloom.x} cy={L.bloom.y} r={night ? 250 : 330} fill="url(#tn-glow)" opacity={night ? 0.35 : 0.6} style={{ mixBlendMode: "screen" }} />
          {place === "street-night" ? null : (
            <g>
              <circle cx={L.bloom.x} cy={L.bloom.y} r={night ? 78 : 105} fill={night ? "#fdf6d8" : dusk ? "#ffd98a" : "#fffbe0"} />
              {night ? (
                <g fill="#d9cfa8" opacity={0.6}>
                  <circle cx={L.bloom.x - 22} cy={L.bloom.y - 14} r={17} />
                  <circle cx={L.bloom.x + 26} cy={L.bloom.y + 20} r={11} />
                  <circle cx={L.bloom.x + 8} cy={L.bloom.y - 38} r={7} />
                </g>
              ) : null}
            </g>
          )}
        </g>
      ) : null}
      {/* 구름(천천히 흐름) */}
      {[0, 1, 2, 3].map((i) => {
        const cx = ((rnd(i, 7) * 1500 + f * (0.25 + i * 0.08)) % 1600) - 260 - cam.x * 0.05;
        const cy = 150 + rnd(i, 8) * 380;
        return (
          <g key={i} opacity={night ? 0.22 : dusk ? 0.5 : 0.85} filter="url(#tn-b8)">
            <ellipse cx={cx} cy={cy} rx={190} ry={38} fill={night ? "#8ea0e0" : dusk ? "#ffb0a0" : "#fff"} />
            <ellipse cx={cx + 70} cy={cy - 26} rx={110} ry={34} fill={night ? "#8ea0e0" : dusk ? "#ffc0a8" : "#fff"} />
          </g>
        );
      })}
      {/* 먼 산 → 가까운 언덕(깊이마다 다르게 움직임) */}
      <path d={hill(11, 250, HZ + 10, cam.x * 0.06, 150)} fill={far} filter="url(#tn-b3)" />
      <rect y={HZ - 200} width={W} height={260} fill={`url(#tn-haze-${place})`} opacity={0.75} />
      <path d={hill(23, 150, HZ + 14, cam.x * 0.12, 210)} fill={mid} />
      {place === "street-night" ? (
        <Skyline f={f} cam={cam} />
      ) : (
        <g>
          {/* 나무 줄 */}
          {Array.from({ length: 13 }, (_, i) => {
            const x = i * 110 - 90 + rnd(i, 5) * 50 - cam.x * 0.2;
            const h = 90 + rnd(i, 6) * 110;
            const sway = Math.sin(f / 30 + i) * 2;
            return i % 3 === 1 && !night ? null : (
              <g key={i} transform={`translate(${x},${HZ + 16})`}>
                <rect x={-5} y={-h * 0.4} width={10} height={h * 0.4} fill={near} />
                <path d={`M${-h * 0.34},${-h * 0.3} Q${sway},${-h * 1.5} ${h * 0.34},${-h * 0.3} Z`} fill={near} />
              </g>
            );
          })}
          <path d={hill(37, 46, HZ + 22, cam.x * 0.22, 260)} fill={near} />
        </g>
      )}
      {/* 땅: 소실점으로 모이는 바닥 */}
      <rect y={HZ + 18} width={W} height={H - HZ} fill={`url(#tn-gr-${place})`} />
      <GroundTex place={place} f={f} cam={cam} />
      <rect y={HZ - 30} width={W} height={150} fill={`url(#tn-haze-${place})`} opacity={0.6} />
    </g>
  );
};

/** 도시 밤: 불 켜진 건물 줄 */
const Skyline: React.FC<{ f: number; cam: Cam }> = ({ f, cam }) => (
  <g>
    {[0, 1].map((row) => (
      <g key={row} transform={`translate(${-cam.x * (0.16 + row * 0.14)},0)`} opacity={row ? 1 : 0.75}>
        {Array.from({ length: 9 }, (_, i) => {
          const bw = 120 + rnd(i, 40 + row) * 90;
          const bh = (row ? 170 : 290) + rnd(i, 50 + row) * 190;
          const x = i * 150 - 120 + rnd(i, 60 + row) * 30;
          const base = HZ + 22;
          const col = row ? "#141a3e" : "#1d2656";
          // 옆면: 소실점 쪽으로 보임
          const sideW = 26 * (x + bw / 2 < VPX ? 1 : -1);
          const sx = sideW > 0 ? x + bw : x;
          return (
            <g key={i}>
              <polygon points={pts([[sx, base], [sx, base - bh], [sx + sideW, base - bh + 16], [sx + sideW, base]])} fill={tone(col, -0.35)} />
              <rect x={x} y={base - bh} width={bw} height={bh} fill={col} />
              <rect x={x} y={base - bh} width={bw} height={bh} fill="url(#tn-down)" opacity={0.6} />
              {Array.from({ length: Math.floor(bh / 52) }, (_, r) =>
                Array.from({ length: Math.floor(bw / 44) }, (_, c) => {
                  const on = rnd(i * 31 + r * 7 + c, 70 + row) > 0.52;
                  const flick = rnd(i + r + c, 9) > 0.93 ? 0.6 + 0.4 * Math.sin(f / 4 + c) : 1;
                  return <rect key={`${r}-${c}`} x={x + 14 + c * 44} y={base - bh + 20 + r * 52} width={22} height={28} fill={on ? "#ffd27a" : "#0c1130"} opacity={on ? 0.9 * flick : 0.8} />;
                }),
              )}
            </g>
          );
        })}
      </g>
    ))}
  </g>
);

/** 세계 좌표(가로 wx, 깊이 z) → 화면 */
const proj = (wx: number, z: number, cam: Cam): [number, number] => [VPX + (wx - cam.x) * sOf(z), yOf(z)];

const GroundTex: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, cam }) => {
  const bottomS = (H - HZ) / NEAR;
  const fan = (n: number, gap: number, fill: string, o: number) =>
    Array.from({ length: n }, (_, j) => {
      const k = j - n / 2;
      if (j % 2) return null;
      const x0 = VPX + (k * gap - cam.x) * bottomS;
      const x1 = VPX + ((k + 1) * gap - cam.x) * bottomS;
      return <polygon key={j} points={pts([[VPX, HZ + 18], [x0, H], [x1, H]])} fill={fill} opacity={o} />;
    });
  if (place === "field-day" || place === "farm-dusk") {
    return (
      <g>
        {fan(26, 150, place === "field-day" ? "#2f7a3a" : "#2a1420", place === "field-day" ? 0.2 : 0.22)}
        {/* 풀 포기: 멀수록 작게 */}
        {Array.from({ length: 60 }, (_, i) => {
          const z = -0.35 + rnd(i, 81) * 2.6;
          const [x, y] = proj((rnd(i, 82) - 0.5) * 2600, z, cam);
          const s = sOf(z);
          return (
            <path key={i} d={`M${x - 14 * s},${y} q${2 * s},${-30 * s} ${8 * s},${-34 * s} q${0},${20 * s} ${6 * s},${34 * s} q${4 * s},${-22 * s} ${12 * s},${-26 * s} q${-2 * s},${14 * s} ${2 * s},${26 * s} Z`} fill={place === "field-day" ? "#2f7a3a" : "#2a1420"} opacity={0.55} />
          );
        })}
      </g>
    );
  }
  if (place === "rail-night") {
    const zN = 0.5;
    const zF = 0.78;
    return (
      <g>
        {fan(22, 190, "#060a22", 0.22)}
        {/* 자갈 띠 */}
        <rect y={yOf(zF + 0.08)} width={W} height={yOf(zN - 0.08) - yOf(zF + 0.08)} fill="#3a4170" opacity={0.75} />
        {/* 침목: 소실점 쪽을 향함 */}
        {Array.from({ length: 34 }, (_, i) => {
          const wx = (i - 17) * 110;
          const a = proj(wx, zN - 0.04, cam);
          const b = proj(wx + 44, zN - 0.04, cam);
          const c = proj(wx + 44, zF + 0.04, cam);
          const d = proj(wx, zF + 0.04, cam);
          return <polygon key={i} points={pts([a, b, c, d])} fill="#4a3526" stroke={INK} strokeWidth={2.5} />;
        })}
        {[zF, zN].map((z) => (
          <g key={z}>
            <rect y={yOf(z) - 7 * sOf(z)} width={W} height={12 * sOf(z)} fill="#aeb6d6" stroke={INK} strokeWidth={2.5} />
            <rect y={yOf(z) - 7 * sOf(z)} width={W} height={3.5 * sOf(z)} fill="#eef2ff" opacity={0.8} />
          </g>
        ))}
        {/* 자갈 점 */}
        {Array.from({ length: 90 }, (_, i) => {
          const z = -0.3 + rnd(i, 91) * 0.72;
          const [x, y] = proj((rnd(i, 92) - 0.5) * 2400, z, cam);
          return <ellipse key={i} cx={x} cy={y} rx={7 * sOf(z)} ry={3 * sOf(z)} fill={i % 2 ? "#4b568c" : "#0a0f2c"} opacity={0.6} />;
        })}
      </g>
    );
  }
  // street-night: 인도 + 차도
  const kerb = yOf(0.42);
  const roadFar = yOf(1.5);
  return (
    <g>
      <rect y={roadFar} width={W} height={kerb - roadFar} fill="#191d38" />
      {/* 젖은 길에 비친 불빛 */}
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={i * 170 + 20 - cam.x * 0.5} y={roadFar} width={26} height={kerb - roadFar} fill={i % 2 ? "#ffd27a" : "#9fb6ff"} opacity={0.1} filter="url(#tn-b8)" />
      ))}
      {/* 가운데 점선 */}
      {Array.from({ length: 18 }, (_, i) => {
        const wx = (i - 9) * 300;
        const a = proj(wx, 0.86, cam);
        const b = proj(wx + 150, 0.86, cam);
        const c = proj(wx + 150, 0.92, cam);
        const d = proj(wx, 0.92, cam);
        return <polygon key={i} points={pts([a, b, c, d])} fill="#e9e3c4" opacity={0.75} />;
      })}
      {/* 턱 */}
      <rect y={kerb - 12} width={W} height={12} fill="#7a80a8" />
      <rect y={kerb} width={W} height={10} fill="#0c1026" />
      {/* 인도 블록 줄 */}
      {fan(30, 120, "#000", 0.14)}
      {[0.2, 0, -0.18, -0.34, -0.46].map((z) => (
        <line key={z} x1={0} x2={W} y1={yOf(z)} y2={yOf(z)} stroke="#000" strokeWidth={3} opacity={0.2} />
      ))}
      {/* 가로등 2개 */}
      {[-520, 620].map((wx, i) => {
        const [x, y] = proj(wx, 0.46, cam);
        const s = sOf(0.46);
        return (
          <g key={i} transform={`translate(${x},${y}) scale(${s})`}>
            <ellipse cx={90} cy={30} rx={300} ry={62} fill="#ffd9a0" opacity={0.22} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
            <polygon points="60,-690 130,-690 330,30 -150,30" fill="url(#tn-cone)" opacity={0.22} filter="url(#tn-b8)" style={{ mixBlendMode: "screen" }} />
            <rect x={-9} y={-720} width={18} height={720} fill="#2a2f4a" stroke={INK} strokeWidth={5} />
            <path d="M0,-720 q0,-40 60,-40 h60" fill="none" stroke="#2a2f4a" strokeWidth={16} strokeLinecap="round" />
            <rect x={56} y={-730} width={84} height={34} rx={12} fill="#fff1c0" stroke={INK} strokeWidth={5} />
            <circle cx={98} cy={-700} r={90} fill="url(#tn-glow)" opacity={0.8} style={{ mixBlendMode: "screen" }} />
          </g>
        );
      })}
    </g>
  );
};

/** 실내: 한 점 원근 방(뒷벽·옆벽·바닥·천장) */
const Indoor: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, f, cam }) => {
  const court = place === "court";
  const sh = cam.x * 0.39;
  const bx0 = 130 - sh;
  const bx1 = 950 - sh;
  const by0 = 300;
  const by1 = 930;
  const K = 9; // 화면 밖까지 늘이는 배수
  const out = (x: number, y: number): [number, number] => [VPX + (x - VPX) * K, HZ + (y - HZ) * K];
  const wall = court ? "#8a5a36" : "#46557a";
  const floor = court ? "#6a4326" : "#5a4636";
  const winX = court ? bx0 + 470 : bx0 + 500;
  const winW = 230;
  const winY = by0 + 110;
  const winH = 290;
  const shaftDir = court ? -1 : 1;
  return (
    <g>
      <defs>
        <clipPath id={`tn-floor-${place}`}>
          <polygon points={pts([[bx0, by1], [bx1, by1], out(bx1, by1), out(bx0, by1)])} />
        </clipPath>
        <linearGradient id={`tn-fl-${place}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone(floor, 0.12)} />
          <stop offset="1" stopColor={tone(floor, -0.6)} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={tone(wall, -0.6)} />
      {/* 천장 */}
      <polygon points={pts([[bx0, by0], [bx1, by0], out(bx1, by0), out(bx0, by0)])} fill={tone(wall, -0.5)} />
      {/* 옆벽 */}
      <polygon points={pts([[bx0, by0], [bx0, by1], out(bx0, by1), out(bx0, by0)])} fill={tone(wall, -0.28)} />
      <polygon points={pts([[bx1, by0], [bx1, by1], out(bx1, by1), out(bx1, by0)])} fill={tone(wall, -0.4)} />
      {/* 옆벽 허리 몰딩(소실점으로 모임) */}
      {[0.62, 0.9].map((r) => {
        const y = lerp(by0, by1, r);
        return (
          <g key={r} stroke={tone(wall, -0.55)} strokeWidth={6}>
            <line x1={bx0} y1={y} x2={out(bx0, y)[0]} y2={out(bx0, y)[1]} />
            <line x1={bx1} y1={y} x2={out(bx1, y)[0]} y2={out(bx1, y)[1]} />
          </g>
        );
      })}
      {/* 뒷벽 */}
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill={wall} />
      <rect x={bx0} y={by0} width={bx1 - bx0} height={by1 - by0} fill="url(#tn-down)" />
      <rect x={bx0} y={lerp(by0, by1, 0.62)} width={bx1 - bx0} height={(by1 - by0) * 0.38} fill={tone(wall, -0.22)} />
      <rect x={bx0} y={lerp(by0, by1, 0.62) - 5} width={bx1 - bx0} height={10} fill={tone(wall, -0.5)} />
      <rect x={bx0} y={by1 - 22} width={bx1 - bx0} height={22} fill={tone(wall, -0.55)} />
      {/* 창문 */}
      <g>
        <rect x={winX - 14} y={winY - 14} width={winW + 28} height={winH + 28} rx={6} fill={tone(wall, -0.6)} />
        <rect x={winX} y={winY} width={winW} height={winH} fill={court ? "#fff1c4" : "#16214f"} />
        {court ? null : (
          <g>
            <circle cx={winX + 160} cy={winY + 80} r={34} fill="#fdf6d8" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <circle key={i} cx={winX + 20 + rnd(i, 3) * 190} cy={winY + 20 + rnd(i, 4) * 240} r={2.5} fill="#fff" opacity={0.5 + 0.5 * Math.sin(f / 8 + i)} />
            ))}
          </g>
        )}
        <rect x={winX + winW / 2 - 5} y={winY} width={10} height={winH} fill={tone(wall, -0.6)} />
        <rect x={winX} y={winY + winH / 2 - 5} width={winW} height={10} fill={tone(wall, -0.6)} />
        <rect x={winX - 24} y={winY + winH + 8} width={winW + 48} height={16} fill={tone(wall, -0.45)} />
      </g>
      {/* 액자 */}
      <g transform={`translate(${court ? bx0 + 150 : bx0 + 120},${by0 + 150})`}>
        <rect width={170} height={210} fill={tone(wall, -0.6)} />
        <rect x={14} y={14} width={142} height={182} fill={court ? "#3a4a3a" : "#8a6a5a"} />
        <rect x={14} y={14} width={142} height={182} fill="url(#tn-shL)" />
      </g>
      {/* 바닥 */}
      <g clipPath={`url(#tn-floor-${place})`}>
        <rect y={by1} width={W} height={H - by1} fill={`url(#tn-fl-${place})`} />
        {Array.from({ length: 30 }, (_, j) => {
          const xb = VPX + ((j - 15) * 150 - cam.x) * ((H - HZ) / NEAR);
          return <line key={j} x1={VPX + (xb - VPX) * 0.02} y1={HZ} x2={xb} y2={H} stroke={tone(floor, -0.7)} strokeWidth={5} opacity={0.7} />;
        })}
        {[1.0, 0.62, 0.34, 0.12, -0.06, -0.2, -0.32, -0.42].map((z, i) => (
          <line key={i} x1={0} x2={W} y1={yOf(z)} y2={yOf(z)} stroke={tone(floor, -0.7)} strokeWidth={3} opacity={0.35} />
        ))}
        {/* 창문 빛이 바닥에 떨어진 자리 */}
        <polygon
          points={pts([[winX, by1 + 30], [winX + winW, by1 + 30], [winX + winW + shaftDir * 260 + 120, by1 + 330], [winX + shaftDir * 260 - 40, by1 + 330]])}
          fill={court ? "#ffe9b0" : "#8fb0ff"}
          opacity={court ? 0.3 : 0.16}
          filter="url(#tn-b8)"
          style={{ mixBlendMode: "screen" }}
        />
      </g>
      {/* 창문 빛줄기 */}
      <polygon
        points={pts([[winX, winY], [winX + winW, winY], [winX + winW + shaftDir * 260 + 120, by1 + 330], [winX + shaftDir * 260 - 40, by1 + 330]])}
        fill={court ? "#ffe9b0" : "#9fb8ff"}
        opacity={(court ? 0.16 : 0.07) + 0.015 * Math.sin(f / 20)}
        filter="url(#tn-b18)"
        style={{ mixBlendMode: "screen" }}
      />
      {/* 천장 등 */}
      {court ? null : (
        <g transform={`translate(${330 - cam.x * 0.6},0) rotate(${Math.sin(f / 24) * 2.2})`}>
          <line x1={0} y1={0} x2={0} y2={430} stroke={INK} strokeWidth={6} />
          <polygon points="-60,520 60,520 330,1330 -330,1330" fill="url(#tn-cone)" opacity={0.2 + 0.02 * Math.sin(f / 7)} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
          <path d="M-78,520 Q-70,430 0,430 Q70,430 78,520 Z" fill="#c9a23a" {...line} />
          <path d="M-78,520 Q-70,430 0,430 Q70,430 78,520 Z" fill="url(#tn-shL)" />
          <ellipse cx={0} cy={522} rx={62} ry={12} fill="#fff6c8" />
          <circle cx={0} cy={530} r={120} fill="url(#tn-glow)" opacity={0.75} style={{ mixBlendMode: "screen" }} />
        </g>
      )}
      {court ? null : <ellipse cx={330 - cam.x * 0.8} cy={yOf(0.25)} rx={330} ry={70} fill="#ffe2a0" opacity={0.2} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />}
    </g>
  );
};

/* ───────────────────────── 소품 ───────────────────────── */

interface V2 {
  x: number;
  y: number;
}
/** 상자: 앞면 + 소실점 쪽으로 보이는 옆면·윗면 */
const Box3D: React.FC<{ x0: number; y0: number; x1: number; y1: number; k: number; vl: V2; fill: string; sw?: number; rx?: number; children?: React.ReactNode }> = ({ x0, y0, x1, y1, k, vl, fill, sw = 6, rx = 0, children }) => {
  const r = (x: number, y: number): [number, number] => [x + (vl.x - x) * k, y + (vl.y - y) * k];
  const st = { stroke: INK, strokeWidth: sw, strokeLinejoin: "round" as const };
  return (
    <g>
      {vl.x < x0 ? <polygon points={pts([[x0, y0], [x0, y1], r(x0, y1), r(x0, y0)])} fill={tone(fill, -0.42)} {...st} /> : null}
      {vl.x > x1 ? <polygon points={pts([[x1, y0], [x1, y1], r(x1, y1), r(x1, y0)])} fill={tone(fill, -0.42)} {...st} /> : null}
      {vl.y < y0 ? <polygon points={pts([[x0, y0], [x1, y0], r(x1, y0), r(x0, y0)])} fill={tone(fill, 0.25)} {...st} /> : null}
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={rx} fill={fill} {...st} />
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={rx} fill="url(#tn-down)" />
      {children}
    </g>
  );
};

const Wheel: React.FC<{ cx: number; cy: number; r: number; rot: number }> = ({ cx, cy, r, rot }) => (
  <g transform={`translate(${cx},${cy})`}>
    <circle r={r} fill="#1d1d28" stroke={INK} strokeWidth={6} />
    <circle r={r} fill="url(#tn-ballL)" opacity={0.6} />
    <g transform={`rotate(${rot})`}>
      <circle r={r * 0.5} fill="#8c93b0" stroke={INK} strokeWidth={4} />
      {[0, 60, 120].map((a) => (
        <line key={a} x1={-r * 0.5} y1={0} x2={r * 0.5} y2={0} stroke={INK} strokeWidth={4} transform={`rotate(${a})`} />
      ))}
    </g>
  </g>
);

const Sack: React.FC<{ s?: number; mark?: boolean }> = ({ s = 1, mark = true }) => (
  <g transform={`scale(${s})`}>
    <path d="M-58,0 Q-86,-74 -24,-112 L-30,-140 Q0,-152 30,-140 L24,-112 Q86,-74 58,0 Q0,16 -58,0 Z" fill="#c9a36a" {...line} />
    <path d="M-58,0 Q-86,-74 -24,-112 L-30,-140 Q0,-152 30,-140 L24,-112 Q86,-74 58,0 Q0,16 -58,0 Z" fill="url(#tn-ballL)" />
    <path d="M-26,-112 Q0,-102 26,-112" fill="none" stroke="#6b4a25" strokeWidth={9} strokeLinecap="round" />
    {mark ? (
      <text x={0} y={-34} textAnchor="middle" fontSize={54} fontWeight={900} fill={INK} opacity={0.85}>
        £
      </text>
    ) : null}
  </g>
);

const PROP_Z: Record<ToonPropKind, number> = { train: 0.64, truck: 0.52, moneybags: 0.1, signal: 0.44, house: 1.0, table: 0.3, desk: 0.3, magnifier: -0.5 };

const Prop: React.FC<{ p: ToonProp; f: number; total: number; cam: Cam; L: Light }> = ({ p, f, total, cam, L }) => {
  const t = interpolate(f, [0, total * 0.8], [0, 1], { ...clamp, easing: ease });
  const z = p.z ?? PROP_Z[p.kind];
  const s = sOf(z) * (p.scale ?? 1);
  const X = lerp(p.x, p.toX ?? p.x, t) * W - cam.x * sOf(z);
  const Y = yOf(z);
  const moving = p.toX !== undefined && t > 0 && t < 1;
  const dir = p.toX !== undefined ? Math.sign(p.toX - p.x) || 1 : 1;
  const vl = { x: (VPX - X) / s, y: (HZ - Y) / s };
  const g = (children: React.ReactNode) => <g transform={`translate(${X},${Y}) scale(${s})`}>{children}</g>;
  switch (p.kind) {
    case "train": {
      const carW = 1100;
      const gap = 70;
      return g(
        <g transform={`translate(0,${moving ? Math.sin(f / 2) * 2 : 0})`}>
          <ellipse cx={carW} cy={8} rx={carW * 2} ry={34} fill="#000" opacity={0.45} filter="url(#tn-b8)" />
          {[-1, 0, 1, 2].map((i) => {
            const ox = i * (carW + gap);
            const lv = { x: vl.x - ox, y: vl.y };
            const body = i === 0 ? "#b5352c" : "#8a2f2c";
            return (
              <g key={i} transform={`translate(${ox},0)`}>
                {/* 연결기 */}
                <rect x={carW / 2} y={-150} width={gap} height={26} fill="#2a2a36" stroke={INK} strokeWidth={5} />
                {/* 아래 차대 */}
                <rect x={-carW / 2 + 40} y={-128} width={carW - 80} height={56} fill="#22222c" stroke={INK} strokeWidth={5} />
                {[-380, -230, 230, 380].map((cx) => (
                  <Wheel key={cx} cx={cx} cy={-58} r={58} rot={moving ? f * 14 * dir : 0} />
                ))}
                <Box3D x0={-carW / 2} y0={-720} x1={carW / 2} y1={-125} k={0.13} vl={lv} fill={body} rx={18}>
                  {/* 지붕 */}
                  <path d={`M${-carW / 2 - 12},-712 Q0,-800 ${carW / 2 + 12},-712 Z`} fill={tone(body, -0.5)} {...line} />
                  <path d={`M${-carW / 2 + 40},-742 Q0,-790 ${carW / 2 - 40},-742`} fill="none" stroke="#fff" strokeWidth={6} opacity={0.25} strokeLinecap="round" />
                  {/* 띠 */}
                  <rect x={-carW / 2} y={-330} width={carW} height={36} fill="#f2c230" stroke={INK} strokeWidth={5} />
                  <rect x={-carW / 2} y={-205} width={carW} height={12} fill={tone(body, -0.4)} />
                  {/* 창문(불 켜짐) */}
                  {[-430, -260, -90, 90, 260, 430].map((wx, j) => (
                    <g key={wx}>
                      <rect x={wx - 62} y={-610} width={124} height={220} rx={12} fill={tone(body, -0.55)} />
                      <rect x={wx - 52} y={-600} width={104} height={200} rx={8} fill="#ffdf9a" opacity={0.86 + 0.14 * Math.sin(f / 6 + j + i)} />
                      <rect x={wx - 52} y={-600} width={104} height={70} rx={8} fill="#fff" opacity={0.25} />
                      <line x1={wx - 52} y1={-500} x2={wx + 52} y2={-500} stroke={tone(body, -0.55)} strokeWidth={7} />
                    </g>
                  ))}
                  {/* 리벳 줄 */}
                  {Array.from({ length: 18 }, (_, r) => (
                    <circle key={r} cx={-carW / 2 + 40 + r * 60} cy={-165} r={5} fill={tone(body, -0.5)} />
                  ))}
                </Box3D>
                {/* 창문 불빛이 땅에 떨어짐 */}
                {[-430, -260, -90, 90, 260, 430].map((wx) => (
                  <polygon key={wx} points={`${wx - 50},-20 ${wx + 50},-20 ${wx + 95},170 ${wx - 95},170`} fill="#ffdf9a" opacity={0.13} filter="url(#tn-b8)" style={{ mixBlendMode: "screen" }} />
                ))}
              </g>
            );
          })}
        </g>,
      );
    }
    case "truck": {
      const bounce = moving ? Math.sin(f / 1.5) * 4 : Math.sin(f / 3) * 1.5;
      return g(
        <g transform={`scale(${dir},1)`}>
          <ellipse cx={0} cy={10} rx={430} ry={36} fill="#000" opacity={0.5} filter="url(#tn-b8)" />
          {/* 전조등 빛 */}
          <polygon points="400,-200 1500,-420 1500,60 400,-150" fill="#fff1b0" opacity={0.2} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
          {/* 뒤쪽 바퀴(안쪽) */}
          <circle cx={-190} cy={-70} r={64} fill="#0c0c14" />
          <circle cx={300} cy={-70} r={64} fill="#0c0c14" />
          <g transform={`translate(0,${bounce})`}>
            <rect x={-360} y={-150} width={760} height={34} fill="#22222c" stroke={INK} strokeWidth={5} />
            <Box3D x0={-380} y0={-560} x1={130} y1={-140} k={0.16} vl={{ x: vl.x * dir, y: vl.y - bounce }} fill="#557550" rx={10}>
              {[0, 1, 2, 3].map((i) => (
                <line key={i} x1={-380 + 102 * (i + 1)} y1={-555} x2={-380 + 102 * (i + 1)} y2={-145} stroke={INK} strokeWidth={4} opacity={0.35} />
              ))}
              <rect x={-380} y={-560} width={510} height={50} fill="#fff" opacity={0.12} />
            </Box3D>
            <Box3D x0={140} y0={-430} x1={390} y1={-140} k={0.16} vl={{ x: vl.x * dir, y: vl.y - bounce }} fill="#7fa276" rx={22}>
              <path d="M200,-400 h130 q30,0 36,40 v80 h-166 Z" fill="#bfe4ff" {...line} />
              <path d="M210,-392 h70 l-40,104 h-30 Z" fill="#fff" opacity={0.4} />
              <rect x={150} y={-250} width={235} height={10} fill={INK} opacity={0.3} />
              <circle cx={372} cy={-185} r={22} fill="#fff6c8" stroke={INK} strokeWidth={5} />
              <rect x={300} y={-168} width={96} height={26} rx={6} fill="#c9ccd9" stroke={INK} strokeWidth={5} />
            </Box3D>
            <circle cx={372} cy={-185} r={90} fill="url(#tn-glow)" opacity={0.9} style={{ mixBlendMode: "screen" }} />
          </g>
          <Wheel cx={-230} cy={-66} r={70} rot={moving ? f * 16 : 0} />
          <Wheel cx={270} cy={-66} r={70} rot={moving ? f * 16 : 0} />
          {/* 먼지 */}
          {moving
            ? [0, 1, 2, 3, 4].map((i) => {
                const a = ((f + i * 6) % 30) / 30;
                return <circle key={i} cx={-420 - a * 260} cy={-40 - a * 90} r={30 + a * 70} fill={L.fog} opacity={0.35 * (1 - a)} filter="url(#tn-b8)" />;
              })
            : null}
        </g>,
      );
    }
    case "moneybags":
      return g(
        <g>
          <ellipse cx={0} cy={6} rx={250} ry={34} fill="#000" opacity={0.45} filter="url(#tn-b8)" />
          {[
            [-150, -6, 1, 0.5],
            [150, -4, 1, 0.6],
            [0, -8, 1.08, 0.3],
            [-76, -96, 1, 0.9],
            [78, -98, 1.02, 1.2],
            [0, -200, 0.96, 1.6],
          ].map(([bx, by, bs, ph], i) => {
            const drop = interpolate(f - i * 5, [0, 9], [-700, 0], { ...clamp, easing: Easing.out(Easing.quad) });
            const sq = interpolate(f - i * 5, [9, 12, 16], [0.88, 1.05, 1], clamp);
            return (
              <g key={i} transform={`translate(${bx},${by + drop}) rotate(${Math.sin(ph * 3) * 7}) scale(${bs},${bs * sq})`}>
                <Sack />
              </g>
            );
          })}
          {/* 반짝임 */}
          {[0, 1, 2].map((i) => {
            const tw = Math.max(0, Math.sin(f / 5 + i * 2.1));
            return <path key={i} d="M0,-22 L5,-5 L22,0 L5,5 L0,22 L-5,5 L-22,0 L-5,-5 Z" transform={`translate(${-120 + i * 120},${-230 + i * 34}) scale(${tw * 1.3})`} fill="#fff7c0" />;
          })}
        </g>,
      );
    case "signal":
      return g(
        <g>
          <ellipse cx={0} cy={4} rx={60} ry={12} fill="#000" opacity={0.45} filter="url(#tn-b3)" />
          <Box3D x0={-13} y0={-640} x1={13} y1={0} k={0.02} vl={vl} fill="#6a6f8a" />
          <Box3D x0={-52} y0={-800} x1={52} y1={-600} k={0.05} vl={vl} fill="#262633" rx={16}>
            <circle cx={0} cy={-748} r={32} fill="#ff3b30" opacity={0.6 + 0.4 * Math.sin(f / 5)} stroke={INK} strokeWidth={5} />
            <circle cx={-9} cy={-758} r={9} fill="#fff" opacity={0.5} />
            <circle cx={0} cy={-662} r={28} fill="#39424e" stroke={INK} strokeWidth={5} />
          </Box3D>
          <circle cx={0} cy={-748} r={200} fill="#ff3b30" opacity={0.22 + 0.14 * Math.sin(f / 5)} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
        </g>,
      );
    case "house":
      return g(
        <g>
          <ellipse cx={0} cy={8} rx={520} ry={34} fill="#000" opacity={0.4} filter="url(#tn-b8)" />
          <Box3D x0={-420} y0={-430} x1={420} y1={0} k={0.22} vl={vl} fill="#a07a54">
            {Array.from({ length: 6 }, (_, i) => (
              <line key={i} x1={-420} y1={-60 - i * 66} x2={420} y2={-60 - i * 66} stroke={INK} strokeWidth={3} opacity={0.25} />
            ))}
            <rect x={-70} y={-230} width={140} height={230} rx={6} fill="#4a2c1a" {...line} />
            <circle cx={44} cy={-112} r={9} fill="#e9c36a" />
            {[-270, 250].map((wx, i) => (
              <g key={wx}>
                <rect x={wx - 80} y={-330} width={160} height={150} fill={i ? "#ffd98a" : "#2a2238"} {...line} opacity={i ? 0.8 + 0.2 * Math.sin(f / 7) : 1} />
                <line x1={wx} y1={-330} x2={wx} y2={-180} {...line} />
                <line x1={wx - 80} y1={-255} x2={wx + 80} y2={-255} {...line} />
              </g>
            ))}
          </Box3D>
          {/* 지붕: 비스듬한 면 */}
          <polygon points="-470,-420 470,-420 380,-680 -380,-680" fill="#6a3a2a" {...line} />
          <polygon points="-470,-420 470,-420 380,-680 -380,-680" fill="url(#tn-down)" />
          {Array.from({ length: 4 }, (_, i) => (
            <line key={i} x1={-452 + i * 18} y1={-472 - i * 52} x2={452 - i * 18} y2={-472 - i * 52} stroke={INK} strokeWidth={3} opacity={0.3} />
          ))}
          <Box3D x0={210} y0={-790} x1={290} y1={-640} k={0.08} vl={vl} fill="#7a4a3a" />
          {[0, 1, 2, 3].map((i) => {
            const a = ((f + i * 22) % 88) / 88;
            return <circle key={i} cx={250 + a * 90 + Math.sin(a * 6 + i) * 20} cy={-810 - a * 330} r={26 + a * 60} fill="#fff" opacity={0.22 * (1 - a)} filter="url(#tn-b8)" />;
          })}
          <polygon points="170,-10 330,-10 420,220 80,220" fill="#ffd98a" opacity={0.2} filter="url(#tn-b8)" style={{ mixBlendMode: "screen" }} />
          <circle cx={250} cy={-255} r={210} fill="#ffd98a" opacity={0.16} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
        </g>,
      );
    case "table":
    case "desk": {
      const r = (x: number, y: number, k: number) => `translate(${(vl.x - x) * k},${(vl.y - y) * k})`;
      return g(
        <g>
          <ellipse cx={0} cy={4} rx={290} ry={30} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <g transform={r(0, -100, 0.2)}>
            <rect x={-225} y={-196} width={26} height={196} fill="#4f3118" />
            <rect x={199} y={-196} width={26} height={196} fill="#4f3118" />
          </g>
          {p.kind === "desk" ? <Box3D x0={-250} y0={-200} x1={250} y1={0} k={0.2} vl={vl} fill="#7a4f2a" /> : null}
          <rect x={-240} y={-196} width={28} height={196} fill="#7a5230" {...line} />
          <rect x={212} y={-196} width={28} height={196} fill="#7a5230" {...line} />
          <Box3D x0={-270} y0={-226} x1={270} y1={-196} k={0.2} vl={vl} fill="#a8743f" />
        </g>,
      );
    }
    case "magnifier":
      return (
        <g transform={`translate(${p.x * W + Math.sin(f / 14) * 70},${620 + Math.cos(f / 11) * 40}) rotate(-22)`}>
          <circle r={130} fill="rgba(200,235,255,0.22)" stroke={INK} strokeWidth={30} />
          <circle r={130} fill="none" stroke="#c9ccd9" strokeWidth={18} />
          <path d="M-90,-40 Q-60,-100 10,-106" fill="none" stroke="#fff" strokeWidth={12} strokeLinecap="round" opacity={0.7} />
          <rect x={-20} y={138} width={40} height={210} rx={18} fill="#9b6b3f" {...line} />
          <rect x={-20} y={138} width={40} height={210} rx={18} fill="url(#tn-shL)" />
        </g>
      );
  }
};

/* ───────────────────────── 인물 ───────────────────────── */

const TORSO = "M-46,10 L-54,-112 Q-54,-144 -24,-144 L24,-144 Q54,-144 54,-112 L46,10 Q0,26 -46,10 Z";

type Hat = "beanie" | "cap" | "wig" | "fedora" | "helmet" | "bun" | "hair";
const ROLE: Record<ToonRole, { top: string; pants: string; shoe: string; hat: Hat; long?: boolean; skin: string }> = {
  man: { top: "#3f74c4", pants: "#2c3350", shoe: "#3a2a22", hat: "hair", skin: "#f3cba2" },
  woman: { top: "#c8527f", pants: "#7a2f52", shoe: "#5a2238", hat: "bun", long: true, skin: "#f6d3ae" },
  thief: { top: "#ecebe6", pants: "#22222e", shoe: "#101018", hat: "beanie", skin: "#f0c79c" },
  police: { top: "#23408a", pants: "#172a5c", shoe: "#101018", hat: "cap", skin: "#f3cba2" },
  judge: { top: "#22222c", pants: "#15151c", shoe: "#101018", hat: "wig", long: true, skin: "#f1c9a4" },
  detective: { top: "#b08a52", pants: "#4a3a2a", shoe: "#2a1c12", hat: "fedora", long: true, skin: "#f0c79c" },
  worker: { top: "#e08a2a", pants: "#3c4660", shoe: "#3a2a22", hat: "helmet", skin: "#eec092" },
};

/** 두 마디 관절(무릎·팔꿈치) 계산 */
const ik = (a: V2, b: V2, l1: number, l2: number, bend: number): [V2, V2] => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1), l1 + l2 - 0.5);
  const ang = Math.atan2(dy, dx);
  const c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const j = { x: a.x + Math.cos(ang + bend * c) * l1, y: a.y + Math.sin(ang + bend * c) * l1 };
  return [j, { x: a.x + Math.cos(ang) * d, y: a.y + Math.sin(ang) * d }];
};

/** 원통처럼 보이는 팔다리: 테두리 + 색 + 밝은 줄 */
const Limb: React.FC<{ p: V2[]; w: number; color: string; far?: boolean }> = ({ p, w, color, far }) => {
  const d = `M${p[0].x},${p[0].y} L${p[1].x},${p[1].y} L${p[2].x},${p[2].y}`;
  const c = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <g>
      <path d={d} stroke={INK} strokeWidth={w + 10} {...c} />
      <path d={d} stroke={far ? tone(color.startsWith("#") ? color : "#888888", -0.38) : color} strokeWidth={w} {...c} />
      {far ? null : <path d={d} stroke="#fff" strokeWidth={w * 0.26} opacity={0.26} transform={`translate(${-w * 0.2},${-w * 0.08})`} {...c} />}
      {far ? null : <path d={d} stroke="#000" strokeWidth={w * 0.3} opacity={0.2} transform={`translate(${w * 0.24},${w * 0.06})`} {...c} />}
    </g>
  );
};

const Actor: React.FC<{ a: ToonActor; f: number; total: number; i: number; cam: Cam; L: Light }> = ({ a, f, total, i, cam, L }) => {
  const t = interpolate(f, [0, total * 0.85], [0, 1], clamp);
  const z0 = a.z ?? 0.12 + i * 0.14;
  const z = lerp(z0, a.toZ ?? z0, t);
  const s = sOf(z) * (a.scale ?? 1);
  const xN = lerp(a.x, a.toX ?? a.x, t);
  const travelling = (a.toX !== undefined || a.toZ !== undefined) && t < 1;
  const dir = a.toX !== undefined ? Math.sign(a.toX - a.x) || 1 : a.x > 0.5 ? -1 : 1;
  const R = ROLE[a.role];
  const sleeve = a.role === "thief" ? "#22222e" : R.top;
  const cyc = a.pose === "walk" || a.pose === "run" || a.pose === "sneak" || a.pose === "carry";
  const moving = cyc && (travelling || (a.toX === undefined && a.toZ === undefined));
  const speed = a.pose === "run" ? 2.1 : a.pose === "sneak" ? 5.5 : 3.6;
  const ph = f / speed + i * 1.7;
  const sn = moving ? Math.sin(ph) : 0;
  const cs = moving ? Math.cos(ph) : 0;
  const stride = a.pose === "run" ? 82 : a.pose === "sneak" ? 44 : 46;
  const lift = a.pose === "run" ? 54 : a.pose === "sneak" ? 34 : 24;
  const crouch = a.pose === "sneak" ? 30 : a.pose === "run" ? 10 : 0;
  const bob = moving ? -Math.abs(cs) * (a.pose === "run" ? 16 : 7) : Math.sin(f / 16 + i) * 2.5;
  const jump = a.pose === "cheer" ? -Math.abs(Math.sin(f / 5 + i)) * 52 : 0;
  const squash = a.pose === "cheer" ? 1 + Math.max(0, 0.06 - Math.abs(Math.sin(f / 5 + i)) * 0.3) : 1;
  const shake = a.pose === "shock" ? Math.sin(f * 1.7) * 4 : 0;
  const lean = a.pose === "run" ? 16 : a.pose === "sneak" ? 20 : a.pose === "carry" ? 9 : a.pose === "shock" ? -9 : a.pose === "point" ? 3 : 0;

  const hip: V2 = { x: 0, y: -158 + crouch + bob };
  // 발(가까운 쪽 = A, 먼 쪽 = B)
  const footA: V2 = moving ? { x: sn * stride, y: -Math.max(0, cs) * lift } : { x: 24, y: 0 };
  const footB: V2 = moving ? { x: -sn * stride, y: -Math.max(0, -cs) * lift } : { x: -22, y: 0 };
  const legA = ik({ x: 8, y: hip.y }, { x: footA.x, y: footA.y - 14 }, 86, 86, -1);
  const legB = ik({ x: -8, y: hip.y }, { x: footB.x, y: footB.y - 14 }, 86, 86, -1);

  // 윗몸 좌표계(엉덩이가 원점). 어깨·손
  const shA: V2 = { x: 34, y: -124 };
  const shB: V2 = { x: -34, y: -124 };
  let hA: V2 = { x: 46 - sn * 50, y: -6 - Math.abs(sn) * 10 };
  let hB: V2 = { x: -40 + sn * 50, y: -6 - Math.abs(sn) * 10 };
  let bA = 1;
  let bB = 1;
  if (a.pose === "run") {
    hA = { x: 50 - sn * 62, y: -60 + sn * 26 };
    hB = { x: -30 + sn * 62, y: -60 - sn * 26 };
    bA = bB = -1;
  }
  if (a.pose === "sneak") {
    hA = { x: 104, y: -108 + Math.sin(ph) * 9 };
    hB = { x: 84, y: -84 - Math.sin(ph) * 9 };
    bA = bB = 1;
  }
  if (a.pose === "point") {
    hA = { x: 158, y: -150 + Math.sin(f / 6) * 5 };
    bA = 1;
  }
  if (a.pose === "shock") {
    hA = { x: 132, y: -196 + Math.sin(f * 1.3) * 4 };
    hB = { x: -128, y: -200 - Math.sin(f * 1.3) * 4 };
    bA = 1;
    bB = -1;
  }
  if (a.pose === "cheer") {
    hA = { x: 134, y: -214 + Math.sin(f / 4) * 14 };
    hB = { x: -130, y: -216 - Math.sin(f / 4) * 14 };
    bA = 1;
    bB = -1;
  }
  if (a.pose === "carry") {
    hA = { x: -4, y: -150 };
    bA = -1;
  }
  const armA = ik(shA, hA, 68, 68, bA);
  const armB = ik(shB, hB, 68, 68, bB);

  const face = a.face ?? "neutral";
  const blink = (f + i * 37) % 96 < 4;
  const X = xN * W - cam.x * sOf(z) + shake;
  const Y = yOf(z);
  // 빛이 화면 왼쪽에서 오면, 몸이 좌우로 뒤집힌 인물은 음영도 뒤집는다
  const litLeft = (L.key === "left") === (dir === 1);
  const shd = litLeft ? "url(#tn-shL)" : "url(#tn-shR)";
  const ball = litLeft ? "url(#tn-ballL)" : "url(#tn-ballR)";
  const shDir = L.key === "left" ? 1 : -1;
  const headTilt = a.pose === "shock" ? -8 : a.pose === "sneak" ? -14 : a.pose === "run" ? -8 : sn * 2.5 + Math.sin(f / 20 + i) * 1.5;
  const mask = a.role === "thief";
  const eyeInk = INK;

  return (
    <g>
      {/* 바닥 그림자: 빛 반대쪽으로 늘어짐 */}
      <ellipse cx={X + shDir * 60 * s * L.shadowLen} cy={Y + 6 * s} rx={(96 + 70 * L.shadowLen) * s} ry={(17 + jump * 0.08) * s} fill="#000" opacity={L.shadow * (1 + jump / 160)} filter="url(#tn-b8)" />
      <g transform={`translate(${X},${Y + jump}) scale(${s * dir},${s})`}>
        {/* 먼 쪽 다리 */}
        <Limb p={[{ x: -8, y: hip.y }, legB[0], legB[1]]} w={34} color={R.pants} far />
        <ellipse cx={legB[1].x + 16} cy={legB[1].y + 8} rx={34} ry={15} fill={tone(R.shoe, -0.3)} {...line} strokeWidth={5} />
        <g transform={`translate(${hip.x},${hip.y}) rotate(${lean}) scale(1,${squash})`}>
          {/* 등에 멘 자루 */}
          {a.pose === "carry" ? (
            <g transform={`translate(-78,-20) rotate(${-14 + sn * 5})`}>
              <Sack s={0.95} />
            </g>
          ) : null}
          {/* 먼 쪽 팔 */}
          <Limb p={[shB, armB[0], armB[1]]} w={26} color={sleeve} far />
          <circle cx={armB[1].x} cy={armB[1].y} r={17} fill={tone(R.skin, -0.3)} {...line} strokeWidth={5} />
        </g>
        {/* 가까운 쪽 다리 */}
        <Limb p={[{ x: 8, y: hip.y }, legA[0], legA[1]]} w={36} color={R.pants} />
        <g transform={`translate(${legA[1].x + 16},${legA[1].y + 8})`}>
          <ellipse rx={36} ry={16} fill={R.shoe} {...line} strokeWidth={5} />
          <ellipse cx={-8} cy={-6} rx={16} ry={5} fill="#fff" opacity={0.25} />
        </g>
        <g transform={`translate(${hip.x},${hip.y}) rotate(${lean}) scale(1,${squash})`}>
          {/* 긴 옷자락 */}
          {R.long ? (
            <g>
              <path d={`M-48,0 L${-62 - sn * 8},92 Q0,108 ${62 + sn * 8},92 L48,0 Z`} fill={R.top} {...line} />
              <path d={`M-48,0 L${-62 - sn * 8},92 Q0,108 ${62 + sn * 8},92 L48,0 Z`} fill={shd} />
            </g>
          ) : null}
          {/* 몸통 */}
          <path d={TORSO} fill={R.top} {...line} />
          <g clipPath="url(#tn-torso)">
            {a.role === "thief"
              ? [0, 1, 2, 3, 4].map((k) => <rect key={k} x={-70} y={-136 + k * 32} width={140} height={15} fill="#22222e" />)
              : null}
            {a.role === "worker" ? (
              <g fill="#f4f0c0">
                <rect x={-70} y={-70} width={140} height={15} />
                <rect x={-34} y={-150} width={14} height={170} />
                <rect x={20} y={-150} width={14} height={170} />
              </g>
            ) : null}
            {a.role === "police" ? (
              <g>
                <rect x={-70} y={-16} width={140} height={16} fill="#0e1838" />
                <rect x={-9} y={-18} width={18} height={20} fill="#e9c36a" />
                <path d="M14,-112 l12,5 v14 q0,10 -12,15 q-12,-5 -12,-15 v-14 Z" fill="#f2c230" stroke={INK} strokeWidth={3} />
                {[0, 1, 2].map((k) => (
                  <circle key={k} cx={-2} cy={-76 + k * 22} r={4} fill="#e9c36a" />
                ))}
              </g>
            ) : null}
            {a.role === "man" ? <path d="M-4,-146 L12,-92 L28,-146 Z" fill="#f4f1ea" /> : null}
            {a.role === "detective" ? (
              <g>
                <path d="M-6,-146 L10,-80 L30,-146 Z" fill="#f4f1ea" />
                <rect x={-70} y={-34} width={140} height={13} fill="#6b4a25" />
                <line x1={10} y1={-80} x2={8} y2={20} stroke={INK} strokeWidth={4} opacity={0.45} />
              </g>
            ) : null}
            {a.role === "judge" ? <path d="M-2,-146 h28 l-4,52 h-20 Z" fill="#f4f1ea" /> : null}
            <path d={TORSO} fill={shd} />
          </g>
          {/* 목 */}
          <rect x={-13} y={-166} width={30} height={30} rx={10} fill={tone(R.skin, -0.18)} />
          {/* 머리 */}
          <g transform={`translate(8,-232) rotate(${headTilt})`}>
            {R.hat === "bun" ? <circle cx={-66} cy={-52} r={36} fill="#3a2a22" {...line} /> : null}
            {R.hat === "wig" ? <path d="M-98,84 Q-128,-104 0,-108 Q128,-104 98,84 Q74,96 60,66 L-60,66 Q-74,96 -98,84 Z" fill="#ebe7da" {...line} /> : null}
            {/* 귀 */}
            <ellipse cx={-52} cy={8} rx={15} ry={20} fill={tone(R.skin, -0.14)} {...line} strokeWidth={5} />
            <circle r={84} fill={R.skin} {...line} strokeWidth={7} />
            <circle r={84} fill={ball} />
            {/* 볼 */}
            <ellipse cx={46} cy={30} rx={17} ry={10} fill="#ff8a7a" opacity={0.3} />
            {/* 복면 */}
            {mask ? <path d="M-80,-26 Q0,-46 82,-22 L84,14 Q0,30 -82,16 Z" fill="#17171f" stroke={INK} strokeWidth={4} /> : null}
            {/* 눈 */}
            {blink ? (
              <g stroke={mask ? "#fff" : eyeInk} strokeWidth={7} strokeLinecap="round">
                <line x1={4} y1={-4} x2={30} y2={-4} />
                <line x1={46} y1={-4} x2={68} y2={-4} />
              </g>
            ) : (
              <g>
                {[
                  [18, 15],
                  [56, 13],
                ].map(([ex, er], k) => {
                  const ry = face === "scared" ? er * 1.5 : face === "sly" ? er * 0.62 : er * 1.12;
                  const pr = face === "scared" ? 5.5 : 8;
                  return (
                    <g key={k}>
                      <ellipse cx={ex} cy={-4} rx={er} ry={ry} fill="#fff" stroke={mask ? "none" : INK} strokeWidth={3.5} />
                      <circle cx={ex + 4} cy={face === "sly" ? -3 : -2} r={Math.min(pr, ry - 1)} fill={eyeInk} />
                      <circle cx={ex + 1} cy={-6} r={2.6} fill="#fff" />
                    </g>
                  );
                })}
              </g>
            )}
            {/* 눈썹 */}
            {mask ? null : face === "angry" ? (
              <g stroke={INK} strokeWidth={8} strokeLinecap="round">
                <line x1={0} y1={-38} x2={32} y2={-24} />
                <line x1={44} y1={-24} x2={72} y2={-38} />
              </g>
            ) : face === "scared" ? (
              <g stroke={INK} strokeWidth={7} strokeLinecap="round">
                <line x1={2} y1={-34} x2={30} y2={-42} />
                <line x1={46} y1={-42} x2={70} y2={-34} />
              </g>
            ) : (
              <g stroke={INK} strokeWidth={7} strokeLinecap="round" opacity={0.85}>
                <path d="M2,-32 q14,-8 28,-2" fill="none" />
                <path d="M46,-34 q12,-6 24,0" fill="none" />
              </g>
            )}
            {mask && face === "angry" ? (
              <g stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.85}>
                <line x1={2} y1={-22} x2={30} y2={-14} />
                <line x1={46} y1={-14} x2={70} y2={-22} />
              </g>
            ) : null}
            {/* 코 */}
            <path d="M40,6 q14,12 0,20" fill="none" stroke={tone(R.skin, -0.4)} strokeWidth={5} strokeLinecap="round" />
            {/* 입 */}
            {face === "scared" ? (
              <ellipse cx={36} cy={48} rx={15} ry={19 + Math.sin(f / 3) * 3} fill="#5a1f1f" stroke={INK} strokeWidth={4} />
            ) : face === "happy" ? (
              <path d="M8,36 Q36,74 62,34 Z" fill="#5a1f1f" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
            ) : face === "sly" ? (
              <path d="M14,44 q26,18 50,-8" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            ) : face === "angry" ? (
              <path d="M12,54 q24,-22 48,0" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            ) : (
              <path d="M18,46 q18,6 36,0" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            )}
            {/* 머리·모자 */}
            {R.hat === "hair" ? <path d="M-84,-8 Q-92,-92 0,-90 Q80,-90 84,-30 Q40,-66 -30,-52 Q-66,-44 -84,-8 Z" fill="#4a3426" {...line} /> : null}
            {R.hat === "bun" ? <path d="M-86,10 Q-96,-94 0,-92 Q88,-92 84,-16 Q30,-70 -40,-40 Q-70,-24 -86,10 Z" fill="#3a2a22" {...line} /> : null}
            {R.hat === "beanie" ? (
              <g>
                <path d="M-84,-30 Q-80,-116 0,-116 Q80,-116 84,-30 Z" fill="#22222e" {...line} />
                <path d="M-84,-30 Q-80,-116 0,-116 Q80,-116 84,-30 Z" fill={ball} />
                <rect x={-90} y={-50} width={180} height={26} rx={12} fill="#33334a" {...line} />
              </g>
            ) : null}
            {R.hat === "cap" ? (
              <g>
                <path d="M-84,-44 Q-90,-124 0,-122 Q90,-124 86,-44 Z" fill="#23408a" {...line} />
                <path d="M-84,-44 Q-90,-124 0,-122 Q90,-124 86,-44 Z" fill={ball} />
                <path d="M-10,-50 h112 q22,16 -8,26 h-96 Z" fill="#101a3c" {...line} />
                <rect x={-86} y={-62} width={172} height={18} fill="#101a3c" />
                <path d="M30,-104 l14,6 v14 q0,10 -14,16 q-14,-6 -14,-16 v-14 Z" fill="#f2c230" stroke={INK} strokeWidth={3} />
              </g>
            ) : null}
            {R.hat === "fedora" ? (
              <g>
                <path d="M-62,-58 Q-66,-140 0,-132 Q66,-140 62,-58 Z" fill="#6b4a25" {...line} />
                <path d="M-62,-58 Q-66,-140 0,-132 Q66,-140 62,-58 Z" fill={ball} />
                <rect x={-62} y={-78} width={124} height={18} fill="#2a1c12" />
                <path d="M-124,-52 Q0,-82 132,-50 Q110,-28 0,-34 Q-110,-28 -124,-52 Z" fill="#7d5a30" {...line} />
              </g>
            ) : null}
            {R.hat === "helmet" ? (
              <g>
                <path d="M-88,-34 Q-86,-128 0,-128 Q86,-128 88,-34 Z" fill="#ffd400" {...line} />
                <path d="M-88,-34 Q-86,-128 0,-128 Q86,-128 88,-34 Z" fill={ball} />
                <path d="M-96,-36 h206 q10,18 -14,20 h-192 Z" fill="#f2c230" {...line} />
                <rect x={-8} y={-128} width={16} height={92} fill="#fff" opacity={0.3} />
              </g>
            ) : null}
            {/* 놀람 땀방울 */}
            {a.pose === "shock"
              ? [0, 1, 2].map((k) => {
                  const q = ((f + k * 7) % 20) / 20;
                  return <path key={k} d="M0,-12 Q10,4 0,10 Q-10,4 0,-12 Z" transform={`translate(${-70 - k * 26 - q * 26},${-86 + k * 22 - q * 30}) rotate(-30)`} fill="#bfe4ff" stroke={INK} strokeWidth={3} opacity={1 - q} />;
                })
              : null}
          </g>
          {/* 가까운 쪽 팔 */}
          <Limb p={[shA, armA[0], armA[1]]} w={28} color={sleeve} />
          <g transform={`translate(${armA[1].x},${armA[1].y})`}>
            <circle r={18} fill={R.skin} {...line} strokeWidth={5} />
            <circle r={18} fill={ball} />
            {a.pose === "point" ? <rect x={10} y={-7} width={30} height={13} rx={6} fill={R.skin} {...line} strokeWidth={4} /> : null}
          </g>
        </g>
      </g>
    </g>
  );
};

/* ───────────────────────── 공기·앞쪽 ───────────────────────── */

const Atmos: React.FC<{ place: ToonPlace; f: number; cam: Cam; L: Light }> = ({ place, f, cam, L }) => {
  const indoor = place === "room" || place === "court";
  return (
    <g>
      {/* 낮게 깔린 안개 */}
      {indoor
        ? null
        : [0, 1, 2].map((i) => {
            const x = ((rnd(i, 21) * 1400 + f * (0.5 + i * 0.2)) % 1800) - 360 - cam.x * (0.6 + i * 0.5);
            return <ellipse key={i} cx={x} cy={yOf(0.9 - i * 0.35) - 20} rx={520} ry={46 + i * 16} fill={L.fog} opacity={0.2} filter="url(#tn-b40)" />;
          })}
      {/* 떠다니는 먼지·반딧불 */}
      <g style={{ mixBlendMode: "screen" }}>
        {Array.from({ length: 30 }, (_, i) => {
          const d = 0.4 + rnd(i, 31) * 2.4; // 가까울수록 크고 빨리 움직임
          const x = (((rnd(i, 32) * W + f * (0.3 + rnd(i, 33) * 0.5) * d - cam.x * d) % (W + 80)) + W + 80) % (W + 80) - 40;
          const y = 260 + rnd(i, 34) * 1100 + Math.sin(f / (20 + i) + i) * 24 * d - f * 0.12 * d;
          return <circle key={i} cx={x} cy={y} r={1.6 * d + 1} fill={L.speck} opacity={(0.16 + 0.3 * Math.abs(Math.sin(f / 13 + i))) * (d > 2 ? 0.5 : 1)} filter={d > 1.8 ? "url(#tn-b3)" : undefined} />;
        })}
      </g>
      {/* 빛 번짐 */}
      {L.bloom ? <Glow x={L.bloom.x - cam.x * L.bloom.par} y={L.bloom.y} r={L.bloom.r} color={L.bloom.color} o={indoor ? 0.35 : 0.42} /> : null}
    </g>
  );
};

/** 카메라 바로 앞의 흐릿한 물체(초점이 인물에 맞은 느낌) */
const Foreground: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, f, cam }) => {
  const indoor = place === "room" || place === "court";
  const sh = -cam.x * 3.4;
  const col = place === "field-day" ? "#143a22" : place === "farm-dusk" ? "#1c0f1c" : "#04060f";
  if (indoor) {
    return (
      <g filter="url(#tn-b18)" opacity={0.92}>
        <path d={`M${-200 + sh},${H} L${-200 + sh},1380 Q${-40 + sh},1300 ${150 + sh},1400 L${230 + sh},${H} Z`} fill="#06070d" />
        <rect x={980 + sh} y={-50} width={260} height={H + 100} fill="#06070d" />
      </g>
    );
  }
  return (
    <g>
      <g filter="url(#tn-b18)" opacity={0.95}>
        {/* 아래 풀숲 */}
        {Array.from({ length: 16 }, (_, i) => {
          const x = (i < 8 ? -80 + i * 44 : 760 + (i - 8) * 48) + sh;
          const h = 210 + rnd(i, 51) * 260;
          const sw = Math.sin(f / 18 + i) * 16;
          return <path key={i} d={`M${x - 30},${H + 20} Q${x + sw * 0.4},${H - h * 0.6} ${x + sw},${H - h} Q${x + 16 + sw * 0.4},${H - h * 0.5} ${x + 34},${H + 20} Z`} fill={col} />;
        })}
        {/* 위 나뭇가지 */}
        <g transform={`translate(${sh * 0.8},0) rotate(${Math.sin(f / 26) * 1.6},1080,0)`}>
          <path d="M1250,-40 Q1000,60 760,40" fill="none" stroke={col} strokeWidth={30} strokeLinecap="round" />
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse key={i} cx={1180 - i * 36} cy={30 + rnd(i, 61) * 110} rx={64} ry={28} transform={`rotate(${-30 + rnd(i, 62) * 60},${1180 - i * 36},${60})`} fill={col} />
          ))}
        </g>
      </g>
    </g>
  );
};

/** 만화 장면 한 컷. sceneOffset: 같은 장면이 여러 컷에 이어질 때 장면 첫 컷부터 지난 프레임, sceneFrames: 장면 전체 길이 */
export const ToonScene: React.FC<{ spec: ToonSpec; sceneOffset: number; sceneFrames: number }> = ({ spec, sceneOffset, sceneFrames }) => {
  const f = useCurrentFrame() + sceneOffset;
  const { fps } = useVideoConfig();
  const total = Math.max(fps, sceneFrames);
  const p = interpolate(f, [0, total], [0, 1], { extrapolateRight: "clamp" });
  const mode = spec.cam ?? "right";
  // 카메라: 옆으로 흐르면서(깊이마다 다르게 움직여 입체로 보임) 천천히 다가간다
  const cam: Cam = { x: mode === "push" ? lerp(-12, 12, p) : (mode === "left" ? -1 : 1) * lerp(-62, 62, p) };
  const zoom = lerp(1.02, mode === "push" ? 1.16 : 1.09, ease(p));
  const L = LIGHTS[spec.place];
  const indoor = spec.place === "room" || spec.place === "court";
  type Item = { z: number; el: React.ReactNode };
  const items: Item[] = [];
  (spec.props ?? []).forEach((pr, i) => {
    if (pr.kind === "magnifier") return;
    items.push({ z: pr.z ?? PROP_Z[pr.kind], el: <Prop key={`p${i}`} p={pr} f={f} total={total} cam={cam} L={L} /> });
  });
  spec.actors.forEach((a, i) => {
    const z0 = a.z ?? 0.12 + i * 0.14;
    items.push({ z: lerp(z0, a.toZ ?? z0, Math.min(1, f / (total * 0.85))), el: <Actor key={`a${i}`} a={a} f={f} total={total} i={i} cam={cam} L={L} /> });
  });
  items.sort((a, b) => b.z - a.z);
  const mag = (spec.props ?? []).filter((pr) => pr.kind === "magnifier");
  return (
    <AbsoluteFill style={{ backgroundColor: "#070912" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ transform: `scale(${zoom})`, transformOrigin: "50% 46%" }}>
        <Defs />
        {indoor ? <Indoor place={spec.place} f={f} cam={cam} /> : <Outdoor place={spec.place} f={f} cam={cam} />}
        {items.map((it) => it.el)}
        <Atmos place={spec.place} f={f} cam={cam} L={L} />
        {/* 색 보정: 위는 차갑게·어둡게, 아래는 살짝 따뜻하게 */}
        <defs>
          <linearGradient id={`tn-grade-${spec.place}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={L.grade[0]} />
            <stop offset="0.5" stopColor={L.grade[1]} />
            <stop offset="1" stopColor="rgba(0,0,0,0.28)" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill={`url(#tn-grade-${spec.place})`} />
        <Foreground place={spec.place} f={f} cam={cam} />
        {mag.map((pr, i) => (
          <Prop key={`m${i}`} p={pr} f={f} total={total} cam={cam} L={L} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
