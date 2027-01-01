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

import OBJECTS from "./assets/toonObjects.json";
import { buildSet, outdoorItems } from "./ToonCity.js";
import { cz } from "./ToonHall.js";
import { crowdItems, fxItems, FxOverlay, shakeOf, BOOM_AT } from "./ToonFx.js";
import { isIndoor, isSea, OVERLAY_PROPS, type ToonPlace, type ToonRole, type ToonActor, type ToonPropKind, type ToonProp, type ToonSpec } from "../lib/toonSpec.js";
export type { ToonSpec } from "../lib/toonSpec.js";

import { INK, W, H, HZ, VPX, NEAR, sOf, yOf, lerp, clamp, ease, rnd, tone, LIGHTS, line, pts, Defs, Glow, TORSO, type Cam, type Light } from "./toonBase.js";

/* ───────────────────────── 배경 ───────────────────────── */

const NIGHT_SKY = ["#070b26", "#1a2a6a", "#3b4f9a"];
const DAY_SKY = ["#3f95e0", "#8fd0f5", "#e4f6ff"];
const OUT_PAL: Partial<Record<ToonPlace, { sky: string[]; far: string; mid: string; near: string; ground: string[] }>> = {
  "rail-night": { sky: NIGHT_SKY, far: "#1b2760", mid: "#101a46", near: "#0a1130", ground: ["#2b3566", "#12183a"] },
  "street-night": { sky: NIGHT_SKY, far: "#1b2760", mid: "#101a46", near: "#0a1130", ground: ["#2a2f52", "#141831"] },
  "city-day": { sky: DAY_SKY, far: "#a9cbe4", mid: "#8fb2d0", near: "#7fa0c0", ground: ["#9a9fac", "#5a5e6a"] },
  "farm-dusk": { sky: ["#2a2152", "#b0507a", "#ffae5e"], far: "#8a4a78", mid: "#55305c", near: "#33203f", ground: ["#b0683f", "#4a2c2a"] },
  "field-day": { sky: DAY_SKY, far: "#8fc0dc", mid: "#5e9a78", near: "#3f7d50", ground: ["#a6dc7a", "#4f9a48"] },
  "forest-night": { sky: ["#050a14", "#0f2030", "#1f3a44"], far: "#12303a", mid: "#0a1f26", near: "#06141a", ground: ["#1c4034", "#081a12"] },
  "snow-mountain": { sky: ["#5f8fc8", "#a9c8e8", "#eaf3fb"], far: "#c9d9ee", mid: "#a9bfdc", near: "#8ea8cc", ground: ["#f6f9fd", "#b9cbe4"] },
  "sea-day": { sky: DAY_SKY, far: "#a9cfe8", mid: "#8fbcd8", near: "#8fbcd8", ground: ["#f0dca8", "#b89a62"] },
  "sea-night": { sky: NIGHT_SKY, far: "#1b2760", mid: "#141e50", near: "#141e50", ground: ["#4a4a66", "#1c1c30"] },
  "desert-day": { sky: ["#3f95e0", "#a9d8f5", "#ffe9c0"], far: "#e0b070", mid: "#d09a58", near: "#b98244", ground: ["#f0c880", "#b9803f"] },
  "mountain-day": { sky: DAY_SKY, far: "#8fa3b8", mid: "#74876f", near: "#5f7350", ground: ["#b3a985", "#6a6248"] },
  "cliff-day": { sky: DAY_SKY, far: "#a9c4d8", mid: "#8fae9a", near: "#7f9a78", ground: ["#cdb68c", "#7a6646"] },
  "camp-night": { sky: ["#060914", "#1c2746", "#46557c"], far: "#1a2340", mid: "#121a30", near: "#0c1224", ground: ["#4a4a58", "#1c1e2c"] },
  "border-night": { sky: NIGHT_SKY, far: "#4a5c96", mid: "#1a2654", near: "#101a3a", ground: ["#4a5578", "#171d3a"] },
  "airfield-day": { sky: DAY_SKY, far: "#9fc0d4", mid: "#7fa890", near: "#6a9a6a", ground: ["#9fcf84", "#4f8a50"] },
  "airfield-night": { sky: NIGHT_SKY, far: "#1b2760", mid: "#141e4c", near: "#0e1638", ground: ["#33406e", "#141a38"] },
  "ruins-day": { sky: ["#3f95e0", "#a9d8f5", "#ffe9c0"], far: "#e0b070", mid: "#d8a868", near: "#c9924e", ground: ["#f0cc8c", "#b9803f"] },
  battlefield: { sky: ["#3a3444", "#8a6258", "#e09a5c"], far: "#7a5e58", mid: "#5a4644", near: "#443436", ground: ["#8a6c52", "#3a2c26"] },
};

