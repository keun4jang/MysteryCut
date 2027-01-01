/**
 * 큰 실내(1/1 사장님 지시: "스케일이 더 크게").
 * 모든 좌표는 세계 좌표(가로 wx, 높이 h, 깊이 z)로 잡고 한 점 원근으로 화면에 옮긴다.
 * 그래서 카메라가 앞뒤로 움직이면(cam.z) 기둥·벽·사람이 실제로 스쳐 지나간다.
 * 사람 키는 약 490 — 천장 1700 이면 키의 3.5배.
 */
import React from "react";
import type { ToonPlace } from "../lib/toonSpec.js";
import { INK, W, H, HZ, VPX, NEAR, sOf, lerp, rnd, tone, line, pts, type Cam } from "./toonBase.js";

export interface SetItem {
  z: number;
  el: React.ReactNode;
}
export interface SetOut {
  base: React.ReactNode;
  items: SetItem[];
}

export const cz = (cam: Cam) => cam.z ?? 0;
/** 세계 좌표 → 화면 */
export const P3 = (wx: number, h: number, z: number, cam: Cam): [number, number] => {
  const s = sOf(z - cz(cam));
  return [VPX + (wx - cam.x) * s, HZ + (NEAR - h) * s];
};
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
/** 두 색 섞기(#rrggbb) — 먼 벽일수록 안개 색에 가까워지게 */
export const mix = (a: string, b: string, t: number) => {
  const A = rgb(a);
  const B = rgb(b);
  const k = Math.max(0, Math.min(1, t));
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
/** 물체를 세계 위치에 놓기 */
export const At: React.FC<{ wx: number; z: number; h?: number; cam: Cam; children: React.ReactNode }> = ({ wx, z, h = 0, cam, children }) => {
  const [x, y] = P3(wx, h, z, cam);
  return <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${sOf(z - cz(cam)).toFixed(4)})`}>{children}</g>;
};
/** 카메라 바로 앞이거나 지나친 물체 */
export const near = (z: number, cam: Cam) => z - cz(cam) < -0.38;
/** 멀어질수록 가는 선 */
export const SW = (w: number, s: number) => Math.max(1.2, w * s);
const screen = { mixBlendMode: "screen" as const };

interface Hall {
  /** 벽까지 가로 거리, 천장 높이, 끝 벽 깊이, 칸 간격 */
  R: number;
  Hc: number;
  zf: number;
  dz: number;
  wall: string;
  low: string;
  floor: string;
  ceil: string;
  fog: string;
  /** 창문으로 들어오는 빛 */
  win?: { h0: number; h1: number; glass: string; shaft: string; o: number };
  pillar?: { wx: number; w: number; color: string; stone?: boolean };
  lamps?: { h: number; every: number; color: string; kind: "chandelier" | "shade" };
  tiles?: boolean;
  beams?: boolean;
}
const HALLS: Partial<Record<ToonPlace, Hall>> = {
  hall: { R: 1020, Hc: 1750, zf: 3.3, dz: 0.55, wall: "#b98a55", low: "#6b4022", floor: "#8a5a33", ceil: "#4a2c18", fog: "#ffcf87", win: { h0: 760, h1: 1400, glass: "#2b3f78", shaft: "#9fb8ff", o: 0 }, pillar: { wx: 690, w: 120, color: "#7a4a26" }, lamps: { h: 1120, every: 1, color: "#ffdf9a", kind: "chandelier" }, beams: true },
  "hall-night": { R: 1020, Hc: 1750, zf: 3.3, dz: 0.55, wall: "#5a4a5a", low: "#3d2a32", floor: "#584040", ceil: "#241a24", fog: "#3f4f86", win: { h0: 760, h1: 1400, glass: "#8fb0f4", shaft: "#a9c4ff", o: 0.2 }, pillar: { wx: 690, w: 120, color: "#5f4038" }, beams: true },
  court: { R: 980, Hc: 1700, zf: 2.7, dz: 0.54, wall: "#a9794a", low: "#6a3f22", floor: "#8a5f3a", ceil: "#5a3a22", fog: "#ffe6b8", win: { h0: 720, h1: 1450, glass: "#fff3cf", shaft: "#fff0c0", o: 0.2 }, pillar: { wx: 800, w: 130, color: "#d9c7a2", stone: true }, beams: true },
  palace: { R: 1100, Hc: 2100, zf: 3.8, dz: 0.55, wall: "#d8c9a4", low: "#a58a5c", floor: "#c9b892", ceil: "#8a744c", fog: "#fff1cc", win: { h0: 560, h1: 1700, glass: "#dff0ff", shaft: "#fff6d8", o: 0.18 }, pillar: { wx: 760, w: 150, color: "#efe4c8", stone: true }, lamps: { h: 1350, every: 2, color: "#ffe9b0", kind: "chandelier" }, tiles: true },
  office: { R: 960, Hc: 1250, zf: 3.3, dz: 0.55, wall: "#7f8fa4", low: "#55617a", floor: "#6a5a4c", ceil: "#39424f", fog: "#cfdcec", win: { h0: 480, h1: 1020, glass: "#d6ecff", shaft: "#e9f4ff", o: 0.16 }, lamps: { h: 900, every: 1, color: "#fff3c8", kind: "shade" } },
  hospital: { R: 940, Hc: 1400, zf: 3.3, dz: 0.55, wall: "#b9d9d2", low: "#7fb0aa", floor: "#a3bdb8", ceil: "#8fb3ad", fog: "#effffb", win: { h0: 560, h1: 1160, glass: "#eaffff", shaft: "#f4fffc", o: 0.2 }, lamps: { h: 1050, every: 1, color: "#f4fffc", kind: "shade" }, tiles: true },
  archive: { R: 900, Hc: 2200, zf: 3.6, dz: 0.5, wall: "#4a3324", low: "#3a2619", floor: "#5f4028", ceil: "#1f140d", fog: "#c98f4a", lamps: { h: 1000, every: 1, color: "#ffd48a", kind: "shade" } },
  prison: { R: 760, Hc: 2000, zf: 3.3, dz: 0.5, wall: "#6a707c", low: "#4b505c", floor: "#5a5e68", ceil: "#23262e", fog: "#aeb9cc", lamps: { h: 1500, every: 2, color: "#e6eefc", kind: "shade" } },
  factory: { R: 1100, Hc: 1900, zf: 3.5, dz: 0.55, wall: "#5a4a48", low: "#3a2f33", floor: "#4f4644", ceil: "#1f1a20", fog: "#ff9a4a", win: { h0: 1150, h1: 1600, glass: "#ffc27a", shaft: "#ffb46a", o: 0.16 }, pillar: { wx: 930, w: 70, color: "#3f4450" }, lamps: { h: 1150, every: 2, color: "#ffd48a", kind: "shade" } },
  station: { R: 1120, Hc: 1700, zf: 3.8, dz: 0.55, wall: "#9fb4c6", low: "#5f7486", floor: "#aab4ba", ceil: "#54697c", fog: "#e6f2ff", win: { h0: 480, h1: 1480, glass: "#bfe0f5", shaft: "#eef8ff", o: 0.16 }, pillar: { wx: 800, w: 90, color: "#dfe6ec", stone: true }, lamps: { h: 1250, every: 2, color: "#f4fbff", kind: "shade" }, tiles: true, beams: true },
  room: { R: 760, Hc: 1080, zf: 1.5, dz: 0.5, wall: "#5d6a8a", low: "#4a3527", floor: "#7a5436", ceil: "#2f3650", fog: "#6f7fb0", lamps: { h: 820, every: 9, color: "#ffe2a0", kind: "shade" } },
};

const lit = (f: number, k: number) => 0.92 + 0.05 * Math.sin(f / 7 + k * 1.7) + 0.03 * Math.sin(f / 2.3 + k);
const BOOKS = ["#8a3a2c", "#2f5a5a", "#b58a3a", "#4a4a78", "#6a7a3f", "#a86a3a", "#5a2f4a"];

const Gear: React.FC<{ r: number; n: number; col: string }> = ({ r, n, col }) => (
  <g>
    {Array.from({ length: n }, (_, k) => (
      <rect key={k} x={-r * 0.13} y={-r * 1.16} width={r * 0.26} height={r * 0.34} fill={col} stroke={INK} strokeWidth={6} transform={`rotate(${(360 / n) * k})`} />
    ))}
    <circle r={r} fill={col} stroke={INK} strokeWidth={8} />
    <circle r={r * 0.62} fill="none" stroke={INK} strokeWidth={6} opacity={0.5} />
    {[0, 60, 120].map((a) => (
      <rect key={a} x={-r * 0.62} y={-r * 0.09} width={r * 1.24} height={r * 0.18} fill={tone(col, -0.35)} transform={`rotate(${a})`} />
    ))}
    <circle r={r * 0.2} fill="#2a2a32" stroke={INK} strokeWidth={6} />
  </g>
);

/** 끝 벽에서 눈길이 모이는 것(무대·판사석·큰 문) */
const EndWall: React.FC<{ place: ToonPlace; c: Hall; f: number }> = ({ place, c, f }) => {
  const L18 = { ...line, strokeWidth: 18 };
  if (place === "hall" || place === "hall-night") {
    const day = place === "hall";
    return (
      <g>
        <path d="M-520,0 V-1050 Q-520,-1400 0,-1400 Q520,-1400 520,-1050 V0 Z" fill={day ? "#3f6a4a" : "#2f3a4a"} {...L18} />
        {[-400, -240, -80, 80, 240, 400].map((x) => (
          <path key={x} d={`M${x},-1290 Q${x + 30},-600 ${x},0`} stroke="#000" strokeWidth={34} opacity={0.2} fill="none" />
        ))}
        <rect x={-700} y={-150} width={1400} height={150} fill={day ? "#8a5a33" : "#4a3434"} {...L18} />
      </g>
    );
  }
  if (place === "court")
    return (
      <g>
        <rect x={-620} y={-1250} width={1240} height={1250} fill="#6a3f22" {...L18} />
        <path d="M-700,-1250 L0,-1560 L700,-1250 Z" fill="#8a5a33" {...L18} />
        <path d="M0,-1130 V-780 M-210,-1060 H210 M-210,-1060 l-80,170 h160 Z M210,-1060 l-80,170 h160 Z" stroke="#f2c96a" strokeWidth={22} fill="none" />
        <rect x={-560} y={-560} width={1120} height={560} fill="#8a5730" {...L18} />
        <rect x={-620} y={-620} width={1240} height={76} fill="#b57a45" {...L18} />
        {[-400, -130, 140].map((x) => (
          <rect key={x} x={x} y={-470} width={250} height={380} fill="none" stroke="#5a3418" strokeWidth={16} />
        ))}
      </g>
    );
  if (place === "palace")
    return (
      <g>
        <path d="M-420,0 V-1250 Q-420,-1650 0,-1650 Q420,-1650 420,-1250 V0 Z" fill="#fff8de" {...L18} />
        <circle cy={-900} r={900} fill="url(#tn-glow)" opacity={0.8} />
        <path d="M0,-1650 V0 M-420,-620 H420" stroke="#c9b892" strokeWidth={22} />
      </g>
    );
  if (place === "archive")
    return (
      <g>
        <path d="M-330,0 V-1250 Q-330,-1560 0,-1560 Q330,-1560 330,-1250 V0 Z" fill="#ffd48a" {...L18} />
        <circle cy={-800} r={1100} fill="url(#tn-glow)" opacity={0.75} style={screen} />
        <path d="M0,-1560 V0 M-330,-500 H330 M-330,-1000 H330" stroke="#5f4028" strokeWidth={24} />
      </g>
    );
  if (place === "room")
    return (
      <g>
        {Array.from({ length: 13 }, (_, n) => (
          <rect key={n} x={-740 + n * 118} y={-1080} width={44} height={720} fill="#fff" opacity={0.05} />
        ))}
        <rect x={-760} y={-330} width={1520} height={330} fill="#4a3527" {...line} />
        <rect x={150} y={-900} width={360} height={470} fill="#1c2a66" {...line} strokeWidth={16} />
        <circle cx={410} cy={-780} r={52} fill="#fdf6d8" />
        <circle cx={410} cy={-780} r={190} fill="url(#tn-glow)" opacity={0.5} />
        <path d="M330,-900 V-430 M150,-665 H510" stroke="#2f2118" strokeWidth={16} />
        <path d="M110,-930 Q190,-700 120,-400 L70,-400 V-930 Z M550,-930 Q470,-700 540,-400 L590,-400 V-930 Z" fill="#8a3f3a" {...line} />
        <rect x={-680} y={-820} width={400} height={820} fill="#6a4326" {...line} />
        {[0, 1, 2, 3].map((r) => (
          <g key={r}>
            <rect x={-656} y={-796 + r * 196} width={352} height={172} fill="#25160d" />
            {Array.from({ length: 9 }, (_, b) => {
              const k = rnd(r * 13 + b, 4);
              return <rect key={b} x={-648 + b * 38} y={-796 + r * 196 + 40 - k * 30} width={32} height={132 + k * 30} fill={BOOKS[Math.floor(k * 70) % 7]} stroke={INK} strokeWidth={4} />;
            })}
          </g>
        ))}
        <rect x={-170} y={-860} width={230} height={290} fill="#c9a04a" {...line} />
        <rect x={-146} y={-836} width={182} height={242} fill="#5f7f9a" />
        <path d="M-146,-650 l60,-80 l50,50 l40,-60 l32,90 v56 h-182 Z" fill="#3f5a4a" />
      </g>
    );
  return (
    <g>
      {place === "factory" ? <circle cy={-420} r={900} fill="url(#tn-glow)" opacity={0.6 * lit(f, 3)} style={screen} /> : null}
      {place === "prison" ? (
        <g>
          <path d="M-300,-900 V-1500 Q-300,-1750 0,-1750 Q300,-1750 300,-1500 V-900 Z" fill="#dfeaff" {...L18} />
          {[-180, -60, 60, 180].map((x) => (
            <rect key={x} x={x - 12} y={-1720} width={24} height={820} fill="#22242c" />
          ))}
        </g>
      ) : null}
      <rect x={-240} y={-760} width={480} height={760} fill={place === "factory" ? "#ff9a3a" : tone(c.low, -0.25)} {...L18} />
      <rect x={-10} y={-760} width={20} height={760} fill={INK} opacity={0.6} />
      {place === "office" || place === "station" ? (
        <g>
          <circle cy={-980} r={110} fill="#f4efe0" {...L18} />
          <path d="M0,-980 V-1050 M0,-980 H52" stroke={INK} strokeWidth={16} />
        </g>
      ) : null}
    </g>
  );
};

const Lamp: React.FC<{ place: ToonPlace; l: NonNullable<Hall["lamps"]>; Hc: number; f: number; i: number }> = ({ place, l, Hc, f, i }) => {
  const g = lit(f, i);
  const len = Hc - l.h;
  return (
    <g transform={`rotate(${Math.sin(f / 26 + i) * 1.6},0,${-len})`}>
      <line x1={0} y1={-len} x2={0} y2={-70} stroke={INK} strokeWidth={8} />
      <circle r={l.kind === "chandelier" ? 430 : 330} fill="url(#tn-glow)" opacity={0.3 * g} style={screen} />
      {l.kind === "chandelier" ? (
        <g>
          <ellipse rx={210} ry={34} fill="none" stroke={INK} strokeWidth={26} />
          <ellipse rx={210} ry={34} fill="none" stroke="#c99a45" strokeWidth={15} />
          <path d="M0,-90 L-206,-4 M0,-90 L206,-4 M0,-90 V34" stroke="#8a6428" strokeWidth={8} fill="none" />
          {[-205, -125, 0, 125, 205].map((x, n) => (
            <g key={x} transform={`translate(${x},${n === 2 ? 30 : Math.abs(x) > 200 ? -4 : 24})`}>
              <rect x={-9} y={-46} width={18} height={40} fill="#fff6dc" stroke={INK} strokeWidth={4} />
              <path d="M0,-88 q17,24 0,42 q-17,-18 0,-42 Z" fill="#ffd76a" />
              <circle cy={-62} r={60} fill="url(#tn-glow)" opacity={0.75 * g} style={screen} />
            </g>
          ))}
        </g>
      ) : (
        <g>
          <polygon points="-70,20 70,20 330,900 -330,900" fill="url(#tn-cone)" opacity={0.17 * g} style={screen} />
          <path d="M-96,16 Q-84,-76 0,-80 Q84,-76 96,16 Z" fill={place === "hospital" ? "#f4fffc" : "#3f6a5a"} {...line} />
          <path d="M-96,16 Q-84,-76 0,-80 Q84,-76 96,16 Z" fill="url(#tn-shL)" />
          <ellipse cy={18} rx={80} ry={14} fill={l.color} />
          <circle cy={30} r={130} fill="url(#tn-glow)" opacity={0.7 * g} style={screen} />
        </g>
      )}
    </g>
  );
};

/** 양옆에 줄지어 놓이는 물건(침대·책상·기계·탁자) */
const Furniture: React.FC<{ place: ToonPlace; i: number; sg: number; f: number }> = ({ place, i, sg, f }) => {
  if (place === "hospital")
    return (
      <g transform={`scale(${-sg},1)`}>
        <ellipse cy={4} rx={230} ry={16} fill="#000" opacity={0.25} />
        <path d="M-190,0 V-300 M-190,-280 H-176 M200,0 V-170" stroke="#5f7f86" strokeWidth={16} strokeLinecap="round" />
        <rect x={-196} y={-150} width={400} height={64} rx={16} fill="#f8fdff" {...line} />
        <path d="M-60,-156 H204 V-60 Q100,-44 -60,-62 Z" fill={["#8fc0d8", "#a9cfa0", "#d8b9c8"][i % 3]} {...line} />
        <rect x={-184} y={-190} width={112} height={48} rx={20} fill="#fff" {...line} strokeWidth={5} />
      </g>
    );
  if (place === "office")
    return (
      <g>
        <ellipse cy={4} rx={260} ry={18} fill="#000" opacity={0.3} />
        <rect x={-220} y={-190} width={440} height={190} fill="#6f4a2c" {...line} />
        <rect x={-220} y={-190} width={440} height={190} fill="url(#tn-down)" />
        {[-160, -90].map((y) => (
          <rect key={y} x={60} y={y} width={130} height={60} fill="#835a36" stroke={INK} strokeWidth={4} />
        ))}
        <rect x={-245} y={-216} width={490} height={28} fill="#a8743f" {...line} />
        {Array.from({ length: 4 }, (_, n) => (
          <rect key={n} x={-190 + n * 4} y={-232 - n * 15} width={120} height={14} fill={["#f4efe0", "#d9b36c", "#f4efe0", "#8fa8c4"][n]} stroke={INK} strokeWidth={3} />
        ))}
        <path d="M110,-216 v-60 l-44,-40" fill="none" stroke={INK} strokeWidth={9} />
        <path d="M32,-296 l60,-46 l26,40 Z" fill="#3f6a5a" stroke={INK} strokeWidth={5} />
        <circle cx={60} cy={-280} r={110} fill="url(#tn-glow)" opacity={0.5} style={screen} />
      </g>
    );
  if (place === "factory") {
    const rot = f * 1.6 * (sg * (i % 4 === 1 ? 1 : -1));
    return (
      <g>
        <ellipse cy={6} rx={330} ry={22} fill="#000" opacity={0.4} />
        <rect x={-250} y={-330} width={500} height={330} fill="#4b515e" {...line} />
        <rect x={-250} y={-330} width={500} height={330} fill="url(#tn-down)" />
        <rect x={-210} y={-190} width={150} height={120} fill="#ff8a2a" {...line} opacity={lit(f, i)} />
        <circle cx={-135} cy={-130} r={230} fill="url(#tn-glow)" opacity={0.45 * lit(f, i)} style={screen} />
        <g transform={`translate(70,-470) rotate(${rot})`}>
          <Gear r={200} n={12} col="#8d95a4" />
        </g>
        <g transform={`translate(-190,-620) rotate(${-rot * 1.55 + 8})`}>
          <Gear r={128} n={9} col="#b58a4a" />
        </g>
      </g>
    );
  }
  if (place === "station")
    return (
      <g>
        <ellipse cy={4} rx={260} ry={16} fill="#000" opacity={0.28} />
        <path d="M-200,-110 V0 M200,-110 V0 M-214,0 H-186 M186,0 H214" stroke={INK} strokeWidth={22} strokeLinecap="round" />
        {[-165, -55, 55, 165].map((x) => (
          <g key={x}>
            <rect x={x - 50} y={-250} width={100} height={130} rx={18} fill={["#3f74a8", "#c9783a"][i % 2]} {...line} />
            <rect x={x - 52} y={-132} width={104} height={32} rx={12} fill={tone(["#3f74a8", "#c9783a"][i % 2], -0.2)} {...line} />
          </g>
        ))}
      </g>
    );
  const day = place === "hall";
  return (
    <g>
      <ellipse cy={4} rx={270} ry={18} fill="#000" opacity={0.35} />
      <path d="M-190,-170 l-14,170 M190,-170 l14,170" stroke={INK} strokeWidth={34} />
      <path d="M-190,-170 l-14,170 M190,-170 l14,170" stroke="#5f3b20" strokeWidth={22} />
      <rect x={-250} y={-200} width={500} height={34} rx={5} fill={day ? "#a8703c" : "#6b4a3c"} {...line} />
      <rect x={-244} y={-198} width={488} height={9} fill="#fff" opacity={0.2} />
      {[-170, -30, 120].map((x, n) => (
        <g key={x} transform={`translate(${x + (n % 2) * 18},-200)`}>
          <rect x={-20} y={-62} width={40} height={62} rx={6} fill={day ? "#e9a93a" : "#8a7a6a"} stroke={INK} strokeWidth={5} />
          <path d="M20,-50 h16 v34 h-16" fill="none" stroke={INK} strokeWidth={6} />
          {day ? <path d="M-24,-58 q0,-22 16,-18 q8,-14 20,0 q14,0 12,18 Z" fill="#fffaf0" stroke={INK} strokeWidth={4} /> : null}
        </g>
      ))}
    </g>
  );
};
const FURN_X: Partial<Record<ToonPlace, number>> = { station: 540, hospital: 670, office: 640, factory: 820, hall: 430, "hall-night": 430 };

export const buildHall = (place: ToonPlace, f: number, cam: Cam): SetOut | undefined => {
  const c = HALLS[place];
  if (!c) return undefined;
  const items: SetItem[] = [];
  const Z0 = -0.58 + cz(cam);
  const edges: number[] = [];
  for (let z = c.zf; z > Z0; z -= c.dz) edges.push(z);
  edges.push(Z0);
  const fogT = (z: number) => Math.max(0, Math.min(0.62, ((z - cz(cam)) / (c.zf + 0.6)) * 0.62));
  const q = (wx: number, h0: number, h1: number, za: number, zb: number) => pts([P3(wx, h0, za, cam), P3(wx, h1, za, cam), P3(wx, h1, zb, cam), P3(wx, h0, zb, cam)]);
  const arch = (wx: number, h0: number, h1: number, za: number, zb: number) =>
    pts([P3(wx, h0, za, cam), ...Array.from({ length: 9 }, (_, k) => P3(wx, h1 - 190 + Math.sin((k / 8) * Math.PI) * 190, lerp(za, zb, k / 8), cam)), P3(wx, h0, zb, cam)]);
  const [ex0, ey0] = P3(-c.R, c.Hc, c.zf, cam);
  const [ex1, ey1] = P3(c.R, 0, c.zf, cam);
  const walls: React.ReactNode[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const zb = edges[i]; // 먼 쪽
    const za = edges[i + 1]; // 가까운 쪽
    const m = (za + zb) / 2;
    const t = fogT(m);
    const s = sOf(m - cz(cam));
    const u = (k: number) => lerp(za, zb, k);
    for (const sg of [-1, 1]) {
      const wx = sg * c.R;
      const shade = sg < 0 ? 0 : -0.16;
      const wall = mix(c.wall, c.fog, t);
      const low = mix(c.low, c.fog, t * 0.8);
      const k = `${i}${sg}`;
      walls.push(
        <g key={k}>
          <polygon points={q(wx, 0, c.Hc, za, zb)} fill={tone(wall, shade)} />
          {place === "archive" || place === "prison" ? null : (
            <g>
              <polygon points={q(wx, 0, 420, za, zb)} fill={tone(low, shade)} stroke={INK} strokeWidth={SW(6, s)} />
              <polygon points={q(wx, 90, 340, u(0.08), u(0.92))} fill="none" stroke={tone(low, 0.22)} strokeWidth={SW(7, s)} opacity={0.6} />
              <polygon points={q(wx, 420, 452, za, zb)} fill={tone(low, 0.22)} />
              <polygon points={q(wx, c.Hc - 120, c.Hc - 60, za, zb)} fill={tone(wall, -0.3)} />
            </g>
          )}
          {c.win ? (
            <g>
              <polygon points={arch(wx, c.win.h0 - 24, c.win.h1 + 30, u(0.14), u(0.86))} fill={tone(wall, -0.36)} stroke={INK} strokeWidth={SW(6, s)} />
              <polygon points={arch(wx, c.win.h0, c.win.h1, u(0.2), u(0.8))} fill={c.win.glass} />
              {[0.4, 0.6].map((r) => {
                const a = P3(wx, c.win!.h0, u(r), cam);
                const b = P3(wx, c.win!.h1 - 20, u(r), cam);
                return <line key={r} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={tone(wall, -0.55)} strokeWidth={SW(12, s)} />;
              })}
              {[0.35, 0.68].map((r) => {
                const hh = lerp(c.win!.h0, c.win!.h1, r);
                const a = P3(wx, hh, u(0.2), cam);
                const b = P3(wx, hh, u(0.8), cam);
                return <line key={r} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={tone(wall, -0.55)} strokeWidth={SW(12, s)} />;
              })}
            </g>
          ) : null}
          {place === "archive" ? (
            <g>
              {Array.from({ length: 8 }, (_, r) => {
                const h0 = 40 + r * 262;
                return (
                  <g key={r}>
                    <polygon points={q(wx, h0, h0 + 240, u(0.05), u(0.95))} fill={mix("#1f130c", c.fog, t * 0.5)} />
                    {Array.from({ length: 9 }, (_, b) => {
                      const r1 = rnd(i * 91 + r * 17 + b, 5 + sg);
                      if (r1 < 0.08) return null;
                      return <polygon key={b} points={q(wx - sg * 6, h0 + 6, h0 + 130 + r1 * 90, u(0.07 + b * 0.097), u(0.153 + b * 0.097))} fill={mix(BOOKS[Math.floor(r1 * 97) % 7], c.fog, t * 0.7)} stroke={INK} strokeWidth={SW(3, s)} />;
                    })}
                    <polygon points={q(wx - sg * 10, h0 - 18, h0 + 4, za, zb)} fill={mix("#8a5f38", c.fog, t)} />
                  </g>
                );
              })}
              <polygon points={q(wx - sg * 12, 0, c.Hc, za, u(0.05))} fill={mix("#7a5230", c.fog, t)} stroke={INK} strokeWidth={SW(4, s)} />
            </g>
          ) : null}
          {place === "prison"
            ? [0, 1, 2].map((r) => {
                const h0 = 30 + r * 640;
                const ix = wx - sg * 170;
                return (
                  <g key={r}>
                    <polygon points={q(wx, h0, h0 + 470, u(0.14), u(0.86))} fill="#0d0f15" stroke={INK} strokeWidth={SW(6, s)} />
                    {rnd(i * 7 + r, 9 + sg) > 0.55 ? <polygon points={q(wx, h0 + 300, h0 + 400, u(0.4), u(0.6))} fill="#ffe2a0" opacity={0.5} /> : null}
                    {Array.from({ length: 7 }, (_, b) => {
                      const a = P3(wx, h0, u(0.18 + b * 0.107), cam);
                      const e = P3(wx, h0 + 470, u(0.18 + b * 0.107), cam);
                      return <line key={b} x1={a[0]} y1={a[1]} x2={e[0]} y2={e[1]} stroke={mix("#a3abb9", c.fog, t)} strokeWidth={SW(12, s)} />;
                    })}
                    {/* 위층 복도와 난간 */}
                    {r ? (
                      <g>
                        <polygon points={pts([P3(wx, h0 - 30, za, cam), P3(ix, h0 - 30, za, cam), P3(ix, h0 - 30, zb, cam), P3(wx, h0 - 30, zb, cam)])} fill={mix("#2c3038", c.fog, t * 0.6)} />
                        <polygon points={q(ix, h0 - 60, h0 - 28, za, zb)} fill={mix("#7d8594", c.fog, t)} stroke={INK} strokeWidth={SW(4, s)} />
                        {[90, 170].map((v) => (
                          <polygon key={v} points={q(ix, h0 + v, h0 + v + 14, za, zb)} fill={mix("#a3abb9", c.fog, t)} />
                        ))}
                      </g>
                    ) : null}
                  </g>
                );
              })
            : null}
          {place === "factory"
            ? [640, 760].map((h0, n) => <polygon key={n} points={q(wx - sg * 60, h0, h0 + 62, za, zb)} fill={mix(n ? "#a8583a" : "#7d8594", c.fog, t)} stroke={INK} strokeWidth={SW(5, s)} />)
            : null}
        </g>,
      );
      // 창문 빛줄기: 벽에서 바닥으로
      if (c.win && c.win.o > 0 && za - cz(cam) > -0.3) {
        const on = sg < 0 ? 1 : place === "hall-night" ? 0.2 : 0.35;
        const shaft = pts([P3(wx, c.win.h1 - 100, m - 0.12, cam), P3(wx, c.win.h0, m + 0.12, cam), P3(wx - sg * 1000, 0, m + 0.18, cam), P3(wx - sg * 640, 0, m - 0.2, cam)]);
        items.push({ z: m, el: <polygon key={`sh${k}`} points={shaft} fill={c.win.shaft} opacity={c.win.o * on * (0.9 + 0.1 * Math.sin(f / 23 + i))} filter="url(#tn-b18)" style={screen} /> });
      }
      // 기둥
      if (c.pillar && !near(zb, cam)) {
        const p = c.pillar;
        const col = mix(p.color, c.fog, fogT(zb));
        const brace = `M${-sg * p.w * 0.5},${-c.Hc + 420} L${-sg * 330},${-c.Hc + 120}`;
        items.push({
          z: zb,
          el: (
            <At key={`p${k}`} wx={sg * p.wx} z={zb} cam={cam}>
              <ellipse cy={4} rx={p.w * 1.1} ry={18} fill="#000" opacity={0.35} />
              {c.beams && !p.stone ? <path d={brace} stroke={INK} strokeWidth={54} /> : null}
              {c.beams && !p.stone ? <path d={brace} stroke={col} strokeWidth={42} /> : null}
              <rect x={-p.w / 2} y={-c.Hc} width={p.w} height={c.Hc} fill={col} stroke={INK} strokeWidth={7} />
              <rect x={-p.w / 2} y={-c.Hc} width={p.w} height={c.Hc} fill="url(#tn-shL)" />
              {p.stone ? [-0.25, 0, 0.25].map((v) => <rect key={v} x={p.w * v - 4} y={-c.Hc + 190} width={8} height={c.Hc - 300} fill="#000" opacity={0.13} />) : null}
              <rect x={-p.w * 0.72} y={-96} width={p.w * 1.44} height={96} fill={col} stroke={INK} strokeWidth={7} />
              <rect x={-p.w * 0.72} y={-96} width={p.w * 1.44} height={96} fill="url(#tn-shL)" />
              <path d={`M${-p.w * 0.5},${-c.Hc + 190} L${-p.w * 0.95},${-c.Hc + 110} H${p.w * 0.95} L${p.w * 0.5},${-c.Hc + 190} Z`} fill={col} stroke={INK} strokeWidth={7} />
            </At>
          ),
        });
      }
      const fx = FURN_X[place];
      if (fx && !near(m - 0.1, cam) && i < edges.length - 2 && (place !== "factory" || i % 2 === 1))
        items.push({
          z: m + 0.02,
          el: (
            <At key={`fu${k}`} wx={sg * fx} z={m} cam={cam}>
              <Furniture place={place} i={i} sg={sg} f={f} />
            </At>
          ),
        });
    }
    // 천장 칸·들보
    walls.push(<polygon key={`c${i}`} points={pts([P3(-c.R, c.Hc, za, cam), P3(c.R, c.Hc, za, cam), P3(c.R, c.Hc, zb, cam), P3(-c.R, c.Hc, zb, cam)])} fill={mix(c.ceil, c.fog, t * 0.8)} />);
    if (c.beams) {
      const b0 = P3(-c.R, c.Hc, zb, cam);
      const b1 = P3(c.R, c.Hc - 130, zb, cam);
      walls.push(<rect key={`b${i}`} x={b0[0]} y={b0[1]} width={b1[0] - b0[0]} height={b1[1] - b0[1]} fill={mix(c.ceil, c.fog, t * 0.45)} stroke={INK} strokeWidth={SW(6, sOf(zb - cz(cam)))} />);
    }
    if (c.lamps && i % c.lamps.every === 0 && zb - 0.2 - cz(cam) > 0.1) {
      const l = c.lamps;
      items.push({
        z: zb - 0.19,
        el: (
          <At key={`l${i}`} wx={place === "room" ? -250 : 0} z={zb - 0.2} h={l.h} cam={cam}>
            <Lamp place={place} l={l} Hc={c.Hc} f={f} i={i} />
          </At>
        ),
      });
    }
  }
  const floorFar = ey1;
  const strip = (a: number, b: number, fill: string) => <polygon points={pts([P3(a, 0, c.zf, cam), P3(b, 0, c.zf, cam), P3(b, 0, Z0, cam), P3(a, 0, Z0, cam)])} fill={fill} />;
  return {
    base: (
      <g>
        <defs>
          <linearGradient id={`ts-fl-${place}`} gradientUnits="userSpaceOnUse" x1="0" y1={floorFar} x2="0" y2={H}>
            <stop offset="0" stopColor={mix(c.floor, c.fog, 0.5)} />
            <stop offset="0.35" stopColor={c.floor} />
            <stop offset="1" stopColor={tone(c.floor, -0.66)} />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill={tone(c.floor, -0.5)} />
        <rect x={ex0} y={ey0} width={ex1 - ex0} height={ey1 - ey0} fill={mix(c.wall, c.fog, 0.5)} />
        <rect x={ex0} y={ey0} width={ex1 - ex0} height={ey1 - ey0} fill="url(#tn-down)" opacity={0.6} />
        <At wx={0} z={c.zf} cam={cam}>
          <EndWall place={place} c={c} f={f} />
        </At>
        <polygon points={pts([P3(-c.R, 0, c.zf, cam), P3(c.R, 0, c.zf, cam), [W + 900, H], [-900, H]])} fill={`url(#ts-fl-${place})`} />
        {/* 바닥 줄: 소실점으로 모임 */}
        {Array.from({ length: 19 }, (_, j) => {
          const a = P3((j - 9) * (c.R / 9), 0, c.zf, cam);
          const b = P3((j - 9) * (c.R / 9), 0, Z0, cam);
          return <line key={j} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#000" strokeWidth={3.5} opacity={0.28} />;
        })}
        {c.tiles
          ? edges.flatMap((z) => [z, z - c.dz / 2]).map((v, j) => <line key={j} x1={P3(-c.R, 0, v, cam)[0]} x2={P3(c.R, 0, v, cam)[0]} y1={P3(0, 0, v, cam)[1]} y2={P3(0, 0, v, cam)[1]} stroke="#000" strokeWidth={3} opacity={0.2} />)
          : null}
        {place === "palace" ? (
          <g>
            {strip(-230, 230, "#9a2f34")}
            {strip(-205, -185, "#f2c96a")}
            {strip(185, 205, "#f2c96a")}
          </g>
        ) : null}
        {place === "room" ? <polygon points={pts([P3(-420, 0, 1.1, cam), P3(420, 0, 1.1, cam), P3(420, 0, -0.05, cam), P3(-420, 0, -0.05, cam)])} fill="#8a3f3a" stroke="#e0b868" strokeWidth={10} /> : null}
        {walls}
      </g>
    ),
    items,
  };
};

