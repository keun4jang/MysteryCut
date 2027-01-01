/** 만화 장면이 같이 쓰는 계산·빛·음영(Toon.tsx 에서 나눔) */
import React from "react";
import { Easing } from "remotion";
import type { ToonPlace } from "../lib/toonSpec.js";

export const TORSO = "M-46,10 L-54,-112 Q-54,-144 -24,-144 L24,-144 Q54,-144 54,-112 L46,10 Q0,26 -46,10 Z";
export const INK = "#12121a";
export const W = 1080;
export const H = 1920;
export const HZ = 800; // 지평선(=카메라 눈높이)
export const VPX = 540; // 소실점 가로
export const NEAR = 350; // z=0 인물 발이 지평선에서 내려온 거리

/** 깊이 z 의 크기 배율·발 높이(한 점 원근) */
export const sOf = (z: number) => 1 / (1 + 1.2 * Math.max(-0.6, z));
export const yOf = (z: number) => HZ + NEAR * sOf(z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
export const ease = Easing.bezier(0.3, 0, 0.2, 1);
/** 결정적 난수(프레임마다 같은 값) */
export const rnd = (i: number, k = 1) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** 색 밝게(+)/어둡게(-) */
export const tone = (hex: string, amt: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

export interface Cam {
  x: number;
  /** 앞뒤 이동(양수 = 앞으로 들어감). 새 큰 장소에서만 쓴다 */
  z?: number;
}
export interface Light {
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
export const LIGHTS: Record<ToonPlace, Light> = {
  hall: { key: "left", rim: "#ffe0a0", fog: "#c99a5a", shadow: 0.4, shadowLen: 0.4, grade: ["rgba(50,20,0,0.16)", "rgba(255,180,80,0.07)"], speck: "#ffe9b0" },
  "hall-night": { key: "left", rim: "#b9d0ff", fog: "#33406e", shadow: 0.5, shadowLen: 0.9, grade: ["rgba(6,10,44,0.22)", "rgba(20,20,70,0.10)"], speck: "#cfe0ff" },
  palace: { key: "left", rim: "#fff6d0", fog: "#e6d8b0", shadow: 0.3, shadowLen: 0.5, grade: ["rgba(70,40,10,0.12)", "rgba(255,230,170,0.05)"], speck: "#fffbe6" },
  archive: { key: "right", rim: "#ffd48a", fog: "#8a5f38", shadow: 0.5, shadowLen: 0.5, grade: ["rgba(20,8,0,0.22)", "rgba(255,170,70,0.06)"], speck: "#ffe2a0" },
  factory: { key: "right", rim: "#ffb46a", fog: "#8a5a48", shadow: 0.5, shadowLen: 0.6, grade: ["rgba(20,8,10,0.2)", "rgba(255,120,40,0.08)"], speck: "#ffb46a" },
  station: { key: "left", rim: "#f2f8ff", fog: "#b9cfe2", shadow: 0.34, shadowLen: 0.6, grade: ["rgba(20,40,80,0.10)", "rgba(220,235,255,0.04)"], speck: "#ffffff" },
  "airfield-day": { key: "left", rim: "#fff6d0", fog: "#d9ecff", shadow: 0.3, shadowLen: 0.5, bloom: { x: 230, y: 260, r: 420, color: "#fffbe0", par: 0.03 }, grade: ["rgba(40,90,160,0.06)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "airfield-night": { key: "right", rim: "#a9c8ff", fog: "#4a5a96", shadow: 0.46, shadowLen: 0.7, bloom: { x: 820, y: 260, r: 380, color: "#cfe0ff", par: 0.03 }, grade: ["rgba(8,12,50,0.16)", "rgba(10,10,40,0.08)"], speck: "#dfe9ff" },
  cave: { key: "right", rim: "#ffe0a0", fog: "#b0804a", shadow: 0.5, shadowLen: 1.2, grade: ["rgba(20,8,10,0.2)", "rgba(255,190,90,0.08)"], speck: "#ffe9b0" },
  "plaza-day": { key: "left", rim: "#fff6d0", fog: "#cfdce6", shadow: 0.3, shadowLen: 0.5, grade: ["rgba(40,90,160,0.06)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "plaza-night": { key: "left", rim: "#ffcf8a", fog: "#3f4f8a", shadow: 0.5, shadowLen: 0.7, grade: ["rgba(12,14,50,0.14)", "rgba(30,14,10,0.08)"], speck: "#ffe9c4" },
  "aerial-day": { key: "right", rim: "#fff6d0", fog: "#d9ecff", shadow: 0.3, shadowLen: 0.5, grade: ["rgba(40,90,160,0.06)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "aerial-night": { key: "right", rim: "#a9c8ff", fog: "#3f4f96", shadow: 0.4, shadowLen: 0.5, grade: ["rgba(10,16,60,0.12)", "rgba(20,10,40,0.06)"], speck: "#dfe9ff" },
  "camp-night": { key: "right", rim: "#c9d6f0", fog: "#4a5578", shadow: 0.5, shadowLen: 0.7, grade: ["rgba(8,12,40,0.2)", "rgba(10,10,30,0.10)"], speck: "#dfe6f2" },
  "border-night": { key: "right", rim: "#ffd9a0", fog: "#4a5a96", shadow: 0.46, shadowLen: 0.7, grade: ["rgba(8,12,50,0.16)", "rgba(10,10,40,0.08)"], speck: "#dfe9ff" },
  "ruins-day": { key: "left", rim: "#fff0c0", fog: "#f2dcae", shadow: 0.34, shadowLen: 0.9, bloom: { x: 230, y: 240, r: 460, color: "#fff6d0", par: 0.03 }, grade: ["rgba(60,90,160,0.06)", "rgba(255,200,120,0.08)"], speck: "#fff6d8" },
  "rail-night": { key: "right", rim: "#a9c8ff", fog: "#5a6fb5", shadow: 0.42, shadowLen: 0.5, bloom: { x: 820, y: 330, r: 420, color: "#cfe0ff", par: 0.03 }, grade: ["rgba(10,16,60,0.16)", "rgba(20,10,40,0.10)"], speck: "#dfe9ff" },
  "street-night": { key: "left", rim: "#ffcf8a", fog: "#4b4f86", shadow: 0.5, shadowLen: 0.7, bloom: { x: 250, y: 470, r: 380, color: "#ffd9a0", par: 0.4 }, grade: ["rgba(12,14,50,0.14)", "rgba(30,14,10,0.10)"], speck: "#ffe9c4" },
  "farm-dusk": { key: "left", rim: "#ffb46a", fog: "#f2a070", shadow: 0.4, shadowLen: 1.6, bloom: { x: 230, y: 760, r: 520, color: "#ffc27a", par: 0.03 }, grade: ["rgba(60,20,70,0.14)", "rgba(255,140,60,0.10)"], speck: "#ffe0b0" },
  "field-day": { key: "left", rim: "#fff6d0", fog: "#d9f1ff", shadow: 0.3, shadowLen: 0.4, bloom: { x: 220, y: 300, r: 460, color: "#fffbe0", par: 0.03 }, grade: ["rgba(40,90,160,0.08)", "rgba(255,240,200,0.06)"], speck: "#ffffff" },
  room: { key: "left", rim: "#ffd98a", fog: "#3a4666", shadow: 0.45, shadowLen: 0.5, bloom: { x: 330, y: 520, r: 430, color: "#ffe2a0", par: 0.5 }, grade: ["rgba(10,14,40,0.14)", "rgba(40,20,0,0.08)"], speck: "#ffeec4" },
  "city-day": { key: "left", rim: "#fff6d0", fog: "#d9ecff", shadow: 0.3, shadowLen: 0.5, bloom: { x: 200, y: 260, r: 420, color: "#fffbe0", par: 0.03 }, grade: ["rgba(40,90,160,0.08)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "forest-night": { key: "right", rim: "#8fb0e0", fog: "#3a5a66", shadow: 0.5, shadowLen: 0.5, bloom: { x: 790, y: 300, r: 360, color: "#bcd8ff", par: 0.03 }, grade: ["rgba(4,20,30,0.26)", "rgba(10,30,20,0.12)"], speck: "#d8ffb0" },
  "snow-mountain": { key: "left", rim: "#ffffff", fog: "#eef4fc", shadow: 0.22, shadowLen: 0.8, bloom: { x: 230, y: 300, r: 460, color: "#ffffff", par: 0.03 }, grade: ["rgba(60,100,170,0.10)", "rgba(255,255,255,0.04)"], speck: "#ffffff" },
  "sea-day": { key: "left", rim: "#fff6d0", fog: "#cfeaff", shadow: 0.3, shadowLen: 0.5, bloom: { x: 240, y: 300, r: 460, color: "#fffbe0", par: 0.03 }, grade: ["rgba(30,90,170,0.08)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "sea-night": { key: "right", rim: "#a9c8ff", fog: "#5a6fb5", shadow: 0.42, shadowLen: 0.5, bloom: { x: 800, y: 320, r: 420, color: "#cfe0ff", par: 0.03 }, grade: ["rgba(10,16,60,0.18)", "rgba(20,10,40,0.10)"], speck: "#dfe9ff" },
  "desert-day": { key: "left", rim: "#fff0c0", fog: "#f7dfb0", shadow: 0.34, shadowLen: 0.9, bloom: { x: 230, y: 280, r: 520, color: "#fff6d0", par: 0.03 }, grade: ["rgba(60,90,160,0.06)", "rgba(255,200,120,0.08)"], speck: "#fff6d8" },
  "mountain-day": { key: "left", rim: "#fff6d0", fog: "#dbe8f0", shadow: 0.32, shadowLen: 0.6, bloom: { x: 230, y: 290, r: 440, color: "#fffbe0", par: 0.03 }, grade: ["rgba(40,80,140,0.08)", "rgba(255,240,200,0.05)"], speck: "#ffffff" },
  "cliff-day": { key: "left", rim: "#fff0c0", fog: "#e6dcc4", shadow: 0.36, shadowLen: 0.7, bloom: { x: 150, y: 330, r: 400, color: "#fff6d0", par: 0.03 }, grade: ["rgba(40,80,140,0.06)", "rgba(255,220,160,0.06)"], speck: "#fff6d8" },
  battlefield: { key: "left", rim: "#ffc07a", fog: "#a88468", shadow: 0.42, shadowLen: 0.9, bloom: { x: 260, y: 620, r: 420, color: "#ffb86a", par: 0.03 }, grade: ["rgba(30,20,40,0.20)", "rgba(255,140,60,0.08)"], speck: "#ffcf8a" },
  office: { key: "right", rim: "#e6f0ff", fog: "#9fb0c4", shadow: 0.34, shadowLen: 0.4, bloom: { x: 540, y: 250, r: 420, color: "#f2f7ff", par: 0.4 }, grade: ["rgba(20,30,60,0.14)", "rgba(200,220,255,0.04)"], speck: "#ffffff" },
  hospital: { key: "right", rim: "#f0fffb", fog: "#b9d6d2", shadow: 0.3, shadowLen: 0.4, bloom: { x: 540, y: 250, r: 440, color: "#f4fffc", par: 0.4 }, grade: ["rgba(10,50,60,0.12)", "rgba(220,255,250,0.04)"], speck: "#ffffff" },
  prison: { key: "left", rim: "#c9d6e6", fog: "#4a5060", shadow: 0.5, shadowLen: 0.5, bloom: { x: 330, y: 520, r: 380, color: "#dfe6f2", par: 0.5 }, grade: ["rgba(6,10,24,0.34)", "rgba(10,14,30,0.12)"], speck: "#dfe6f2" },
  court: { key: "right", rim: "#ffe6b0", fog: "#8a6a4a", shadow: 0.38, shadowLen: 0.7, bloom: { x: 760, y: 500, r: 460, color: "#fff0c8", par: 0.4 }, grade: ["rgba(40,20,10,0.22)", "rgba(255,220,160,0.06)"], speck: "#fff2d0" },
};

export const line = { stroke: INK, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
export const pts = (p: number[][]) => p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");

/** 모든 장면이 같이 쓰는 음영·흐림 정의 */
export const Defs: React.FC = () => (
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
    <linearGradient id="tn-floorshade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#05060c" stopOpacity="0" />
      <stop offset="0.5" stopColor="#05060c" stopOpacity="0.46" />
      <stop offset="1" stopColor="#05060c" stopOpacity="0.82" />
    </linearGradient>
    <radialGradient id="tn-fire">
      <stop offset="0" stopColor="#ffb04a" stopOpacity="0.9" />
      <stop offset="0.4" stopColor="#ff7a2a" stopOpacity="0.34" />
      <stop offset="1" stopColor="#ff5a1a" stopOpacity="0" />
    </radialGradient>
    <linearGradient id="tn-beam" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
      <stop offset="1" stopColor="#cfe0ff" stopOpacity="0" />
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
export const Glow: React.FC<{ x: number; y: number; r: number; color: string; o?: number }> = ({ x, y, r, color, o = 1 }) => (
  <g style={{ mixBlendMode: "screen" }} opacity={o}>
    <circle cx={x} cy={y} r={r} fill={color} opacity={0.5} filter="url(#tn-b40)" />
    <circle cx={x} cy={y} r={r * 0.4} fill={color} opacity={0.55} filter="url(#tn-b18)" />
  </g>
);