const Outdoor: React.FC<{ place: ToonPlace; f: number; cam: Cam; sea?: ToonSpec["sea"] }> = ({ place, f, cam, sea: seaMode }) => {
  const night = place === "rail-night" || place === "street-night" || place === "forest-night" || place === "sea-night" || place === "camp-night" || place === "border-night" || place === "airfield-night";
  const dusk = place === "farm-dusk";
  const urban = place === "street-night" || place === "city-day";
  const sea = isSea(place);
  const P = (OUT_PAL[place] ?? OUT_PAL["field-day"])!;
  const { sky, far, mid, near, ground } = P;
  const trees = place === "rail-night" || place === "farm-dusk" || place === "field-day" || place === "forest-night";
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
          <stop offset="1" stopColor={tone(ground[1].startsWith("#") ? ground[1] : "#222222", -0.6)} />
        </linearGradient>
        <clipPath id="tn-snowcap">
          <rect x={-500} y={0} width={W + 1000} height={HZ - 190} />
        </clipPath>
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
          {place === "street-night" || place === "forest-night" ? null : (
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
            <ellipse cx={cx} cy={cy} rx={190} ry={38} fill={night ? "#8ea0e0" : dusk ? "#ffb0a0" : place === "battlefield" ? "#6a4c50" : "#fff"} />
            <ellipse cx={cx + 70} cy={cy - 26} rx={110} ry={34} fill={night ? "#8ea0e0" : dusk ? "#ffc0a8" : place === "battlefield" ? "#8a605a" : "#fff"} />
          </g>
        );
      })}
      {/* 먼 산 → 가까운 언덕(깊이마다 다르게 움직임) */}
      <path d={hill(11, sea || place === "camp-night" || place === "airfield-day" || place === "airfield-night" ? 70 : place === "snow-mountain" || place === "mountain-day" || place === "border-night" ? 430 : place === "battlefield" ? 120 : 250, HZ + 10, cam.x * 0.06, 150)} fill={far} filter="url(#tn-b3)" />
      {place === "snow-mountain" ? <path d={hill(11, 430, HZ + 10, cam.x * 0.06, 150)} fill="#fff" opacity={0.55} transform="translate(0,-34) scale(1,0.93)" style={{ transformOrigin: `540px ${HZ}px` }} filter="url(#tn-b3)" clipPath="url(#tn-snowcap)" /> : null}
      <rect y={HZ - 200} width={W} height={260} fill={`url(#tn-haze-${place})`} opacity={0.75} />
      {sea ? null : <path d={hill(23, place === "snow-mountain" ? 240 : 150, HZ + 14, cam.x * 0.12, 210)} fill={mid} />}
      {urban ? (
        <Skyline f={f} cam={cam} day={place === "city-day"} />
      ) : !trees ? (
        sea ? null : <path d={hill(37, 46, HZ + 22, cam.x * 0.22, 260)} fill={near} />
      ) : (
        <g>
          {/* 나무 줄 */}
          {Array.from({ length: 13 }, (_, i) => {
            const x = i * 110 - 90 + rnd(i, 5) * 50 - cam.x * 0.2;
            const h = (90 + rnd(i, 6) * 110) * (place === "forest-night" ? 2.6 : 1);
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
      <GroundTex place={place} f={f} cam={cam} sea={seaMode} />
      <Scenery place={place} f={f} cam={cam} />
      <rect y={HZ - 30} width={W} height={150} fill={`url(#tn-haze-${place})`} opacity={0.6} />
    </g>
  );
};

/** 절벽·전쟁터처럼 땅 위에 서 있는 큰 배경 */
const Scenery: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, f, cam }) => {
  if (place === "cliff-day") {
    // 바위벽: 오른쪽은 화면 위까지, 왼쪽은 하늘이 보이게 비스듬히 끝남
    const z = 1.25;
    const s = sOf(z);
    const base = yOf(z);
    const sh = -cam.x * s;
    const top = [[250, base], [262, 640], [300, 560], [318, 400], [380, 330], [410, 190], [520, 150], [640, 90], [800, 110], [960, 40], [1300, 20], [1300, base]];
    const cols = [330, 455, 590, 720, 860, 990, 1110];
    return (
      <g transform={`translate(${sh},0)`}>
        <polygon points={pts([[250, base], [262, 640], [300, 560], [318, 400], [380, 330], [340, 350], [262, 430], [236, 600], [196, 690], [180, base]])} fill="#5d4c3a" {...line} strokeWidth={5} />
        <polygon points={pts(top)} fill="#a98d68" {...line} />
        <polygon points={pts(top)} fill="url(#tn-down)" />
        {/* 세로 바위 결: 밝은 면과 그늘 면 */}
        {cols.map((x, i) => {
          const y0 = 230 + rnd(i, 91) * 130;
          const w = 46 + rnd(i, 92) * 40;
          return (
            <g key={i}>
              <polygon points={pts([[x, y0], [x + w, y0 + 40], [x + w + 14, base], [x - 8, base]])} fill="#6d583f" opacity={0.55} />
              <polygon points={pts([[x - 30, y0 + 24], [x, y0], [x - 8, base], [x - 44, base]])} fill="#d3b88f" opacity={0.6} />
              <path d={`M${x + w * 0.4},${y0 + 120} l${-14},70 l${20},60 l${-16},80`} fill="none" stroke={INK} strokeWidth={4} opacity={0.35} strokeLinecap="round" />
            </g>
          );
        })}
        {/* 가로 턱 */}
        {[0, 1, 2, 3, 4].map((i) => {
          const y = 330 + i * 118;
          const x = 330 + rnd(i, 94) * 480;
          const w = 170 + rnd(i, 95) * 160;
          return (
            <g key={i}>
              <path d={`M${x - 10},${y + 34} L${x + w * 0.12},${y + 6} L${x + w * 0.3},${y + 14} L${x + w * 0.46},${y - 10} L${x + w * 0.7},${y + 4} L${x + w * 0.86},${y - 4} L${x + w + 14},${y + 26} L${x + w * 0.8},${y + 52} L${x + w * 0.62},${y + 40} L${x + w * 0.4},${y + 66} L${x + w * 0.2},${y + 46} Z`} fill="#8a7050" />
              <path d={`M${x - 10},${y + 34} L${x + w * 0.12},${y + 6} L${x + w * 0.3},${y + 14} L${x + w * 0.46},${y - 10} L${x + w * 0.7},${y + 4} L${x + w * 0.86},${y - 4} L${x + w + 14},${y + 26} L${x + w * 0.6},${y + 22} L${x + w * 0.3},${y + 32} Z`} fill="#dcc298" />
            </g>
          );
        })}
        {/* 꼭대기 풀 */}
        {Array.from({ length: 16 }, (_, i) => {
          const x = 420 + i * 54;
          const y = i < 2 ? 185 - i * 20 : i < 5 ? 150 - (i - 2) * 22 : i < 8 ? 104 : 60;
          return <ellipse key={i} cx={x} cy={y} rx={46} ry={17 + rnd(i, 96) * 10} fill={i % 2 ? "#5f8f45" : "#4d7a3a"} stroke={INK} strokeWidth={3} />;
        })}
        {/* 굴러떨어진 바위 */}
        {[270, 420, 700, 930].map((x, i) => (
          <path key={i} d={`M${x - 50},${base + 8} q4,-46 44,-52 q50,4 56,52 Z`} fill="#8c7352" stroke={INK} strokeWidth={4} />
        ))}
        {/* 가끔 떨어지는 돌가루 */}
        {[0, 1, 2].map((i) => {
          const q = ((f + i * 31) % 90) / 90;
          return <circle key={i} cx={470 + i * 210 + q * 12} cy={250 + q * q * (base - 260)} r={5} fill="#d3b88f" opacity={1 - q} />;
        })}
      </g>
    );
  }
  if (place === "battlefield") {
    const smoke = (x: number, i: number) => (
      <g key={i} filter="url(#tn-b18)">
        {Array.from({ length: 7 }, (_, k) => {
          const q = ((f * 0.5 + k * 40) % 280) / 280;
          return <circle key={k} cx={x + Math.sin(q * 4 + i) * 40 + q * 90 - cam.x * 0.14} cy={HZ + 10 - q * 640} r={40 + q * 110} fill="#2a2226" opacity={0.5 * (1 - q)} />;
        })}
      </g>
    );
    return (
      <g>
        {/* 지평선 너머 번쩍임과 연기 */}
        {[180, 520, 900].map((x, i) => {
          const on = Math.max(0, Math.sin(f / 7 + i * 2.4)) ** 6;
          return <circle key={i} cx={x - cam.x * 0.1} cy={HZ + 4} r={130} fill="#ffb04a" opacity={0.2 + 0.55 * on} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />;
        })}
        {[150, 610, 960].map(smoke)}
        {/* 가지만 남은 나무 */}
        {[-760, -300, 420, 980].map((wx, i) => {
          const z = 1.7 - (i % 2) * 0.45;
          const [x, y] = proj(wx, z, cam);
          const s = sOf(z);
          return (
            <g key={i} transform={`translate(${x},${y}) scale(${i % 2 ? s : -s},${s})`} fill="none" stroke="#1d1518" strokeLinecap="round" strokeLinejoin="round">
              <path d="M0,0 L-10,-330 L20,-620" strokeWidth={46} />
              <path d="M-8,-360 L-130,-520 L-150,-610 M6,-470 L120,-600 M-90,-470 L-160,-480" strokeWidth={20} />
            </g>
          );
        })}
        {/* 구덩이 */}
        {[[-420, 0.9], [360, 1.1], [120, 0.55], [-700, 0.5]].map(([wx, z], i) => {
          const [x, y] = proj(wx, z, cam);
          const s = sOf(z);
          return (
            <g key={i}>
              <ellipse cx={x} cy={y} rx={190 * s} ry={30 * s} fill="#1d1518" opacity={0.6} />
              <path d={`M${x - 195 * s},${y} q${195 * s},${-46 * s} ${390 * s},0`} fill="none" stroke="#a5886a" strokeWidth={9 * s} opacity={0.6} strokeLinecap="round" />
            </g>
          );
        })}
        {/* 철조망 */}
        {Array.from({ length: 7 }, (_, i) => {
          const z = 1.0;
          const [x, y] = proj(-1200 + i * 400, z, cam);
          const [x2] = proj(-800 + i * 400, z, cam);
          const s = sOf(z);
          return (
            <g key={i} fill="none" stroke="#1d1518" strokeLinecap="round">
              <path d={`M${x - 50 * s},${y} L${x + 50 * s},${y - 210 * s} M${x + 50 * s},${y} L${x - 50 * s},${y - 210 * s}`} strokeWidth={16 * s} />
              {[90, 160].map((h) => (
                <path key={h} d={`M${x},${y - h * s} ${Array.from({ length: 8 }, (_, k) => `q${(x2 - x) / 32},${(k % 2 ? 18 : -18) * s} ${(x2 - x) / 16},0 q${(x2 - x) / 32},${(k % 2 ? -18 : 18) * s} ${(x2 - x) / 16},0`).join(" ")}`} strokeWidth={5 * s} />
              ))}
            </g>
          );
        })}
      </g>
    );
  }
  return null;
};

/** 도시 밤: 불 켜진 건물 줄 */
const Skyline: React.FC<{ f: number; cam: Cam; day?: boolean }> = ({ f, cam, day }) => (
  <g>
    {[0, 1].map((row) => (
      <g key={row} transform={`translate(${-cam.x * (0.16 + row * 0.14)},0)`} opacity={row ? 1 : 0.75}>
        {Array.from({ length: 9 }, (_, i) => {
          const bw = 120 + rnd(i, 40 + row) * 90;
          const bh = (row ? 170 : 290) + rnd(i, 50 + row) * 190;
          const x = i * 150 - 120 + rnd(i, 60 + row) * 30;
          const base = HZ + 22;
          const col = day ? (row ? "#7f8fa8" : "#a3b2c8") : row ? "#141a3e" : "#1d2656";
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
                  return <rect key={`${r}-${c}`} x={x + 14 + c * 44} y={base - bh + 20 + r * 52} width={22} height={28} fill={day ? (on ? "#e6f4ff" : "#55657e") : on ? "#ffd27a" : "#0c1130"} opacity={day ? 0.85 : on ? 0.9 * flick : 0.8} />;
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
const proj = (wx: number, z: number, cam: Cam): [number, number] => [VPX + (wx - cam.x) * sOf(z - cz(cam)), yOf(z - cz(cam))];

const SOFT_GROUND: Partial<Record<ToonPlace, { stripe: string; o: number; tuft?: string }>> = {
  "field-day": { stripe: "#2f7a3a", o: 0.2, tuft: "#2f7a3a" },
  "farm-dusk": { stripe: "#2a1420", o: 0.22, tuft: "#2a1420" },
  "forest-night": { stripe: "#02060a", o: 0.3, tuft: "#04100c" },
  "snow-mountain": { stripe: "#7fa0d0", o: 0.12 },
  "desert-day": { stripe: "#a8703a", o: 0.14 },
  "mountain-day": { stripe: "#5a5236", o: 0.16, tuft: "#5f7350" },
  "cliff-day": { stripe: "#7a5f3a", o: 0.16, tuft: "#6f8a4a" },
  battlefield: { stripe: "#1d1518", o: 0.2 },
  "camp-night": { stripe: "#05070f", o: 0.25 },
  "border-night": { stripe: "#05070f", o: 0.22, tuft: "#0c1430" },
  "ruins-day": { stripe: "#a8703a", o: 0.14 },
  "airfield-day": { stripe: "#2f7a3a", o: 0.12 },
  "airfield-night": { stripe: "#05070f", o: 0.16 },
};

const GroundTex: React.FC<{ place: ToonPlace; f: number; cam: Cam; sea?: ToonSpec["sea"] }> = ({ place, f, cam, sea }) => {
  const bottomS = (H - HZ) / NEAR;
  const fan = (n: number, gap: number, fill: string, o: number) =>
    Array.from({ length: n }, (_, j) => {
      const k = j - n / 2;
      if (j % 2) return null;
      const x0 = VPX + (k * gap - cam.x) * bottomS;
      const x1 = VPX + ((k + 1) * gap - cam.x) * bottomS;
      return <polygon key={j} points={pts([[VPX, HZ + 18], [x0, H], [x1, H]])} fill={fill} opacity={o} />;
    });
  const soft = SOFT_GROUND[place];
  if (soft) {
    return (
      <g>
        {fan(26, 150, soft.stripe, soft.o)}
        {/* 숲: 깊이마다 서 있는 나무 기둥 */}
        {place === "forest-night"
          ? Array.from({ length: 16 }, (_, i) => ({ z: 1.0 + rnd(i, 71) * 1.6, wx: (rnd(i, 72) - 0.5) * 3600 }))
              .sort((p, q) => q.z - p.z)
              .map((t, i) => {
                const [x, y] = proj(t.wx, t.z, cam);
                const s = sOf(t.z);
                return (
                  <g key={i}>
                    <rect x={x - 34 * s} y={y - 1700 * s} width={68 * s} height={1700 * s} fill={tone("#0a1f1a", -0.2 + (2.6 - t.z) * 0.12)} />
                    <rect x={x + 18 * s} y={y - 1700 * s} width={8 * s} height={1700 * s} fill="#8fb0e0" opacity={0.22} />
                    <ellipse cx={x} cy={y} rx={70 * s} ry={12 * s} fill="#000" opacity={0.4} />
                  </g>
                );
              })
          : null}
        {/* 눈 더미·모래 물결 */}
        {place === "snow-mountain" || place === "desert-day"
          ? Array.from({ length: 22 }, (_, i) => {
              const z = -0.3 + rnd(i, 75) * 2.2;
              const [x, y] = proj((rnd(i, 76) - 0.5) * 2800, z, cam);
              const s = sOf(z);
              return <path key={i} d={`M${x - 150 * s},${y} Q${x},${y - 34 * s} ${x + 150 * s},${y}`} fill="none" stroke={place === "desert-day" ? "#a8703a" : "#8fa8d0"} strokeWidth={5 * s} opacity={0.45} strokeLinecap="round" />;
            })
          : null}
        {/* 풀 포기: 멀수록 작게 */}
        {soft.tuft
          ? Array.from({ length: 60 }, (_, i) => {
              const z = -0.35 + rnd(i, 81) * 2.6;
              const [x, y] = proj((rnd(i, 82) - 0.5) * 2600, z, cam);
              const s = sOf(z);
              return (
                <path key={i} d={`M${x - 14 * s},${y} q${2 * s},${-30 * s} ${8 * s},${-34 * s} q${0},${20 * s} ${6 * s},${34 * s} q${4 * s},${-22 * s} ${12 * s},${-26 * s} q${-2 * s},${14 * s} ${2 * s},${26 * s} Z`} fill={soft.tuft} opacity={0.55} />
              );
            })
          : null}
      </g>
    );
  }
  if (isSea(place)) {
    const nightSea = place === "sea-night";
    const open = sea === "open";
    const shore = open ? H : yOf(0.62);
    const Lb = LIGHTS[place].bloom;
    return (
      <g>
        <defs>
          <linearGradient id={`tn-sea-${place}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={nightSea ? "#2a3f8a" : "#6fc0e8"} />
            <stop offset="1" stopColor={nightSea ? "#0a1238" : "#1f6aa8"} />
          </linearGradient>
        </defs>
        <rect y={HZ + 14} width={W} height={shore - HZ - 14} fill={`url(#tn-sea-${place})`} />
        {Lb ? <rect x={Lb.x - 70 - cam.x * 0.03} y={HZ + 14} width={140} height={shore - HZ - 14} fill={nightSea ? "#fdf6d8" : "#fffbe0"} opacity={0.3} filter="url(#tn-b8)" /> : null}
        {/* 물결: 멀수록 잘게 */}
        {Array.from({ length: open ? 90 : 46 }, (_, i) => {
          const z = open ? -0.45 + rnd(i, 85) ** 2 * 5 : 0.66 + rnd(i, 85) * 4;
          const [x, y] = proj((rnd(i, 86) - 0.5) * 5200 + Math.sin(f / 30 + i) * 60, z, cam);
          const s = sOf(z);
          return <path key={i} d={`M${x - 60 * s},${y} q${30 * s},${-12 * s} ${60 * s},0 q${30 * s},${12 * s} ${60 * s},0`} fill="none" stroke="#fff" strokeWidth={Math.max(1.5, 5 * s)} opacity={0.28 + 0.2 * Math.sin(f / 12 + i)} strokeLinecap="round" />;
        })}
        {/* 먼바다: 앞쪽으로 겹겹이 너울 */}
        {open
          ? [1.1, 0.5, 0.1, -0.2, -0.42].map((z, k) => {
              const y = yOf(z);
              const s = sOf(z);
              const d = Array.from({ length: 30 }, (_, i) => `L${i * 42 - 60},${(y + Math.sin(i * (0.55 - k * 0.06) + f / (20 + k * 3) + k * 2) * 15 * s).toFixed(1)}`).join(" ");
              return <path key={`sw${k}`} d={`M-60,${H} ${d} L${W + 160},${H} Z`} fill={nightSea ? "#060c2a" : "#124f86"} opacity={0.17} />;
            })
          : null}
        {sea === "deck" ? (
          <g>
            {/* 갑판: 나무 바닥 + 난간 */}
            <rect y={shore - 6} width={W} height={H - shore + 6} fill={nightSea ? "#3d3446" : "#a9784a"} />
            {fan(30, 130, nightSea ? "#1e1a2c" : "#6e4826", 0.34)}
            <rect y={shore - 10} width={W} height={20} fill={nightSea ? "#565a78" : "#f1ece0"} stroke={INK} strokeWidth={5} />
            {[-185, -95].map((dy) => <rect key={dy} y={shore + dy} width={W} height={16} fill={nightSea ? "#6b7090" : "#f7f4ec"} stroke={INK} strokeWidth={4} />)}
            {Array.from({ length: 9 }, (_, i) => {
              const x = ((i * 160 - cam.x * 0.5 + 200) % 1440) - 160;
              return <rect key={i} x={x} y={shore - 195} width={18} height={190} fill={nightSea ? "#6b7090" : "#f7f4ec"} stroke={INK} strokeWidth={4} />;
            })}
            {/* 구명 튜브 */}
            <g transform={`translate(${820 - cam.x * 0.5},${shore - 100})`}>
              <circle r={52} fill="none" stroke={INK} strokeWidth={36} />
              <circle r={52} fill="none" stroke="#f4f4f0" strokeWidth={26} />
              <circle r={52} fill="none" stroke="#d8452f" strokeWidth={26} strokeDasharray="41 41" />
            </g>
          </g>
        ) : null}
        {/* 물가 거품 */}
        {sea ? null : <path
          d={`M-40,${shore} ${Array.from({ length: 13 }, (_, i) => `Q${i * 100 + 10},${shore + (i % 2 ? 16 : -6) + Math.sin(f / 18 + i) * 7} ${i * 100 + 60},${shore + 6}`).join(" ")} L${W + 40},${shore + 40} L-40,${shore + 40} Z`}
          fill="#fff"
          opacity={0.6}
        />}
        {sea ? null : fan(26, 150, nightSea ? "#000" : "#8a6a3a", 0.12)}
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
  // street-night / city-day: 인도 + 차도
  const dayStreet = place === "city-day";
  const kerb = yOf(0.42);
  const roadFar = yOf(1.5);
  return (
    <g>
      <rect y={roadFar} width={W} height={kerb - roadFar} fill={dayStreet ? "#4a4e5a" : "#191d38"} />
      {/* 젖은 길에 비친 불빛 */}
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={i * 170 + 20 - cam.x * 0.5} y={roadFar} width={26} height={kerb - roadFar} fill={i % 2 ? "#ffd27a" : "#9fb6ff"} opacity={dayStreet ? 0 : 0.1} filter="url(#tn-b8)" />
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
      <rect y={kerb - 12} width={W} height={12} fill={dayStreet ? "#c9ccd6" : "#7a80a8"} />
      <rect y={kerb} width={W} height={10} fill={dayStreet ? "#3a3d48" : "#0c1026"} />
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
            {dayStreet ? null : <ellipse cx={90} cy={30} rx={300} ry={62} fill="#ffd9a0" opacity={0.22} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />}
            {dayStreet ? null : <polygon points="60,-690 130,-690 330,30 -150,30" fill="url(#tn-cone)" opacity={0.22} filter="url(#tn-b8)" style={{ mixBlendMode: "screen" }} />}
            <rect x={-9} y={-720} width={18} height={720} fill="#2a2f4a" stroke={INK} strokeWidth={5} />
            <path d="M0,-720 q0,-40 60,-40 h60" fill="none" stroke="#2a2f4a" strokeWidth={16} strokeLinecap="round" />
            <rect x={56} y={-730} width={84} height={34} rx={12} fill="#fff1c0" stroke={INK} strokeWidth={5} />
            {dayStreet ? null : <circle cx={98} cy={-700} r={90} fill="url(#tn-glow)" opacity={0.8} style={{ mixBlendMode: "screen" }} />}
          </g>
        );
      })}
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

const PROP_Z: Record<ToonPropKind, number> = {
  train: 0.64, truck: 0.52, car: 0.5, ship: 1.15, boat: 0.8, plane: 3, moneybags: 0.1, signal: 0.44, house: 1.0, table: 0.3, desk: 0.3,
  tree: 0.8, rock: 0.42, tent: 0.75, crate: 0.34, safe: 0.5, bed: 0.55, campfire: 0.36, lighthouse: 1.5, footprints: 0.02, medkit: 0.16, stretcher: 0.4, rope: 0.2, sandbags: 0.62, medal: -0.5,
  magnifier: -0.5, question: -0.5, document: -0.5, clock: -0.5, gears: -0.5, object: -0.5,
  podium: 0.05, pillar: 0.3, statue: 1.5, fountain: 1.3,
};

/** 떠 있는 소품의 높이·크기: 인물 머리(약 700)보다 위에 */
const OVER_Y = 425;
const OVER_S = 0.86;

const Prop: React.FC<{ p: ToonProp; f: number; total: number; cam: Cam; L: Light }> = ({ p, f, total, cam, L }) => {
  const t = interpolate(f, [0, total * 0.8], [0, 1], { ...clamp, easing: ease });
  const z = p.z ?? PROP_Z[p.kind];
  const zc = z - cz(cam);
  const s = sOf(zc) * (p.scale ?? 1);
  // 가로 위치는 세계 좌표로 바꿔 카메라가 앞뒤로 움직이면 같이 벌어지고 모이게
  const X = VPX + (((lerp(p.x, p.toX ?? p.x, t) - 0.5) * W) / sOf(z) - cam.x) * sOf(zc);
  const Y = yOf(zc);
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
    case "car": {
      const bounce = moving ? Math.sin(f / 1.5) * 3 : Math.sin(f / 3) * 1;
      const lv = { x: vl.x * dir, y: vl.y - bounce };
      return g(
        <g transform={`scale(${dir},1)`}>
          <ellipse cx={0} cy={8} rx={380} ry={30} fill="#000" opacity={0.5} filter="url(#tn-b8)" />
          <polygon points="330,-150 1300,-330 1300,40 330,-110" fill="#fff1b0" opacity={0.16} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
          <circle cx={-200} cy={-60} r={52} fill="#0c0c14" />
          <circle cx={230} cy={-60} r={52} fill="#0c0c14" />
          <g transform={`translate(0,${bounce})`}>
            {/* 지붕·창 */}
            <path d="M-190,-205 Q-150,-330 -40,-336 L110,-336 Q190,-330 250,-205 Z" fill="#8a2f38" {...line} />
            <path d="M-150,-212 Q-124,-300 -40,-304 L20,-304 L20,-212 Z" fill="#bfe4ff" {...line} strokeWidth={5} />
            <path d="M44,-304 L104,-304 Q160,-298 204,-212 L44,-212 Z" fill="#bfe4ff" {...line} strokeWidth={5} />
            <path d="M-136,-220 Q-116,-290 -60,-296 L-90,-220 Z" fill="#fff" opacity={0.4} />
            <Box3D x0={-340} y0={-212} x1={340} y1={-78} k={0.14} vl={lv} fill="#b33a44" rx={30}>
              <line x1={30} y1={-208} x2={30} y2={-84} stroke={INK} strokeWidth={4} opacity={0.4} />
              <rect x={50} y={-170} width={36} height={10} rx={5} fill="#e6e8f0" />
              <rect x={-340} y={-122} width={680} height={12} fill="#e6e8f0" opacity={0.7} />
              <circle cx={318} cy={-160} r={20} fill="#fff6c8" stroke={INK} strokeWidth={5} />
              <rect x={-342} y={-176} width={18} height={34} rx={6} fill="#ff5a4a" stroke={INK} strokeWidth={4} />
            </Box3D>
            <circle cx={318} cy={-160} r={80} fill="url(#tn-glow)" opacity={0.8} style={{ mixBlendMode: "screen" }} />
          </g>
          <Wheel cx={-215} cy={-56} r={58} rot={moving ? f * 16 : 0} />
          <Wheel cx={215} cy={-56} r={58} rot={moving ? f * 16 : 0} />
          {moving
            ? [0, 1, 2, 3].map((i) => {
                const a = ((f + i * 7) % 28) / 28;
                return <circle key={i} cx={-380 - a * 220} cy={-36 - a * 70} r={24 + a * 60} fill={L.fog} opacity={0.32 * (1 - a)} filter="url(#tn-b8)" />;
              })
            : null}
        </g>,
      );
    }
    case "ship": {
      const bobY = Math.sin(f / 22) * 10;
      return g(
        <g transform={`scale(${dir},1) translate(0,${bobY}) rotate(${Math.sin(f / 28) * 1.2})`}>
          <path d="M-1000,-60 L-900,-320 L760,-320 L1040,-420 L860,-60 Z" fill="#22283c" {...line} />
          <path d="M-1000,-60 L-900,-320 L760,-320 L1040,-420 L860,-60 Z" fill="url(#tn-down)" />
          <path d="M-978,-116 L880,-116 L860,-60 L-1000,-60 Z" fill="#8a2f2c" />
          <rect x={-900} y={-330} width={1680} height={18} fill="#e9e3c4" stroke={INK} strokeWidth={4} />
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} cx={-800 + i * 130} cy={-230} r={20} fill="#ffdf9a" stroke={INK} strokeWidth={5} opacity={0.85} />
          ))}
          <Box3D x0={-520} y0={-560} x1={380} y1={-330} k={0.08} vl={{ x: vl.x * dir, y: vl.y - bobY }} fill="#e9ecf2">
            {Array.from({ length: 9 }, (_, i) => (
              <rect key={i} x={-480 + i * 92} y={-500} width={56} height={70} rx={8} fill="#7fb6e0" stroke={INK} strokeWidth={4} />
            ))}
          </Box3D>
          {[-260, 60].map((fx) => (
            <g key={fx}>
              <Box3D x0={fx - 70} y0={-800} x1={fx + 70} y1={-560} k={0.08} vl={{ x: vl.x * dir, y: vl.y - bobY }} fill="#c9502f" />
              <rect x={fx - 72} y={-800} width={144} height={52} fill="#1a1a22" />
              {[0, 1, 2, 3].map((i) => {
                const a = ((f + i * 24 + fx + 960) % 96) / 96;
                return <circle key={i} cx={fx - a * 420} cy={-840 - a * 300} r={50 + a * 120} fill="#d9dde8" opacity={0.3 * (1 - a)} filter="url(#tn-b8)" />;
              })}
            </g>
          ))}
          <line x1={-700} y1={-330} x2={-700} y2={-760} stroke={INK} strokeWidth={10} />
          {/* 뱃머리 물보라 */}
          <ellipse cx={0} cy={-52} rx={1040} ry={26} fill="#fff" opacity={0.55} filter="url(#tn-b3)" />
        </g>,
      );
    }
    case "boat":
      return g(
        <g transform={`translate(0,${Math.sin(f / 14) * 8}) rotate(${Math.sin(f / 18) * 3})`}>
          <path d="M-300,-150 Q-260,-10 -180,-10 L180,-10 Q270,-10 320,-170 Z" fill="#8a5a36" {...line} />
          <path d="M-300,-150 Q-260,-10 -180,-10 L180,-10 Q270,-10 320,-170 Z" fill="url(#tn-down)" />
          <path d="M-290,-124 L308,-140" stroke="#e9d4a8" strokeWidth={12} />
          <rect x={-60} y={-132} width={120} height={16} fill="#6a4326" stroke={INK} strokeWidth={4} />
          <line x1={90} y1={-210} x2={250} y2={20} stroke="#c9a36a" strokeWidth={14} strokeLinecap="round" />
          <ellipse cx={0} cy={-6} rx={360} ry={18} fill="#fff" opacity={0.55} filter="url(#tn-b3)" />
        </g>,
      );
    case "plane": {
      const px = lerp(p.x, p.toX ?? p.x, t) * W - cam.x * 0.2;
      const ps = 0.62 * (p.scale ?? 1);
      return (
        p.scale === 0.99 ? (
          // 1960년 이전: 쌍발 프로펠러기
          <g transform={`translate(${px},${350 + Math.sin(f / 16) * 14}) scale(${0.86 * dir},0.86) rotate(${-4 + Math.sin(f / 20) * 2})`}>
            <path d="M-330,-10 L-430,-170 Q-380,-190 -350,-170 L-230,-30 Z" fill="#8a949c" {...line} />
            <path d="M-420,-4 Q-300,-84 120,-84 Q330,-80 400,-10 Q410,50 300,62 L-200,50 Q-380,30 -420,-4 Z" fill="#b9c2c8" {...line} />
            <path d="M-420,-4 Q-300,-84 120,-84 Q330,-80 400,-10 Q410,50 300,62 L-200,50 Q-380,30 -420,-4 Z" fill="url(#tn-down)" />
            <path d="M250,-74 Q340,-60 372,-20 L270,-20 Z" fill="#7fb6e0" stroke={INK} strokeWidth={5} />
            {Array.from({ length: 7 }, (_, i) => <rect key={i} x={-190 + i * 60} y={-44} width={36} height={32} rx={6} fill="#ffdf9a" stroke={INK} strokeWidth={4} />)}
            <path d="M90,10 L-150,190 L-40,196 L230,24 Z" fill="#9aa5ad" {...line} />
            <ellipse cx={60} cy={110} rx={92} ry={38} fill="#6f7a84" {...line} />
            <ellipse cx={156} cy={110} rx={10} ry={104} fill="#dfe6ee" opacity={0.35} />
            <ellipse cx={156} cy={110} rx={8} ry={100 * Math.abs(Math.sin(f * 1.3))} fill="#22222c" opacity={0.8} />
            <circle cx={158} cy={110} r={14} fill="#22222c" />
          </g>
        ) : (
        <g transform={`translate(${px},${330 + Math.sin(f / 16) * 14}) scale(${ps * dir},${ps}) rotate(${-3 + Math.sin(f / 20) * 2})`}>
          <path d="M-90,10 L-260,-150 L-190,-150 L40,-6 Z" fill="#aeb6c8" {...line} />
          <path d="M-330,-10 L-420,-150 L-350,-150 L-250,-20 Z" fill="#b33a44" {...line} />
          <path d="M-400,-10 Q-380,-60 -250,-64 L250,-64 Q400,-50 430,10 Q400,56 250,56 L-300,56 Q-390,40 -400,-10 Z" fill="#e9ecf2" {...line} />
          <path d="M-400,-10 Q-380,-60 -250,-64 L250,-64 Q400,-50 430,10 Q400,56 250,56 L-300,56 Q-390,40 -400,-10 Z" fill="url(#tn-down)" />
          <path d="M300,-50 Q380,-40 410,-4 L300,-4 Z" fill="#7fb6e0" stroke={INK} strokeWidth={4} />
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={-230 + i * 54} y={-36} width={28} height={30} rx={8} fill="#7fb6e0" stroke={INK} strokeWidth={3} />
          ))}
          <rect x={-380} y={14} width={790} height={10} fill="#b33a44" />
          <path d="M-60,30 L-300,210 L-200,210 L110,36 Z" fill="#c9ccd9" {...line} />
          <ellipse cx={-110} cy={120} rx={70} ry={30} fill="#8c93b0" {...line} />
          <ellipse cx={-40} cy={120} rx={8} ry={74 * Math.abs(Math.sin(f * 1.3))} fill="#22222c" opacity={0.7} />
        </g>
        )
      );
    }
    case "tree":
      return g(
        <g>
          <ellipse cx={40} cy={6} rx={230} ry={30} fill="#000" opacity={0.4} filter="url(#tn-b8)" />
          <path d="M-36,0 Q-22,-260 -46,-470 L46,-470 Q22,-260 40,0 Z" fill="#6a4326" {...line} />
          <path d="M-36,0 Q-22,-260 -46,-470 L46,-470 Q22,-260 40,0 Z" fill="url(#tn-shL)" />
          <g transform={`rotate(${Math.sin(f / 26) * 1.6},0,-470)`}>
            {[
              [-170, -560, 190],
              [160, -590, 200],
              [0, -760, 230],
              [-60, -600, 190],
            ].map(([cx, cy, r], i) => (
              <g key={i}>
                <circle cx={cx} cy={cy} r={r} fill={L.shadow < 0.36 ? "#3f8a4a" : "#1f4a3a"} {...line} />
                <circle cx={cx} cy={cy} r={r} fill="url(#tn-ballL)" />
              </g>
            ))}
          </g>
        </g>,
      );
    case "rock":
      return g(
        <g>
          <ellipse cx={30} cy={6} rx={230} ry={26} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <path d="M-210,0 Q-240,-120 -130,-190 Q-40,-270 70,-210 Q210,-170 220,0 Z" fill="#7a7f8c" {...line} />
          <path d="M-210,0 Q-240,-120 -130,-190 Q-40,-270 70,-210 Q210,-170 220,0 Z" fill="url(#tn-ballL)" />
          <path d="M-60,-200 L-20,-110 L-90,-40" fill="none" stroke={INK} strokeWidth={4} opacity={0.35} />
        </g>,
      );
    case "tent":
      return g(
        <g>
          <ellipse cx={0} cy={6} rx={430} ry={30} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <polygon points={pts([[vl.x > 0 ? 360 : -360, 0], [0, -430], [vl.x * 0.3, -430 + (vl.y + 430) * 0.3], [(vl.x > 0 ? 360 : -360) + (vl.x - (vl.x > 0 ? 360 : -360)) * 0.3, vl.y * 0.3]])} fill="#8a5a2a" {...line} />
          <polygon points="-360,0 0,-430 360,0" fill="#d98a2b" {...line} />
          <polygon points="-360,0 0,-430 360,0" fill="url(#tn-shL)" />
          <polygon points="-80,0 0,-250 80,0" fill="#2a1c12" {...line} />
          <circle cx={0} cy={-90} r={150} fill="#ffd98a" opacity={0.18} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
        </g>,
      );
    case "crate":
      return g(
        <g>
          <ellipse cx={10} cy={6} rx={170} ry={22} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <Box3D x0={-120} y0={-230} x1={120} y1={0} k={0.2} vl={vl} fill="#b08a52">
            <rect x={-120} y={-230} width={240} height={30} fill="#8a6a3a" stroke={INK} strokeWidth={4} />
            <rect x={-120} y={-30} width={240} height={30} fill="#8a6a3a" stroke={INK} strokeWidth={4} />
            <line x1={-106} y1={-196} x2={106} y2={-34} stroke="#8a6a3a" strokeWidth={22} />
            <line x1={-106} y1={-196} x2={106} y2={-34} stroke={INK} strokeWidth={3} opacity={0.4} />
          </Box3D>
        </g>,
      );
    case "safe":
      return g(
        <g>
          <ellipse cx={10} cy={6} rx={220} ry={24} fill="#000" opacity={0.45} filter="url(#tn-b8)" />
          <Box3D x0={-170} y0={-400} x1={170} y1={0} k={0.2} vl={vl} fill="#4a5060" rx={10}>
            <rect x={-136} y={-366} width={272} height={332} rx={8} fill="#5d6476" {...line} strokeWidth={5} />
            <rect x={-136} y={-366} width={272} height={332} rx={8} fill="url(#tn-shL)" />
            <g transform={`translate(-20,-200) rotate(${Math.sin(f / 9) * 40})`}>
              <circle r={58} fill="#c9ccd9" {...line} strokeWidth={5} />
              {[0, 45, 90, 135].map((a) => (
                <line key={a} x1={-58} y1={0} x2={58} y2={0} stroke={INK} strokeWidth={3} transform={`rotate(${a})`} />
              ))}
              <circle r={18} fill="#22242c" />
            </g>
            <rect x={78} y={-240} width={24} height={90} rx={10} fill="#c9ccd9" {...line} strokeWidth={5} />
          </Box3D>
        </g>,
      );
    case "bed":
      return g(
        <g>
          <ellipse cx={0} cy={6} rx={400} ry={28} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <Box3D x0={-350} y0={-330} x1={-310} y1={0} k={0.22} vl={vl} fill="#7a5230" />
          <Box3D x0={-330} y0={-90} x1={350} y1={-30} k={0.22} vl={vl} fill="#6a4326" />
          <Box3D x0={-330} y0={-170} x1={350} y1={-90} k={0.22} vl={vl} fill="#f1f3f5" rx={14} />
          <Box3D x0={-80} y0={-180} x1={350} y1={-88} k={0.22} vl={vl} fill="#5a86c4" rx={14} />
          <rect x={-300} y={-210} width={170} height={50} rx={22} fill="#ffffff" {...line} strokeWidth={5} />
          <rect x={-320} y={-30} width={24} height={30} fill="#4f3118" />
          <rect x={326} y={-30} width={24} height={30} fill="#4f3118" />
        </g>,
      );
    case "campfire":
      return g(
        <g>
          <ellipse cx={0} cy={10} rx={420} ry={80} fill="#ff9a3a" opacity={0.3 + 0.06 * Math.sin(f / 3)} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
          <rect x={-110} y={-34} width={220} height={34} rx={16} fill="#5a3a22" {...line} transform="rotate(12)" />
          <rect x={-110} y={-34} width={220} height={34} rx={16} fill="#6a4326" {...line} transform="rotate(-12)" />
          {[
            { fx: 0, fs: 1, col: "#ff6a1a" },
            { fx: -34, fs: 0.72, col: "#ff8a2a" },
            { fx: 36, fs: 0.66, col: "#ff8a2a" },
            { fx: 0, fs: 0.6, col: "#ffd23a" },
          ].map((fl, i) => {
            const k = fl.fs * (1 + 0.16 * Math.sin(f / 2.2 + i * 1.9));
            return <path key={i} d="M0,-20 Q-80,-90 -30,-170 Q-20,-120 0,-250 Q40,-150 60,-120 Q90,-70 0,-20 Z" transform={`translate(${fl.fx},0) scale(${k},${k * (1 + 0.1 * Math.sin(f / 1.7 + i))})`} fill={fl.col} stroke={i < 3 ? INK : "none"} strokeWidth={4} />;
          })}
          <circle cx={0} cy={-120} r={260} fill="#ff9a3a" opacity={0.24} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = ((f + i * 9) % 44) / 44;
            return <circle key={i} cx={Math.sin(i * 2.1 + a * 5) * 70} cy={-200 - a * 380} r={5} fill="#ffd23a" opacity={1 - a} />;
          })}
        </g>,
      );
    case "lighthouse":
      return g(
        <g>
          <path d="M-420,0 Q-300,-150 0,-160 Q320,-150 440,0 Z" fill="#3a3f52" {...line} />
          <polygon points="-120,-150 120,-150 84,-940 -84,-940" fill="#f1f3f5" {...line} />
          <polygon points="-110,-380 110,-380 100,-600 -100,-600" fill="#c9402f" />
          <polygon points="-92,-760 92,-760 86,-900 -86,-900" fill="#c9402f" />
          <polygon points="-120,-150 120,-150 84,-940 -84,-940" fill="url(#tn-shL)" />
          <rect x={-110} y={-960} width={220} height={26} fill="#22242c" stroke={INK} strokeWidth={5} />
          <rect x={-70} y={-1090} width={140} height={130} fill="#fff6c8" stroke={INK} strokeWidth={6} />
          <path d="M-96,-1090 L0,-1180 L96,-1090 Z" fill="#c9402f" {...line} />
          <polygon points={`0,-1040 ${2600 * Math.cos(f / 40)},-1240 ${2600 * Math.cos(f / 40)},-840`} fill="#fff6c8" opacity={0.22 * Math.abs(Math.cos(f / 40)) + 0.04} filter="url(#tn-b18)" style={{ mixBlendMode: "screen" }} />
          <circle cx={0} cy={-1030} r={260} fill="url(#tn-glow)" opacity={0.7} style={{ mixBlendMode: "screen" }} />
        </g>,
      );
    case "footprints":
      return (
        <g>
          {Array.from({ length: 9 }, (_, i) => {
            const zz = 0.02 + i * 0.085;
            const sx = sOf(zz);
            const fx = (p.x + i * 0.055 * (p.x > 0.5 ? -1 : 1)) * W - cam.x * sx + (i % 2 ? 26 : -26) * sx;
            const show = interpolate(f, [i * 5, i * 5 + 6], [0, 1], clamp);
            return (
              <g key={i} opacity={show * 0.75} transform={`translate(${fx},${yOf(zz) + 10 * sx}) scale(${sx}) rotate(${p.x > 0.5 ? -24 : 24})`}>
                <ellipse cx={0} cy={0} rx={22} ry={40} fill="#0a0c16" />
                <ellipse cx={0} cy={52} rx={16} ry={14} fill="#0a0c16" />
              </g>
            );
          })}
        </g>
      );
    case "question": {
      const pop = interpolate(f, [0, 10, 14], [0, 1.15, 1], clamp);
      return (
        <g transform={`translate(${p.x * W},${OVER_Y + Math.sin(f / 12) * 22}) rotate(${Math.sin(f / 17) * 7}) scale(${pop * OVER_S})`}>
          <circle r={230} fill="#ffd400" opacity={0.16} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
          <text x={0} y={120} textAnchor="middle" fontSize={400} fontWeight={900} fill="#ffd400" stroke={INK} strokeWidth={26} strokeLinejoin="round" paintOrder="stroke" fontFamily="Arial Black, Arial, sans-serif">
            ?
          </text>
          <text x={-14} y={106} textAnchor="middle" fontSize={400} fontWeight={900} fill="#fff" opacity={0.22} fontFamily="Arial Black, Arial, sans-serif">
            ?
          </text>
        </g>
      );
    }
    case "document": {
      const pop = interpolate(f, [0, 10, 14], [0, 1.1, 1], clamp);
      return (
        <g transform={`translate(${p.x * W},${OVER_Y + Math.sin(f / 13) * 16}) rotate(${-7 + Math.sin(f / 19) * 3}) scale(${pop * OVER_S})`}>
          <rect x={-150} y={-196} width={320} height={410} rx={8} fill="#000" opacity={0.35} filter="url(#tn-b8)" />
          <rect x={-160} y={-210} width={320} height={410} rx={8} fill="#f4efe0" {...line} />
          <rect x={-160} y={-210} width={320} height={410} rx={8} fill="url(#tn-shL)" opacity={0.5} />
          <rect x={-120} y={-170} width={150} height={22} fill="#3a3f52" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={-120} y={-116 + i * 40} width={i % 3 === 2 ? 170 : 240} height={10} rx={5} fill="#8c93b0" />
          ))}
          <g transform="translate(86,130) rotate(-16)" opacity={0.85}>
            <circle r={50} fill="none" stroke="#c9302c" strokeWidth={9} />
            <rect x={-30} y={-7} width={60} height={14} fill="#c9302c" />
          </g>
        </g>
      );
    }
    case "clock": {
      const pop = interpolate(f, [0, 10, 14], [0, 1.1, 1], clamp);
      return (
        <g transform={`translate(${p.x * W},${OVER_Y + Math.sin(f / 13) * 16}) scale(${pop * OVER_S})`}>
          <circle r={170} fill="#000" opacity={0.35} filter="url(#tn-b8)" transform="translate(10,14)" />
          <circle r={170} fill="#f4efe0" stroke={INK} strokeWidth={22} />
          <circle r={170} fill="none" stroke="#c9a23a" strokeWidth={12} />
          <circle r={150} fill="url(#tn-ballL)" opacity={0.5} />
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={-5} y={-140} width={10} height={i % 3 ? 16 : 30} fill={INK} transform={`rotate(${i * 30})`} />
          ))}
          <rect x={-7} y={-80} width={14} height={90} rx={7} fill={INK} transform={`rotate(${f * 0.5})`} />
          <rect x={-5} y={-124} width={10} height={134} rx={5} fill="#c9302c" transform={`rotate(${f * 6})`} />
          <circle r={12} fill={INK} />
        </g>
      );
    }
    case "medkit":
      return g(
        <g>
          <ellipse cx={8} cy={6} rx={150} ry={20} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <path d="M-52,-176 Q-52,-226 0,-226 Q52,-226 52,-176" fill="none" stroke={INK} strokeWidth={26} />
          <path d="M-52,-176 Q-52,-226 0,-226 Q52,-226 52,-176" fill="none" stroke="#3f4a2a" strokeWidth={14} />
          <Box3D x0={-120} y0={-176} x1={120} y1={0} k={0.16} vl={vl} fill="#6f7d48" rx={12}>
            <rect x={-120} y={-176} width={240} height={62} rx={10} fill="#5c6a3a" stroke={INK} strokeWidth={5} />
            <circle cx={0} cy={-84} r={52} fill="#f4f1ea" stroke={INK} strokeWidth={5} />
            <path d="M-13,-120 h26 v23 h23 v26 h-23 v23 h-26 v-23 h-23 v-26 h23 Z" fill="#2f8f5b" />
          </Box3D>
          {/* 붕대 */}
          <g transform="translate(158,-34)">
            <rect x={-6} y={18} width={90} height={16} fill="#f4f1ea" stroke={INK} strokeWidth={4} />
            <circle r={36} fill="#f4f1ea" {...line} strokeWidth={5} />
            <circle r={20} fill="none" stroke="#b9b4a4" strokeWidth={5} />
            <circle r={7} fill="#b9b4a4" />
          </g>
        </g>,
      );
    case "stretcher":
      return g(
        <g>
          <ellipse cx={0} cy={6} rx={360} ry={26} fill="#000" opacity={0.4} filter="url(#tn-b8)" />
          {[-190, 190].map((x) => (
            <path key={x} d={`M${x - 20},-64 L${x - 28},0 M${x + 20},-64 L${x + 28},0`} stroke={INK} strokeWidth={14} strokeLinecap="round" />
          ))}
          <polygon points={pts([[-260, -74], [260, -74], [260 + (vl.x - 260) * 0.2, -74 + (vl.y + 74) * 0.2], [-260 + (vl.x + 260) * 0.2, -74 + (vl.y + 74) * 0.2]])} fill="#c9bf98" {...line} />
          <rect x={-250} y={-122} width={104} height={44} rx={20} fill="#f4f1ea" {...line} strokeWidth={5} />
          <rect x={-340} y={-84} width={680} height={20} rx={10} fill="#8a5f36" {...line} strokeWidth={5} />
        </g>,
      );
    case "rope":
      return g(
        <g>
          <ellipse cx={0} cy={6} rx={170} ry={22} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          <path d="M110,-20 Q210,-6 260,-24 Q300,-40 340,-12" fill="none" stroke={INK} strokeWidth={34} strokeLinecap="round" />
          <path d="M110,-20 Q210,-6 260,-24 Q300,-40 340,-12" fill="none" stroke="#d0a765" strokeWidth={22} strokeLinecap="round" />
          {[0, 1, 2, 3].map((k) => (
            <g key={k}>
              <ellipse cx={0} cy={-26 - k * 26} rx={128 - k * 4} ry={34} fill="none" stroke={INK} strokeWidth={36} />
              <ellipse cx={0} cy={-26 - k * 26} rx={128 - k * 4} ry={34} fill="none" stroke={k % 2 ? "#c0945a" : "#d0a765"} strokeWidth={24} />
              <ellipse cx={0} cy={-26 - k * 26} rx={128 - k * 4} ry={34} fill="none" stroke="#7d5a2c" strokeWidth={24} strokeDasharray="5 17" opacity={0.6} />
            </g>
          ))}
        </g>,
      );
    case "sandbags":
      return g(
        <g>
          <ellipse cx={0} cy={8} rx={420} ry={30} fill="#000" opacity={0.42} filter="url(#tn-b8)" />
          {[0, 1, 2].map((r) =>
            Array.from({ length: 5 - r }, (_, c) => {
              const x = (c - (4 - r) / 2) * 152;
              const y = -38 - r * 66;
              return (
                <g key={`${r}-${c}`} transform={`translate(${x},${y}) rotate(${(rnd(r * 7 + c, 97) - 0.5) * 8})`}>
                  <rect x={-84} y={-38} width={168} height={76} rx={34} fill={(r + c) % 2 ? "#b59b6c" : "#a68c5e"} {...line} strokeWidth={5} />
                  <rect x={-84} y={-38} width={168} height={76} rx={34} fill="url(#tn-down)" />
                  <path d="M58,-20 q14,20 0,40" fill="none" stroke={INK} strokeWidth={4} opacity={0.5} />
                </g>
              );
            }),
          )}
        </g>,
      );
    case "medal": {
      const pop = interpolate(f, [0, 10, 14], [0, 1.1, 1], clamp);
      return (
        <g transform={`translate(${p.x * W},${OVER_Y + Math.sin(f / 13) * 14}) rotate(${Math.sin(f / 16) * 5}) scale(${pop * OVER_S})`}>
          <circle cy={70} r={230} fill="#ffd98a" opacity={0.28} filter="url(#tn-b40)" style={{ mixBlendMode: "screen" }} />
          <path d="M-70,-200 L70,-200 L34,10 L-34,10 Z" fill="#2f5fae" {...line} />
          <path d="M-24,-200 L24,-200 L12,10 L-12,10 Z" fill="#f4f1ea" />
          <path d={`${Array.from({ length: 10 }, (_, k) => {
            const a = (k * Math.PI) / 5 - Math.PI / 2;
            const r = k % 2 ? 62 : 128;
            return `${k ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)},${(96 + Math.sin(a) * r).toFixed(1)}`;
          }).join(" ")} Z`} fill="#f2c230" {...line} />
          <circle cy={96} r={46} fill="#ffe08a" stroke={INK} strokeWidth={5} />
          <circle cy={96} r={128} fill="url(#tn-ballL)" opacity={0.35} />
        </g>
      );
    }
    case "podium":
      return g(
        <g>
          <ellipse cy={6} rx={230} ry={22} fill="#000" opacity={0.4} />
          <rect x={-190} y={-60} width={380} height={60} fill="#5f3b20" {...line} />
          <path d="M-130,-60 L-150,-300 H150 L130,-60 Z" fill="#8a5730" {...line} />
          <path d="M-130,-60 L-150,-300 H150 L130,-60 Z" fill="url(#tn-shL)" />
          <rect x={-90} y={-250} width={180} height={150} fill="none" stroke="#5f3b20" strokeWidth={10} />
          <path d="M-175,-300 L-150,-345 H150 L175,-300 Z" fill="#b57a45" {...line} />
          <path d="M30,-345 q10,-50 -14,-84" fill="none" stroke={INK} strokeWidth={9} />
          <rect x={-2} y={-466} width={36} height={56} rx={16} fill="#9aa3b5" {...line} />
        </g>,
      );
    case "pillar":
      return g(
        <g>
          <ellipse cx={30} cy={6} rx={230} ry={26} fill="#000" opacity={0.5} />
          <rect x={-125} y={-1700} width={250} height={1700} fill="#8a5a33" {...line} strokeWidth={8} />
          {Array.from({ length: 22 }, (_, i) => (
            <path key={i} d={`M${-112 + rnd(i, 3) * 220},${-1690 + rnd(i, 4) * 1500} q${rnd(i, 5) * 14 - 7},60 0,${90 + rnd(i, 6) * 160}`} stroke="#3a2212" strokeWidth={4} opacity={0.4} fill="none" />
          ))}
          <rect x={-125} y={-1700} width={250} height={1700} fill="url(#tn-shL)" />
          <rect x={-155} y={-100} width={310} height={100} fill="#8a5a33" {...line} strokeWidth={8} />
          <rect x={-155} y={-100} width={310} height={100} fill="url(#tn-shL)" />
          {/* 파낸 구멍과 떼어 낸 판자 */}
          <path d="M-78,-420 L64,-432 L72,-176 L-84,-166 Z" fill="#150c08" {...line} strokeWidth={8} />
          <path d="M-66,-404 l34,-8 M-60,-340 l22,80 M56,-410 l-18,70 M-40,-190 l80,-12" stroke="#a8703c" strokeWidth={7} opacity={0.8} />
          <path d="M-84,-166 L72,-176 L86,-152 L-98,-140 Z" fill="#d49a5c" {...line} strokeWidth={5} />
          <g transform="translate(200,0) rotate(10)">
            <rect x={-60} y={-260} width={130} height={260} fill="#a06b3c" {...line} />
            <rect x={-60} y={-260} width={130} height={260} fill="url(#tn-shL)" />
          </g>
          {Array.from({ length: 18 }, (_, i) => (
            <path key={i} d="M0,0 q12,-16 28,-4 q-10,14 -28,4 Z" transform={`translate(${-210 + rnd(i, 7) * 420},${-4 + rnd(i, 8) * 30}) rotate(${rnd(i, 9) * 180})`} fill={["#d9a566", "#b9793f", "#efc78c"][i % 3]} stroke="#4a2b17" strokeWidth={3} />
          ))}
        </g>,
      );
    case "statue":
      return g(
        <g>
          <ellipse cy={8} rx={520} ry={40} fill="#000" opacity={0.35} />
          <rect x={-420} y={-130} width={840} height={130} fill="#b9b2a2" {...line} strokeWidth={10} />
          <rect x={-320} y={-620} width={640} height={490} fill="#cfc8b6" {...line} strokeWidth={10} />
          <rect x={-320} y={-620} width={640} height={490} fill="url(#tn-shL)" />
          <rect x={-210} y={-480} width={420} height={210} fill="#8a7a4a" {...line} strokeWidth={8} />
          {[-430, -380, -330].map((y) => <rect key={y} x={-160} y={y} width={320} height={16} fill="#e6d9a0" />)}
          <g fill="#6f8a80" {...line} strokeWidth={12}>
            <path d="M-120,-620 L-90,-1060 H90 L120,-620 Z" />
            <path d="M-160,-1040 Q-180,-1440 0,-1460 Q180,-1440 160,-1040 Q0,-980 -160,-1040 Z" />
            <path d="M130,-1380 Q260,-1480 230,-1740 L176,-1740 Q190,-1560 90,-1450 Z" />
            <path d="M-130,-1380 Q-230,-1240 -150,-1120 L-100,-1150 Q-150,-1250 -80,-1360 Z" />
            <circle cy={-1570} r={104} />
            <path d="M-116,-1600 Q-110,-1710 10,-1712 Q116,-1706 128,-1620 Q150,-1612 158,-1600 Q20,-1630 -116,-1600 Z" />
          </g>
          <circle cx={204} cy={-1790} r={60} fill="#ffe08a" {...line} strokeWidth={10} />
          <circle cx={204} cy={-1790} r={260} fill="url(#tn-glow)" opacity={0.6 + 0.1 * Math.sin(f / 6)} style={{ mixBlendMode: "screen" }} />
        </g>,
      );
    case "fountain":
      return g(
        <g>
          <ellipse cy={10} rx={480} ry={60} fill="#8f98a6" {...line} strokeWidth={9} />
          <ellipse cy={-50} rx={470} ry={56} fill="#6fb6e0" {...line} strokeWidth={9} />
          <rect x={-46} y={-400} width={92} height={350} fill="#aeb6c2" {...line} />
          <ellipse cy={-400} rx={210} ry={36} fill="#8f98a6" {...line} />
          {Array.from({ length: 20 }, (_, i) => {
            const q = ((f * 1.6 + i * 9) % 45) / 45;
            const sg = i % 2 ? 1 : -1;
            return <circle key={i} cx={sg * q * 260} cy={-430 - Math.sin(q * Math.PI) * 170 + q * 340} r={13} fill="#dff2ff" opacity={0.85} />;
          })}
        </g>,
      );
    case "gears": {
      const pop = interpolate(f, [0, 10, 14], [0, 1.1, 1], clamp);
      const cog = (x: number, y: number, r: number, n: number, col: string, rot: number) => (
        <g transform={`translate(${x},${y}) rotate(${rot})`}>
          {Array.from({ length: n }, (_, k) => <rect key={k} x={-r * 0.13} y={-r * 1.17} width={r * 0.26} height={r * 0.34} rx={4} fill={col} stroke={INK} strokeWidth={6} transform={`rotate(${(360 / n) * k})`} />)}
          <circle r={r} fill={col} stroke={INK} strokeWidth={8} />
          <circle r={r} fill="url(#tn-ballL)" opacity={0.7} />
          <circle r={r * 0.55} fill={tone(col, -0.4)} stroke={INK} strokeWidth={6} />
          <rect x={-r * 0.55} y={-8} width={r * 1.1} height={16} fill={col} />
          <rect x={-8} y={-r * 0.55} width={16} height={r * 1.1} fill={col} />
          <circle r={r * 0.17} fill="#2a2a32" stroke={INK} strokeWidth={5} />
        </g>
      );
      return (
        <g transform={`translate(${p.x * W},${OVER_Y}) scale(${pop})`}>
          <circle r={300} fill="url(#tn-glow)" opacity={0.35} style={{ mixBlendMode: "screen" }} />
          {cog(-70, 30, 130, 12, "#d9a441", f * 2)}
          {cog(106, -66, 84, 8, "#aeb6c2", -f * 3 + 12)}
          {cog(84, 120, 62, 7, "#c9713a", -f * 4.2)}
        </g>
      );
    }
    case "object": {
      const body = p.icon ? (OBJECTS as Record<string, string>)[p.icon] : undefined;
      if (!body) return null;
      const pop = interpolate(f, [0, 9, 14], [0, 1.16, 1], clamp);
      const size = 330 * (p.scale ?? 1);
      return (
        <g transform={`translate(${p.x * W},${OVER_Y + Math.sin(f / 13) * 14}) rotate(${Math.sin(f / 19) * 4}) scale(${pop})`}>
          <circle r={size * 0.95} fill="url(#tn-glow)" opacity={0.42} style={{ mixBlendMode: "screen" }} />
          <svg x={-size / 2} y={-size / 2} width={size} height={size} viewBox="0 0 32 32" style={{ overflow: "visible", filter: "drop-shadow(0 0 1px #12121a) drop-shadow(0 0 1px #12121a) drop-shadow(0 10px 14px rgba(0,0,0,.45))" }} dangerouslySetInnerHTML={{ __html: body }} />
        </g>
      );
    }
    case "magnifier":
      return (
        <g transform={`translate(${p.x * W + Math.sin(f / 14) * 70},${OVER_Y - 20 + Math.cos(f / 11) * 30}) rotate(-22) scale(${OVER_S})`}>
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


type Hat = "flat" | "beanie" | "cap" | "wig" | "fedora" | "helmet" | "bun" | "hair" | "sailor" | "none";
interface RoleLook {
  top: string;
  pants: string;
  shoe: string;
  hat: Hat;
  hatColor?: string;
  long?: boolean;
  skin: string;
  size?: number;
}
const DARK = "#171926";
const ROLE: Record<ToonRole, RoleLook> = {
  man: { top: "#3f74c4", pants: "#2c3350", shoe: "#3a2a22", hat: "hair", skin: "#f3cba2" },
  woman: { top: "#c8527f", pants: "#7a2f52", shoe: "#5a2238", hat: "bun", long: true, skin: "#f6d3ae" },
  thief: { top: "#ecebe6", pants: "#22222e", shoe: "#101018", hat: "beanie", skin: "#f0c79c" },
  police: { top: "#23408a", pants: "#172a5c", shoe: "#101018", hat: "cap", skin: "#f3cba2" },
  judge: { top: "#22222c", pants: "#15151c", shoe: "#101018", hat: "wig", long: true, skin: "#f1c9a4" },
  detective: { top: "#b08a52", pants: "#4a3a2a", shoe: "#2a1c12", hat: "fedora", long: true, skin: "#f0c79c" },
  worker: { top: "#e08a2a", pants: "#3c4660", shoe: "#3a2a22", hat: "helmet", skin: "#eec092" },
  shadow: { top: DARK, pants: DARK, shoe: DARK, hat: "none", skin: DARK },
  doctor: { top: "#f1f3f5", pants: "#3c4660", shoe: "#2a2a36", hat: "hair", hatColor: "#2a2a30", long: true, skin: "#f3cba2" },
  soldier: { top: "#5d6b3f", pants: "#4a5532", shoe: "#2a2418", hat: "helmet", hatColor: "#55633a", skin: "#eec092" },
  sailor: { top: "#f1f3f5", pants: "#1f2f5c", shoe: "#101018", hat: "sailor", skin: "#f0c79c" },
  elder: { top: "#8a7a66", pants: "#4a4450", shoe: "#3a2a22", hat: "hair", hatColor: "#d9d9de", skin: "#eec8a6", size: 0.94 },
  child: { top: "#f2b632", pants: "#3f6fb5", shoe: "#c9402f", hat: "hair", hatColor: "#3a2a22", skin: "#f8d6b4", size: 0.68 },
  farmer: { top: "#9a6a44", pants: "#3f5f8a", shoe: "#3a2a22", hat: "fedora", hatColor: "#d9b25a", skin: "#e8b98a" },
  pilot: { top: "#2a3350", pants: "#1c2238", shoe: "#101018", hat: "cap", hatColor: "#1c2238", skin: "#f3cba2" },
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
  const zc = z - cz(cam);
  const s = sOf(zc) * (a.scale ?? 1) * (ROLE[a.role].size ?? 1);
  const xN = lerp(a.x, a.toX ?? a.x, t);
  const travelling = (a.toX !== undefined || a.toZ !== undefined) && t < 1;
  const dir = a.toX !== undefined ? Math.sign(a.toX - a.x) || 1 : a.x > 0.5 ? -1 : 1;
  // 1960년 이전의 일꾼: 납작모자·조끼·셔츠
  const oldWorker = !!a.old && a.role === "worker";
  const R: RoleLook = oldWorker ? { ...ROLE.worker, top: "#d8d0bc", pants: "#4a4038", hat: "flat", hatColor: "#5d5143" } : a.old && a.role === "woman" ? { ...ROLE.woman, top: "#8a4f58", pants: "#4a2f38" } : a.old && a.role === "man" ? { ...ROLE.man, top: "#4f5a6b", pants: "#33343c" } : ROLE[a.role];
  const sleeve = a.role === "thief" ? "#22222e" : R.top;
  const sil = a.role === "shadow";
  const cyc = a.pose === "walk" || a.pose === "run" || a.pose === "sneak" || a.pose === "carry" || a.pose === "rescue";
  const moving = cyc && (travelling || (a.toX === undefined && a.toZ === undefined));
  const speed = a.pose === "run" ? 2.1 : a.pose === "sneak" ? 5.5 : 3.6;
  const ph = f / speed + i * 1.7;
  const sn = moving ? Math.sin(ph) : 0;
  const cs = moving ? Math.cos(ph) : 0;
  const stride = a.pose === "run" ? 104 : a.pose === "sneak" ? 56 : 60;
  const lift = a.pose === "run" ? 54 : a.pose === "sneak" ? 34 : 24;
  const crouch = a.pose === "sneak" ? 30 : a.pose === "run" ? 10 : 0;
  const bob = moving ? -Math.abs(cs) * (a.pose === "run" ? 16 : 7) : Math.sin(f / 16 + i) * 2.5;
  const jump = a.pose === "cheer" ? -Math.abs(Math.sin(f / 5 + i)) * 52 : 0;
  const squash = a.pose === "cheer" ? 1 + Math.max(0, 0.06 - Math.abs(Math.sin(f / 5 + i)) * 0.3) : 1;
  const shake = a.pose === "shock" ? Math.sin(f * 1.7) * 4 : 0;
  const lean = a.pose === "run" ? 16 : a.pose === "sneak" ? 20 : a.pose === "carry" ? 9 : a.pose === "rescue" ? 13 : a.pose === "shock" ? -9 : a.pose === "point" ? 3 : a.pose === "work" ? 15 : a.pose === "crouch" ? 30 : a.pose === "mourn" ? 7 : a.role === "elder" ? 7 : 0;

  const low = a.pose === "work" ? 100 : a.pose === "sit" ? 74 : a.pose === "crouch" ? 124 : 0;
  const hip: V2 = { x: 0, y: -205 + low + crouch + bob };
  // 발(가까운 쪽 = A, 먼 쪽 = B)
  const footA: V2 = moving ? { x: sn * stride, y: -Math.max(0, cs) * lift } : { x: 24, y: 0 };
  const footB: V2 = moving ? { x: -sn * stride, y: -Math.max(0, -cs) * lift } : { x: -22, y: 0 };
  // 서 있을 때는 다리를 거의 펴서(무릎이 굽어 엉거주춤해 보이던 것) 그린다
  const seg = a.pose === "walk" ? 101 : moving ? 110 : 95.6;
  const legA = ik({ x: 8, y: hip.y }, { x: footA.x, y: footA.y - 14 }, seg, seg, -1);
  const legB = ik({ x: -8, y: hip.y }, { x: footB.x, y: footB.y - 14 }, seg, seg, -1);
  // 무릎 꿇기·앉기·웅크리기: 다리 모양을 정해 둔다
  const fix = (k: V2[], g: V2[]) => {
    [legA[0], legA[1]] = k;
    [legB[0], legB[1]] = g;
  };
  if (a.pose === "work") fix([{ x: 84, y: -112 }, { x: 74, y: -14 }], [{ x: -6, y: -20 }, { x: -104, y: -16 }]);
  if (a.pose === "sit") fix([{ x: 92, y: -126 }, { x: 88, y: -14 }], [{ x: 72, y: -122 }, { x: 60, y: -14 }]);
  if (a.pose === "crouch") fix([{ x: 82, y: -106 }, { x: 46, y: -14 }], [{ x: 62, y: -92 }, { x: -6, y: -14 }]);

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
  if (a.pose === "rescue") {
    hA = { x: 14, y: -26 };
    hB = { x: -20, y: -10 };
    bA = 1;
    bB = 1;
  }
  if (a.pose === "think") {
    hA = { x: 44, y: -168 + Math.sin(f / 18) * 3 };
    hB = { x: 30, y: -84 };
    bA = 1;
    bB = -1;
  }
  if (a.pose === "talk") {
    hA = { x: 112 + Math.sin(f / 7) * 10, y: -112 + Math.sin(f / 5) * 20 };
    bA = 1;
  }
  if (a.pose === "read") {
    hA = { x: 92, y: -118 };
    hB = { x: 70, y: -104 };
    bA = 1;
    bB = 1;
  }
  if (a.pose === "wave") {
    hA = { x: 116 + Math.sin(f / 3) * 24, y: -236 };
    bA = 1;
  }
  // 망치질: 천천히 들었다가 빠르게 내리친다
  const beat = ((f + i * 9) % 20) / 20;
  const swing = beat < 0.62 ? beat / 0.62 : 1 - (beat - 0.62) / 0.14;
  const hit = Math.max(0, Math.min(1, swing));
  if (a.pose === "work") {
    hA = { x: 118, y: -84 };
    hB = { x: lerp(104, 34, hit), y: lerp(-112, -218, hit) };
    bA = 1;
    bB = 1;
  }
  if (a.pose === "sit") {
    hA = { x: 84, y: -14 };
    hB = { x: 62, y: -10 };
  }
  if (a.pose === "crouch") {
    hA = { x: 84, y: -62 };
    hB = { x: 70, y: -40 };
  }
  if (a.pose === "mourn") {
    hA = { x: 36, y: -58 };
    hB = { x: 26, y: -52 };
    bA = 1;
    bB = -1;
  }
  if (a.pose === "speech") {
    hA = { x: 146 + Math.sin(f / 6) * 12, y: -176 + Math.sin(f / 4.3) * 34 };
    hB = { x: 66, y: -70 };
    bA = 1;
    bB = 1;
  }
  const armA = ik(shA, hA, 74, 74, bA);
  const armB = ik(shB, hB, 74, 74, bB);

  const face = a.face ?? "neutral";
  const blink = a.pose === "mourn" || (f + i * 37) % 96 < 4;
  const speaking = a.pose === "talk" || a.pose === "speech" || a.pose === "point";
  const mouthOpen = speaking ? Math.abs(Math.sin(f / 2.6 + i)) * (0.5 + 0.5 * Math.abs(Math.sin(f / 9))) : 0;
  const X = VPX + (((xN - 0.5) * W) / sOf(z) - cam.x) * sOf(zc) + shake;
  const Y = yOf(zc) - (a.h ?? 0) * sOf(zc);
  // 빛이 화면 왼쪽에서 오면, 몸이 좌우로 뒤집힌 인물은 음영도 뒤집는다
  const litLeft = (L.key === "left") === (dir === 1);
  const shd = litLeft ? "url(#tn-shL)" : "url(#tn-shR)";
  const ball = litLeft ? "url(#tn-ballL)" : "url(#tn-ballR)";
  const shDir = L.key === "left" ? 1 : -1;
  const headTilt = a.pose === "shock" ? -8 : a.pose === "sneak" ? -14 : a.pose === "run" ? -8 : a.pose === "read" ? 10 : a.pose === "think" ? 6 : a.pose === "mourn" ? 20 : a.pose === "crouch" ? -16 : a.pose === "work" ? 6 : sn * 2.5 + Math.sin(f / 20 + i) * 1.5;
  const mask = a.role === "thief";
  const eyeInk = INK;

  return (
    <g>
      {/* 바닥 그림자: 빛 반대쪽으로 늘어짐 */}
      <ellipse cx={X + shDir * 60 * s * L.shadowLen} cy={Y + 6 * s} rx={(96 + 70 * L.shadowLen) * s} ry={(17 + jump * 0.08) * s} fill="#000" opacity={L.shadow * (1 + jump / 160)} filter="url(#tn-b8)" />
      <g transform={`translate(${X},${Y + jump}) scale(${s * dir},${s})`}>
        {a.pose === "sit" ? (
          <g>
            <path d="M-62,-96 L-70,0 M58,-96 L66,0" stroke={INK} strokeWidth={26} strokeLinecap="round" />
            <path d="M-62,-96 L-70,0 M58,-96 L66,0" stroke="#7a5230" strokeWidth={15} strokeLinecap="round" />
            <rect x={-82} y={-112} width={164} height={24} rx={6} fill="#a8743f" {...line} />
          </g>
        ) : null}
        {/* 먼 쪽 다리 */}
        <Limb p={[{ x: -8, y: hip.y }, legB[0], legB[1]]} w={34} color={R.pants} far />
        <ellipse cx={legB[1].x + 16} cy={legB[1].y + 8} rx={34} ry={15} fill={tone(R.shoe, -0.3)} {...line} strokeWidth={5} />
        <g transform={`translate(${hip.x},${hip.y}) rotate(${lean}) scale(1,${squash})`}>
          {/* 등에 멘 자루 */}
          {a.pose === "carry" ? (
            <g transform={`translate(-78,-20) rotate(${-14 + sn * 5})`}>
              <Sack s={0.95} mark={a.role === "thief"} />
            </g>
          ) : null}
          {/* 등에 업힌 사람(눈을 감고 기대어 있음) */}
          {a.pose === "rescue" ? (
            <g transform={`translate(-84,-62) rotate(${4 + sn * 2})`}>
              <Limb p={[{ x: -6, y: 6 }, { x: 44, y: 40 }, { x: 30, y: 104 }]} w={30} color="#5a5f56" far />
              <path d={TORSO} fill="#7a8072" {...line} />
              <path d={TORSO} fill={shd} />
              <g transform="translate(-14,-206) rotate(10)">
                <circle r={66} fill="#e8bd94" {...line} strokeWidth={6} />
                <circle r={66} fill={ball} />
                <path d="M-68,-14 Q-62,-86 0,-88 Q62,-86 66,-22 Q10,-44 -68,-14 Z" fill="#4a3a2c" {...line} strokeWidth={5} />
                <path d="M8,2 q10,8 20,0 M38,0 q9,7 17,-1" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
              </g>
            </g>
          ) : null}
          {/* 먼 쪽 팔 */}
          <Limb p={[shB, armB[0], armB[1]]} w={26} color={sleeve} far />
          <circle cx={armB[1].x} cy={armB[1].y} r={17} fill={tone(R.skin, -0.3)} {...line} strokeWidth={5} />
          {a.pose === "work" ? (
            <g transform={`translate(${armB[1].x},${armB[1].y}) rotate(${lerp(74, -18, hit)})`}>
              <rect x={-8} y={-96} width={16} height={128} rx={6} fill="#b9743a" {...line} strokeWidth={5} />
              <rect x={-40} y={-126} width={80} height={38} rx={7} fill="#8a93a0" {...line} strokeWidth={5} />
              <rect x={-32} y={-120} width={64} height={8} fill="#fff" opacity={0.5} />
              <circle r={17} fill={tone(R.skin, -0.2)} {...line} strokeWidth={5} />
            </g>
          ) : null}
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
              <path d={`M-48,0 L${-62 - sn * 8},${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 60 : 128} Q0,${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 74 : 146} ${62 + sn * 8},${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 60 : 128} L48,0 Z`} fill={R.top} {...line} />
              <path d={`M-48,0 L${-62 - sn * 8},${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 60 : 128} Q0,${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 74 : 146} ${62 + sn * 8},${a.pose === "sit" || a.pose === "work" || a.pose === "crouch" ? 60 : 128} L48,0 Z`} fill={shd} />
            </g>
          ) : null}
          {/* 몸통 */}
          <path d={TORSO} fill={R.top} {...line} />
          <g clipPath="url(#tn-torso)">
            {a.role === "thief"
              ? [0, 1, 2, 3, 4].map((k) => <rect key={k} x={-70} y={-136 + k * 32} width={140} height={15} fill="#22222e" />)
              : null}
            {oldWorker ? (
              <g>
                <path d="M-46,10 L-54,-112 Q-54,-144 -30,-144 L2,-66 L34,-144 Q54,-144 54,-112 L46,10 Q0,26 -46,10 Z" fill="#5a4636" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
                <path d="M2,-66 L2,16" stroke={INK} strokeWidth={4} />
                {[-46, -20, 4].map((y) => (
                  <circle key={y} cx={12} cy={y} r={4.5} fill="#d9b36c" />
                ))}
                <path d="M-40,-34 h26 M20,-34 h22" stroke="#2c211a" strokeWidth={5} strokeLinecap="round" />
              </g>
            ) : null}
            {a.role === "worker" && !oldWorker ? (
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
            {a.role === "doctor" ? (
              <g>
                <path d="M-8,-146 L10,-70 L30,-146 Z" fill="#7fc4c0" />
                <line x1={10} y1={-70} x2={8} y2={20} stroke={INK} strokeWidth={4} opacity={0.4} />
                <path d="M-14,-140 Q-30,-70 6,-58" fill="none" stroke="#3a3f52" strokeWidth={6} />
                <circle cx={8} cy={-56} r={9} fill="#c9ccd9" stroke={INK} strokeWidth={3} />
              </g>
            ) : null}
            {a.role === "sailor" ? <path d="M-30,-146 L10,-90 L44,-146 Z" fill="#1f2f5c" /> : null}
            {a.role === "soldier" ? (
              <g>
                <rect x={-70} y={-18} width={140} height={16} fill="#3a4326" />
                <rect x={-4} y={-110} width={34} height={26} rx={4} fill="#4a5532" stroke={INK} strokeWidth={3} />
              </g>
            ) : null}
            {a.role === "farmer" ? (
              <g fill="#3f5f8a">
                <rect x={-36} y={-90} width={76} height={110} />
                <rect x={-34} y={-150} width={14} height={70} />
                <rect x={22} y={-150} width={14} height={70} />
              </g>
            ) : null}
            {a.role === "pilot" ? (
              <g>
                <path d="M-4,-146 L12,-96 L28,-146 Z" fill="#f4f1ea" />
                <path d="M2,-112 l14,-8 l14,8 l-14,8 Z" fill="#e9c36a" />
                {[0, 1].map((k) => (
                  <circle key={k} cx={12} cy={-70 + k * 26} r={4.5} fill="#e9c36a" />
                ))}
              </g>
            ) : null}
            {a.role === "elder" ? <line x1={10} y1={-146} x2={8} y2={20} stroke={INK} strokeWidth={4} opacity={0.4} /> : null}
            <path d={TORSO} fill={shd} />
          </g>
          {/* 목 */}
          <rect x={-13} y={-166} width={30} height={30} rx={10} fill={tone(R.skin, -0.18)} />
          {/* 머리 */}
          <g transform={`translate(8,-216) rotate(${headTilt}) scale(0.82)`}>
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
                  const ry = face === "scared" ? er * 1.5 : face === "sly" ? er * 0.62 : face === "sad" ? er * 0.85 : er * 1.12;
                  const pr = face === "scared" ? 5.5 : 8;
                  return (
                    <g key={k}>
                      <ellipse cx={ex} cy={-4} rx={er} ry={ry} fill="#fff" stroke={mask ? "none" : INK} strokeWidth={3.5} />
                      <circle cx={ex + 4 + Math.sin(f / 31 + i) * 1.6} cy={face === "sly" ? -3 : -2} r={Math.min(pr, ry - 1)} fill={mask ? eyeInk : "#4a2f20"} />
                      <circle cx={ex + 4 + Math.sin(f / 31 + i) * 1.6} cy={face === "sly" ? -3 : -2} r={Math.min(pr, ry - 1) * 0.55} fill={eyeInk} />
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
            ) : face === "scared" || face === "sad" ? (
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
            {speaking && face !== "scared" ? (
              <ellipse cx={36} cy={46} rx={17} ry={4 + mouthOpen * 15} fill="#5a1f1f" stroke={INK} strokeWidth={5} />
            ) : face === "scared" && (a.pose === "work" || a.pose === "sneak" || a.pose === "think") ? (
              // 몰래 움직일 때: 입을 꾹 다물고 긴장한 얼굴
              <path d="M18,50 q8,-7 16,0 q8,7 16,0" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
            ) : face === "scared" ? (
              <ellipse cx={36} cy={48} rx={15} ry={19 + Math.sin(f / 3) * 3} fill="#5a1f1f" stroke={INK} strokeWidth={4} />
            ) : face === "happy" ? (
              <path d="M8,36 Q36,74 62,34 Z" fill="#5a1f1f" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
            ) : face === "sly" ? (
              <path d="M14,44 q26,18 50,-8" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            ) : face === "angry" || face === "sad" ? (
              <path d="M12,54 q24,-22 48,0" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            ) : (
              <path d="M19,48 q17,1 34,0" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
            )}
            {/* 머리·모자 */}
            {R.hat === "hair" ? <path d="M-84,-8 Q-92,-92 0,-90 Q80,-90 84,-30 Q40,-66 -30,-52 Q-66,-44 -84,-8 Z" fill={R.hatColor ?? "#4a3426"} {...line} /> : null}
            {R.hat === "sailor" ? (
              <g>
                <path d="M-88,-44 Q-96,-112 0,-112 Q96,-112 88,-44 Z" fill="#f4f6fa" {...line} />
                <rect x={-88} y={-64} width={176} height={22} fill="#1f2f5c" stroke={INK} strokeWidth={4} />
              </g>
            ) : null}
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
                <path d="M-84,-44 Q-90,-124 0,-122 Q90,-124 86,-44 Z" fill={R.hatColor ?? "#23408a"} {...line} />
                <path d="M-84,-44 Q-90,-124 0,-122 Q90,-124 86,-44 Z" fill={ball} />
                <path d="M-10,-50 h112 q22,16 -8,26 h-96 Z" fill="#101a3c" {...line} />
                <rect x={-86} y={-62} width={172} height={18} fill="#101a3c" />
                <path d="M30,-104 l14,6 v14 q0,10 -14,16 q-14,-6 -14,-16 v-14 Z" fill="#f2c230" stroke={INK} strokeWidth={3} />
              </g>
            ) : null}
            {R.hat === "fedora" ? (
              <g>
                <path d="M-62,-58 Q-66,-140 0,-132 Q66,-140 62,-58 Z" fill={R.hatColor ?? "#6b4a25"} {...line} />
                <path d="M-62,-58 Q-66,-140 0,-132 Q66,-140 62,-58 Z" fill={ball} />
                <rect x={-62} y={-78} width={124} height={18} fill="#2a1c12" />
                <path d="M-124,-52 Q0,-82 132,-50 Q110,-28 0,-34 Q-110,-28 -124,-52 Z" fill={R.hatColor ? tone(R.hatColor, 0.12) : "#7d5a30"} {...line} />
              </g>
            ) : null}
            {R.hat === "flat" ? (
              <g>
                <path d="M-84,-4 Q-94,-60 -60,-70 L40,-66 Q10,-52 -30,-44 Q-62,-34 -70,14 Z" fill="#4a3426" {...line} />
                <path d="M-96,-42 Q-104,-116 -10,-122 Q84,-120 92,-58 Q128,-52 132,-36 Q90,-42 50,-42 Q-30,-52 -96,-42 Z" fill={R.hatColor} {...line} />
                <path d="M-84,-58 Q0,-74 90,-58" fill="none" stroke={INK} strokeWidth={4} opacity={0.6} />
                <path d="M-70,-88 Q-40,-112 0,-112" fill="none" stroke="#fff" strokeWidth={6} opacity={0.22} strokeLinecap="round" />
              </g>
            ) : null}
            {R.hat === "helmet" ? (
              <g>
                <path d="M-88,-34 Q-86,-128 0,-128 Q86,-128 88,-34 Z" fill={R.hatColor ?? "#ffd400"} {...line} />
                <path d="M-88,-34 Q-86,-128 0,-128 Q86,-128 88,-34 Z" fill={ball} />
                <path d="M-96,-36 h206 q10,18 -14,20 h-192 Z" fill={R.hatColor ? tone(R.hatColor, -0.15) : "#f2c230"} {...line} />
                <rect x={-8} y={-128} width={16} height={92} fill="#fff" opacity={0.3} />
              </g>
            ) : null}
            {/* 그림자 인물: 얼굴 없음 */}
            {sil ? (
              <g>
                <circle r={86} fill={DARK} />
                <circle r={86} fill={ball} opacity={0.7} />
                <path d="M-70,-40 Q0,-110 74,-36" fill="none" stroke={L.rim} strokeWidth={6} opacity={0.5} strokeLinecap="round" />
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
          {/* 업힌 사람의 팔이 어깨 너머로, 다리는 옆구리로 */}
          {a.pose === "rescue" ? (
            <g>
              <Limb p={[{ x: -70, y: -168 }, { x: -6, y: -140 }, { x: 44, y: -96 }]} w={24} color="#7a8072" />
              <circle cx={46} cy={-90} r={15} fill="#e8bd94" {...line} strokeWidth={5} />
              <Limb p={[{ x: -76, y: -46 }, { x: 34, y: -30 }, { x: 20, y: 46 }]} w={30} color="#5a5f56" />
              <ellipse cx={30} cy={60} rx={28} ry={14} fill="#2a2418" {...line} strokeWidth={5} />
            </g>
          ) : null}
          {/* 가까운 쪽 팔 */}
          <Limb p={[shA, armA[0], armA[1]]} w={28} color={sleeve} />
          <g transform={`translate(${armA[1].x},${armA[1].y})`}>
            {a.pose === "work" ? (
              <g transform="rotate(4)">
                <rect x={-22} y={-10} width={56} height={20} rx={8} fill="#b9743a" {...line} strokeWidth={5} />
                <rect x={34} y={-6} width={66} height={12} fill="#cfd6de" {...line} strokeWidth={4} />
                {beat > 0.72 && beat < 0.98
                  ? [0, 1, 2, 3, 4].map((k) => <path key={k} d="M0,0 l12,-5 l3,10 Z" transform={`translate(${100 - (beat - 0.72) * (160 + k * 90)},${-(beat - 0.72) * (k * 90 - 120)}) rotate(${k * 70})`} fill="#efc78c" stroke="#4a2b17" strokeWidth={2.5} />)
                  : null}
              </g>
            ) : null}
            <path d="M-6,-17 Q4,-34 14,-26 Q20,-18 12,-10" fill={R.skin} {...line} strokeWidth={5} />
            <rect x={-18} y={-17} width={38} height={35} rx={15} fill={R.skin} {...line} strokeWidth={5} />
            <path d="M6,-4 H19 M6,5 H19" stroke={sil ? "none" : tone(R.skin, -0.35)} strokeWidth={3} strokeLinecap="round" />
            {a.pose === "point" ? <rect x={10} y={-7} width={30} height={13} rx={6} fill={R.skin} {...line} strokeWidth={4} /> : null}
            {a.pose === "read" ? (
              <g transform="translate(-6,-44) rotate(-8)">
                <rect x={-50} y={-58} width={100} height={124} rx={4} fill="#f4efe0" {...line} strokeWidth={5} />
                {[0, 1, 2, 3].map((k) => (
                  <rect key={k} x={-34} y={-36 + k * 24} width={k === 3 ? 40 : 68} height={7} fill="#8c93b0" />
                ))}
              </g>
            ) : null}
          </g>
        </g>
      </g>
    </g>
  );
};

/* ───────────────────────── 공기·앞쪽 ───────────────────────── */

const Atmos: React.FC<{ place: ToonPlace; f: number; cam: Cam; L: Light }> = ({ place, f, cam, L }) => {
  const indoor = isIndoor(place);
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
      {place === "snow-mountain"
        ? Array.from({ length: 70 }, (_, i) => {
            const d = 0.5 + rnd(i, 41) * 2;
            const y = (rnd(i, 42) * H + f * (2.2 + rnd(i, 43) * 3) * d) % H;
            const x = (((rnd(i, 44) * W + Math.sin(f / 22 + i) * 30 - f * 0.6 * d - cam.x * d) % W) + W) % W;
            return <circle key={i} cx={x} cy={y} r={2.2 * d + 1} fill="#fff" opacity={0.75} filter={d > 1.9 ? "url(#tn-b3)" : undefined} />;
          })
        : null}
      {/* 빛 번짐 */}
      {L.bloom ? <Glow x={L.bloom.x - cam.x * L.bloom.par} y={L.bloom.y} r={L.bloom.r} color={L.bloom.color} o={indoor ? 0.35 : 0.42} /> : null}
    </g>
  );
};

/** 카메라 바로 앞의 흐릿한 물체(초점이 인물에 맞은 느낌) */
const Foreground: React.FC<{ place: ToonPlace; f: number; cam: Cam }> = ({ place, f, cam }) => {
  const sh = -cam.x * 2.4;
  const col = place === "field-day" ? "#143a22" : place === "farm-dusk" ? "#1c0f1c" : place === "snow-mountain" ? "#dfe8f5" : place === "desert-day" ? "#7a5226" : place === "cliff-day" ? "#4a3a26" : place === "mountain-day" ? "#2f3a24" : place === "battlefield" ? "#171014" : place === "sea-day" ? "#6a5a36" : place === "city-day" ? "#2a2e3a" : "#04060f";
  const bare = place === "snow-mountain" || place === "cliff-day" || place === "battlefield" || place === "mountain-day" || place === "desert-day" || isSea(place) || place === "city-day" || place === "street-night" || place === "camp-night" || place === "border-night" || place === "ruins-day" || place === "airfield-day" || place === "airfield-night";
  return (
    <g>
      <g filter="url(#tn-b18)" opacity={0.95}>
        {/* 아래 풀숲 */}
        {Array.from({ length: 16 }, (_, i) => {
          const x = (i < 8 ? -80 + i * 44 : 760 + (i - 8) * 48) + sh;
          const h = (210 + rnd(i, 51) * 260) * (bare ? 0.45 : 1);
          const sw = bare ? 0 : Math.sin(f / 18 + i) * 16;
          return <path key={i} d={`M${x - 30},${H + 20} Q${x + sw * 0.4},${H - h * 0.6} ${x + sw},${H - h} Q${x + 16 + sw * 0.4},${H - h * 0.5} ${x + 34},${H + 20} Z`} fill={col} />;
        })}
        {/* 위 나뭇가지 */}
        <g opacity={bare ? 0 : 1} transform={`translate(${sh * 0.8},0) rotate(${Math.sin(f / 26) * 1.6},1080,0)`}>
          <path d="M1250,-40 Q1000,60 760,40" fill="none" stroke={col} strokeWidth={30} strokeLinecap="round" />
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse key={i} cx={1180 - i * 36} cy={30 + rnd(i, 61) * 110} rx={64} ry={28} transform={`rotate(${-30 + rnd(i, 62) * 60},${1180 - i * 36},${60})`} fill={col} />
          ))}
        </g>
      </g>
    </g>
  );
};