/** 동굴·지하: 바위 고리가 겹겹이 멀어지고 끝에서 빛이 들어온다 */
export const buildCave = (f: number, cam: Cam): SetOut => {
  const items: SetItem[] = [];
  for (let i = 0; i < 7; i++) {
    const z = -0.3 + i * 0.58;
    if (z - cz(cam) < -0.5) continue;
    const s = sOf(z - cz(cam));
    const col = mix("#2a1e22", "#e0a05a", Math.min(1, Math.max(0, (z - cz(cam)) / 3.6)) * 0.62);
    const inner = Array.from({ length: 27 }, (_, k) => {
      const a = Math.PI + (k / 26) * Math.PI;
      const r = 1 + (rnd(i * 31 + k, 3) - 0.5) * 0.24;
      return P3(Math.cos(a) * 900 * r, -Math.sin(a) * 1500 * r + 10, z, cam);
    });
    // 바위 고리는 바닥에서 끝난다(아래로는 바닥이 보이게)
    const fy = P3(0, 0, z, cam)[1] + 8 * s;
    const d = `M-900,${fy} V-900 H${W + 900} V${fy} L${inner[26][0].toFixed(0)},${fy} ${[...inner].reverse().map((p) => `L${p[0].toFixed(0)},${Math.min(fy, p[1]).toFixed(0)}`).join(" ")} Z`;
    items.push({
      z,
      el: (
        <g key={`rg${i}`}>
          <path d={d} fill={col} stroke={INK} strokeWidth={SW(12, s)} />
          {[6, 10, 15, 20].map((k) => {
            const p = inner[k + (i % 3) - 1];
            const l = (160 + rnd(i * 5 + k, 8) * 260) * s;
            return <path key={k} d={`M${p[0] - 42 * s},${p[1] - 20 * s} L${p[0] + 4 * s},${p[1] + l} L${p[0] + 46 * s},${p[1] - 20 * s} Z`} fill={col} stroke={INK} strokeWidth={SW(8, s)} />;
          })}
        </g>
      ),
    });
  }
  const floor = P3(0, 0, 4, cam)[1];
  return {
    base: (
      <g>
        <rect width={W} height={H} fill="#ffdb95" />
        <circle cx={VPX} cy={HZ - 60} r={520} fill="#fff6d8" opacity={0.8} />
        <rect y={floor} width={W} height={H - floor} fill="#6b4a38" />
        <rect y={floor} width={W} height={H - floor} fill="url(#tn-down)" />
        {Array.from({ length: 40 }, (_, i) => {
          const z = -0.4 + rnd(i, 3) * 3.6;
          const [x, y] = P3((rnd(i, 4) - 0.5) * 1900, 0, z, cam);
          const s = sOf(z - cz(cam));
          return <ellipse key={i} cx={x} cy={y} rx={60 * s} ry={13 * s} fill={i % 2 ? "#3a2724" : "#9a6f4a"} opacity={0.6} />;
        })}
        {[-320, 0, 300].map((x, i) => (
          <polygon key={i} points={pts([[VPX + x * 0.4 - 30, 400], [VPX + x * 0.4 + 50, 400], [VPX + x * 2 + 180, H], [VPX + x * 2 - 160, H]])} fill="#fff0c0" opacity={0.1 + 0.03 * Math.sin(f / 19 + i)} style={screen} />
        ))}
      </g>
    ),
    items,
  };
};