/** 깊이 방향 카메라가 먹는 장소(바닥이 세계 좌표로 그려진 곳) */
const DOLLY_OUT: readonly ToonPlace[] = ["field-day", "farm-dusk", "forest-night", "snow-mountain", "desert-day", "mountain-day", "battlefield", "camp-night", "border-night", "ruins-day", "airfield-day", "airfield-night"];

/** 만화 장면 한 컷. sceneOffset: 같은 장면이 여러 컷에 이어질 때 장면 첫 컷부터 지난 프레임, sceneFrames: 장면 전체 길이 */
export const ToonScene: React.FC<{ spec: ToonSpec; sceneOffset: number; sceneFrames: number }> = ({ spec, sceneOffset, sceneFrames }) => {
  const frame = useCurrentFrame() + sceneOffset;
  const { fps } = useVideoConfig();
  const lead = spec.lead ? Math.min(Math.round(fps * 2), Math.round(sceneFrames * 0.45)) : 0;
  if (!spec.lead || !lead) return <ToonShotView spec={spec} f={frame} frames={sceneFrames} />;
  if (frame < lead) return <ToonShotView spec={spec.lead} f={frame} frames={lead} />;
  return <ToonShotView spec={spec} f={frame - lead} frames={sceneFrames - lead} />;
};

const ToonShotView: React.FC<{ spec: ToonSpec; f: number; frames: number }> = ({ spec, f, frames: sceneFrames }) => {
  const { fps } = useVideoConfig();
  const total = Math.max(fps, sceneFrames);
  const p = interpolate(f, [0, total], [0, 1], { extrapolateRight: "clamp" });
  const mode = spec.cam ?? "right";
  const indoor = isIndoor(spec.place);
  const aerial = spec.place === "aerial-day" || spec.place === "aerial-night";
  const deep = indoor || aerial || spec.place === "plaza-day" || spec.place === "plaza-night" || DOLLY_OUT.includes(spec.place);
  const shot = spec.shot ?? "wide";
  const e = ease(p);
  // 처음에 확 물러나거나 다가간 뒤 천천히 이어지는 움직임
  const swoop = interpolate(f, [0, total * 0.92], [0, 1], { ...clamp, easing: Easing.bezier(0.35, 0, 0.3, 1) });

  // 연설: 말하는 사람은 멀리 단상 위, 앞은 청중의 뒷모습
  const stage = spec.crowd === "audience" && spec.actors[0]?.pose === "speech";
  const actors: ToonActor[] = stage
    ? spec.actors.slice(0, 1).map((a) => ({ ...a, x: 0.5, toX: undefined, z: 2.3, h: indoor ? 130 : 200 }))
    : spec.actors;

  // ① 앞뒤 이동(깊이)
  let camZ = 0;
  let zoom = 1;
  let focusY = 700;
  const [zs, ze] = stage ? [-0.5, 1.5] : mode === "reveal" ? [0.06, shot === "epic" ? (actors.length > 1 ? -0.95 : -1.35) : -0.6] : mode === "dolly" ? [shot === "epic" ? -1.5 : -1.0, -0.02] : shot === "epic" ? [-1.35, -1.05] : shot === "wide" ? [-0.42, -0.2] : [-0.08, 0.02];
  const zt = mode === "reveal" || mode === "dolly" ? swoop : e;
  if (deep) camZ = lerp(zs, ze, zt) + (mode === "reveal" ? -0.12 : 0.06) * p;
  else zoom = mode === "reveal" ? lerp(1.9, 1.02, swoop) : mode === "dolly" ? lerp(1.02, 1.75, swoop) : lerp(1.02, 1.1, e);
  // ② 화면 안에서 당기기: 세로 화면 아래가 빈 바닥으로 남지 않게 기본도 조금 당긴다
  if (deep && !aerial) zoom = 1.16;
  if (shot === "medium") zoom = Math.max(zoom, lerp(1.85, 2.05, e));
  if (shot === "close") zoom = lerp(2.95, 3.3, e);
  if (mode === "tilt") {
    zoom = Math.max(zoom, lerp(1.5, 1.16, e));
    focusY = lerp(160, 790, swoop);
  }
  // 짧은 컷(첫 2초 미리 보기)에서는 바로 터지게
  const fxTotal = spec.fx === "explosion" && total <= fps * 2 ? total * 0.5 : total;
  const [jx, jy] = shakeOf(spec.fx, f, fxTotal);
  if (spec.fx === "explosion") zoom = Math.max(zoom, 1.06);

  const side = mode === "left" ? -1 : mode === "right" ? 1 : 0.35;
  const cam: Cam = { x: side * lerp(-95, 95, p), z: camZ };
  const L0 = LIGHTS[spec.place];
  const flip = !!spec.flip;
  // 배경을 뒤집으면 빛도 반대쪽에서 온다
  const L: Light = flip ? { ...L0, key: L0.key === "left" ? "right" : "left", bloom: L0.bloom ? { ...L0.bloom, x: W - L0.bloom.x } : undefined } : L0;
  const bgCam: Cam = flip ? { x: -cam.x, z: camZ } : cam;
  const mirror = (el: React.ReactNode, key: string) =>
    flip ? (
      <g key={key} transform={`translate(${W},0) scale(-1,1)`}>
        {el}
      </g>
    ) : (
      el
    );

  type Item = { z: number; el: React.ReactNode };
  const items: Item[] = [];
  const set = buildSet(spec.place, f, bgCam);
  const crowded = !!spec.crowd;
  [...(set?.items ?? []), ...outdoorItems(spec.place, f, bgCam, !!spec.old)].forEach((it, n) => {
    // 청중이 찬 홀에서는 탁자를 빼 사람이 잘 보이게
    // 폭발이 지나가면 탁자·등은 날아가고 없다
    if (spec.fx === "explosion" && f > fxTotal * BOOM_AT + 5 && /^(fu|l\d)/.test(String((it.el as React.ReactElement).key))) return;
    const hasPillar = (spec.props ?? []).some((pr) => pr.kind === "pillar");
    if ((crowded || hasPillar) && (spec.place === "hall" || spec.place === "hall-night") && String((it.el as React.ReactElement).key).startsWith("fu")) return;
    items.push({ z: it.z, el: mirror(it.el, `m${n}`) });
  });
  (spec.props ?? []).forEach((pr, i) => {
    if (OVERLAY_PROPS.includes(pr.kind)) return;
    if (stage && pr.kind === "podium") return;
    const pz = pr.z ?? PROP_Z[pr.kind];
    const q = pr.kind === "plane" && spec.old ? { ...pr, scale: 0.99 } : pr;
    items.push({ z: pz, el: <Prop key={`p${i}`} p={q} f={f} total={total} cam={cam} L={L} /> });
  });
  actors.forEach((a, i) => {
    const z0 = a.z ?? 0.12 + i * 0.14;
    items.push({ z: lerp(z0, a.toZ ?? z0, Math.min(1, f / (total * 0.85))), el: <Actor key={`a${i}`} a={a} f={f} total={total} i={i} cam={cam} L={L} /> });
  });
  if (stage) items.push({ z: 2.2, el: <Prop key="pod" p={{ kind: "podium", x: 0.5, z: 2.2 }} f={f} total={total} cam={cam} L={L} /> });
  if (spec.crowd) {
    const main = actors[0];
    items.push(
      ...crowdItems(spec.crowd, f, cam, L, {
        old: !!spec.old,
        army: spec.place === "battlefield",
        indoor,
        seated: indoor,
        sad: !!main && (main.face === "sad" || main.pose === "mourn"),
        z0: stage ? 0.1 : 0.6,
        z1: stage ? 1.85 : 2.6,
        keep: main && !stage ? ((lerp(main.x, main.toX ?? main.x, p) - 0.5) * W) / sOf(0.12) : undefined,
      }),
    );
  }
  items.push(...fxItems(spec.fx, f, fxTotal, cam));
  const shown = items.filter((it) => it.z - camZ > -0.5).sort((a, b) => b.z - a.z);
  const mag = (spec.props ?? []).filter((pr) => OVERLAY_PROPS.includes(pr.kind));

  // ③ 화면 중심: 인물 쪽으로 맞추되 그림 밖이 보이지 않게 자른다
  let focusX = 540;
  if (actors.length && !stage && shot !== "epic" && shot !== "wide") {
    const at = actors.slice(0, shot === "close" ? 1 : 2).map((a, i) => {
      const z0 = a.z ?? 0.12 + i * 0.14;
      const sz = sOf(z0 - camZ);
      const size = (ROLE[a.role].size ?? 1) * (a.scale ?? 1);
      const lowPose = a.pose === "work" ? 100 : a.pose === "sit" ? 74 : a.pose === "crouch" ? 124 : 0;
      return { x: VPX + (((lerp(a.x, a.toX ?? a.x, p) - 0.5) * W) / sOf(z0) - cam.x) * sz, y: yOf(z0 - camZ) - ((shot === "close" ? 395 : 300) - lowPose) * sz * size };
    });
    // 기둥을 파는 장면은 기둥까지 화면에 담는다
    const post = (spec.props ?? []).find((pr) => pr.kind === "pillar" || (pr.kind === "crate" && actors[0].pose === "work"));
    if (post && at.length === 1 && shot === "medium" && !(spec.props ?? []).some((pr) => OVERLAY_PROPS.includes(pr.kind))) at.push({ x: VPX + (((post.x - 0.5) * W) / sOf(0.3) - cam.x) * sOf(0.3 - camZ), y: at[0].y - 60 });
    focusX = at.reduce((n, q) => n + q.x, 0) / at.length;
    if (mode !== "tilt") focusY = at.reduce((n, q) => n + q.y, 0) / at.length;
    if (at.length === 2) zoom = Math.min(zoom, Math.max(1.05, 900 / (Math.abs(at[0].x - at[1].x) + 270)));
  }
  const goalY = shot === "close" ? 690 : 720;
  const fit = (v: number, size: number) => Math.min(0, Math.max(size - size * zoom, v));
  // 떠 있는 그림이 있으면 인물을 반대쪽으로 비켜 세운다(얼굴 가림 방지)
  const solo = actors.length === 1 && mag.length > 0 && shot === "medium";
  const goalX = solo ? (mag[0].x > 0.5 ? 380 : 700) : 540;
  const tx = fit(goalX - focusX * zoom + jx, W);
  const ty = fit((shot === "wide" || shot === "epic") && mode !== "tilt" && !actors.length ? 800 - 800 * zoom + jy : goalY - focusY * zoom + jy, H);
  return (
    <AbsoluteFill style={{ backgroundColor: "#070912", overflow: "hidden" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, transform: `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${zoom.toFixed(4)})`, transformOrigin: "0 0" }}>
        <Defs />
        <g transform={flip ? `translate(${W},0) scale(-1,1)` : undefined}>{set ? set.base : <Outdoor place={spec.place} f={f} cam={bgCam} sea={spec.sea} />}</g>
        {shown.map((it) => it.el)}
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
        {aerial ? null : <rect y={1080} width={W} height={H - 1080} fill="url(#tn-floorshade)" />}
        {set || crowded || spec.sea || shot === "close" ? null : <Foreground place={spec.place} f={f} cam={cam} />}
      </svg>
      {/* 화면에 붙어 있는 것: 효과·떠 있는 소품(카메라가 움직여도 크기 그대로) */}
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
        <FxOverlay fx={spec.fx} f={f} total={fxTotal} />
        {mag.map((pr, i) => (
          <Prop key={`m${i}`} p={pr} f={f} total={total} cam={cam} L={L} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
