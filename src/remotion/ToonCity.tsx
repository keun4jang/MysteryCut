/** 큰 야외(1/1): 옛 도시 광장, 하늘에서 본 도시, 감시탑·국경·유적 */
import React from "react";
import type { ToonPlace } from "../lib/toonSpec.js";
import { INK, W, H, HZ, VPX, sOf, lerp, rnd, tone, line, pts, type Cam } from "./toonBase.js";
import { At, P3, SW, buildCave, buildHall, cz, mix, near, type SetItem, type SetOut } from "./ToonHall.js";

const screen = { mixBlendMode: "screen" as const };
const FACADES = ["#d9a86a", "#c98a72", "#e0cfa0", "#a8b89a", "#cf9a5a", "#b8a8b0"];

const Stars: React.FC<{ f: number; n: number; h: number }> = ({ f, n, h }) => (
  <g>
    {Array.from({ length: n }, (_, i) => (
      <circle key={i} cx={rnd(i, 2) * W} cy={rnd(i, 3) * h} r={1.5 + rnd(i, 4) * 2.6} fill="#fff" opacity={0.3 + 0.6 * Math.abs(Math.sin(f / 11 + i))} />
    ))}
  </g>
);

const Cathedral: React.FC<{ night: boolean; f: number; fog: string }> = ({ night, f, fog }) => {
  const c = mix(night ? "#4a5078" : "#d8c9a8", fog, 0.2);
  const d = tone(c, -0.28);
  const g = night ? "#ffcf7a" : "#4a5f78";
  const B = { ...line, strokeWidth: 18 };
  const tower = (x: number, k: number) => (
    <g key={x} transform={`translate(${x},0)`}>
      <rect x={-230} y={-2500} width={460} height={2500} fill={c} {...B} />
      <rect x={60} y={-2500} width={170} height={2500} fill="#000" opacity={0.18} />
      {[-2380, -1750, -1100].map((y) => (
        <g key={y}>
          <rect x={-250} y={y - 40} width={500} height={40} fill={d} {...B} strokeWidth={12} />
          {[-80, 80].map((wx) => (
            <path key={wx} d={`M${wx - 50},${y + 470} V${y + 170} q0,-90 50,-90 q50,0 50,90 V${y + 470} Z`} fill={g} stroke={INK} strokeWidth={12} opacity={night ? 0.75 + 0.2 * Math.sin(f / 9 + k + y) : 0.9} />
          ))}
        </g>
      ))}
      <path d="M-250,-2500 L0,-3900 L250,-2500 Z" fill={night ? "#2f3a5f" : "#5f7f7a"} {...B} />
      <path d="M0,-3900 L250,-2500 H60 Z" fill="#000" opacity={0.2} />
      <path d="M0,-3900 V-4150 M-60,-4060 H60" stroke="#e0b860" strokeWidth={22} />
      <circle cy={-2560} r={130} fill="#f4efe0" {...B} />
      <path d={`M0,-2560 V-2650 M0,-2560 L${Math.cos(f / 60) * 66},${-2560 + Math.sin(f / 60) * 66}`} stroke={INK} strokeWidth={16} strokeLinecap="round" />
    </g>
  );
  return (
    <g>
      <rect x={-520} y={-1900} width={1040} height={1900} fill={tone(c, -0.1)} {...B} />
      <path d="M-540,-1900 L0,-2500 L540,-1900 Z" fill={tone(c, -0.05)} {...B} />
      <circle cy={-1480} r={250} fill={g} {...B} />
      {Array.from({ length: 8 }, (_, i) => (
        <line key={i} x1={0} y1={-1480} x2={Math.cos((i * Math.PI) / 4) * 250} y2={-1480 + Math.sin((i * Math.PI) / 4) * 250} stroke={INK} strokeWidth={14} />
      ))}
      <circle cy={-1480} r={80} fill={tone(c, -0.2)} stroke={INK} strokeWidth={14} />
      <path d="M-260,0 V-700 Q-260,-980 0,-1040 Q260,-980 260,-700 V0 Z" fill={d} {...B} />
      <path d="M-180,0 V-660 Q-180,-880 0,-920 Q180,-880 180,-660 V0 Z" fill={night ? "#ffcf7a" : "#4a2f22"} {...B} />
      {tower(-720, 0)}
      {tower(720, 2)}
    </g>
  );
};

const buildPlaza = (night: boolean, f: number, cam: Cam): SetOut => {
  const fog = night ? "#3f4f8a" : "#d9ecff";
  const items: SetItem[] = [];
  const walls: React.ReactNode[] = [];
  const R = 1080;
  const zEnd = 3.4;
  const Z0 = -0.58 + cz(cam);
  const edges: number[] = [];
  for (let z = zEnd; z > Z0; z -= 0.62) edges.push(z);
  edges.push(Z0);
  for (let i = 0; i < edges.length - 1; i++) {
    const zb = edges[i];
    const za = edges[i + 1];
    const m = (za + zb) / 2;
    const s = sOf(m - cz(cam));
    const t = Math.max(0, Math.min(0.6, ((m - cz(cam)) / 4) * 0.6));
    for (const sg of [-1, 1]) {
      const n = i * 2 + (sg > 0 ? 1 : 0);
      const col = mix(night ? mix(FACADES[n % 6], "#1f2a5c", 0.62) : FACADES[n % 6], fog, t);
      const h = 1250 + rnd(n, 11) * 620;
      const wx = sg * R;
      const q = (h0: number, h1: number, a: number, b: number) => pts([P3(wx, h0, a, cam), P3(wx, h1, a, cam), P3(wx, h1, b, cam), P3(wx, h0, b, cam)]);
      const roof = mix(night ? "#2f2440" : "#a8503a", fog, t);
      walls.push(
        <g key={`${i}${sg}`}>
          <polygon points={q(0, h, za, zb)} fill={tone(col, sg > 0 ? -0.14 : 0)} stroke={INK} strokeWidth={SW(8, s)} />
          <polygon points={pts([P3(wx, h, za, cam), P3(wx + sg * 130, h + 480, m, cam), P3(wx, h, zb, cam)])} fill={roof} stroke={INK} strokeWidth={SW(8, s)} />
          <polygon points={pts([P3(wx, h, za, cam), P3(wx, h + 430, m, cam), P3(wx, h, zb, cam)])} fill={tone(col, sg > 0 ? -0.2 : -0.06)} stroke={INK} strokeWidth={SW(7, s)} />
          {[0, 1, 2, 3, 4].map((r) =>
            [0, 1, 2].map((c) => {
              const a = lerp(za, zb, 0.12 + c * 0.29);
              const b = lerp(za, zb, 0.3 + c * 0.29);
              const h0 = r === 0 ? 0 : 130 + r * 310;
              if (h0 + 200 > h) return null;
              const on = rnd(n * 17 + r * 5 + c, 13) > 0.42;
              const door = r === 0 && c === 1;
              const glass = night ? (on ? "#ffcf7a" : "#1a2148") : on ? "#cfe6f5" : "#6f8aa0";
              return (
                <g key={`${r}${c}`}>
                  <polygon points={q(r === 0 && !door ? 90 : h0, h0 + (r === 0 ? 300 : 200), a, b)} fill={door ? (night ? "#3a2420" : "#6a3f28") : glass} stroke={INK} strokeWidth={SW(7, s)} opacity={night && on ? 0.88 + 0.1 * Math.sin(f / 11 + n + c) : 1} />
                  {r ? <polygon points={q(h0 - 22, h0 - 4, lerp(a, b, -0.15), lerp(a, b, 1.15))} fill={tone(col, 0.3)} /> : null}
                </g>
              );
            }),
          )}
          <polygon points={q(372, 400, za, zb)} fill={tone(col, -0.35)} />
        </g>,
      );
      if (i % 2 === 0 && !near(za + 0.1, cam) && i < edges.length - 1)
        items.push({
          z: za + 0.1,
          el: (
            <At key={`lp${i}${sg}`} wx={sg * 700} z={za + 0.1} cam={cam}>
              <ellipse cy={4} rx={60} ry={10} fill="#000" opacity={0.4} />
              {night ? <ellipse cy={10} rx={420} ry={90} fill="url(#tn-glow)" opacity={0.5} style={screen} /> : null}
              <rect x={-10} y={-620} width={20} height={620} fill="#2a2f4a" stroke={INK} strokeWidth={6} />
              <rect x={-26} y={-50} width={52} height={50} fill="#2a2f4a" stroke={INK} strokeWidth={6} />
              <path d="M-36,-620 L-50,-730 H50 L36,-620 Z" fill={night ? "#ffe9a8" : "#dfeaf0"} {...line} />
              <path d="M-62,-730 L0,-790 L62,-730 Z" fill="#2a2f4a" {...line} />
              {night ? <circle cy={-680} r={260} fill="url(#tn-glow)" opacity={0.55} style={screen} /> : null}
            </At>
          ),
        });
    }
  }
  const floorY = P3(0, 0, zEnd, cam)[1];
  const moonX = night ? 560 : 300;
  return {
    base: (
      <g>
        <defs>
          <linearGradient id="ts-plz" x1="0" y1="0" x2="0" y2="1">
            {(night ? ["#070b26", "#24347c", "#5a6fc0"] : ["#3f8fd8", "#9fd4f5", "#f4f8f0"]).map((c, i) => (
              <stop key={c} offset={i * 0.5} stopColor={c} />
            ))}
          </linearGradient>
          <linearGradient id="ts-plg" gradientUnits="userSpaceOnUse" x1="0" y1={floorY} x2="0" y2={H}>
            <stop offset="0" stopColor={mix(night ? "#3a4270" : "#c9bda8", fog, 0.4)} />
            <stop offset="0.4" stopColor={night ? "#2c3156" : "#a39883"} />
            <stop offset="1" stopColor={night ? "#0e1128" : "#4a453c"} />
          </linearGradient>
        </defs>
        <rect width={W} height={HZ + 160} fill="url(#ts-plz)" />
        {night ? <Stars f={f} n={50} h={620} /> : null}
        <circle cx={moonX} cy={210} r={night ? 74 : 78} fill={night ? "#fdf6d8" : "#fffbe0"} />
        <circle cx={moonX} cy={210} r={330} fill="url(#tn-glow)" opacity={night ? 0.4 : 0.6} style={screen} />
        {[0, 1, 2].map((i) => (
          <ellipse key={i} cx={((rnd(i, 7) * 1500 + f * (0.5 + i * 0.15)) % 1700) - 300} cy={190 + i * 140} rx={230} ry={40} fill={night ? "#7f90d8" : "#fff"} opacity={night ? 0.18 : 0.8} filter="url(#tn-b8)" />
        ))}
        <At wx={0} z={zEnd + 0.5} cam={cam}>
          <Cathedral night={night} f={f} fog={fog} />
        </At>
        <rect y={floorY} width={W} height={H - floorY} fill="url(#ts-plg)" />
        {Array.from({ length: 21 }, (_, j) => {
          const a = P3((j - 10) * 130, 0, zEnd, cam);
          const b = P3((j - 10) * 130, 0, Z0, cam);
          return <line key={j} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#000" strokeWidth={3} opacity={0.22} />;
        })}
        {Array.from({ length: 26 }, (_, j) => {
          const y = P3(0, 0, Math.ceil(Z0 / 0.15) * 0.15 + j * 0.15, cam)[1];
          return <line key={j} x1={0} x2={W} y1={y} y2={y} stroke="#000" strokeWidth={2.5} opacity={0.18} />;
        })}
        {walls}
      </g>
    ),
    items,
  };
};

/** 하늘에서 내려다본 도시: 눈높이를 높이고 지평선을 위로 올려 지붕 수백 개가 보이게 */
const buildAerial = (night: boolean, f: number, cam: Cam): SetOut => {
  const hz = 470;
  const eye = 1750;
  const fly = f * 0.006 + 2 + cz(cam) * 0.6;
  const shift = Math.floor(fly / 0.5);
  const S = (z: number) => 1 / (0.55 + z);
  const pj = (wx: number, h: number, z: number): [number, number] => {
    const s = S(z - (fly % 0.5));
    return [VPX + (wx - cam.x * 2) * s, hz + (eye - h) * s * 0.62];
  };
  const fog = night ? "#3f4f96" : "#d9ecff";
  const rows = Array.from({ length: 15 }, (_, i) => 14 - i);
  const river = (r: number) => Math.sin((r + shift) * 0.25) * 420 + 260;
  return {
    base: (
      <g>
        <defs>
          <linearGradient id="ts-ar" x1="0" y1="0" x2="0" y2="1">
            {(night ? ["#050920", "#1a2a6a", "#5f74c8"] : ["#3f8fd8", "#a9d8f5", "#fff6e0"]).map((c, i) => (
              <stop key={c} offset={i * 0.5} stopColor={c} />
            ))}
          </linearGradient>
          <linearGradient id="ts-ag" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={fog} />
            <stop offset="0.3" stopColor={night ? "#1f2a5c" : "#a9b89a"} />
            <stop offset="1" stopColor={night ? "#0c1130" : "#6f8068"} />
          </linearGradient>
        </defs>
        <rect width={W} height={hz + 10} fill="url(#ts-ar)" />
        {night ? <Stars f={f} n={60} h={430} /> : null}
        <circle cx={800} cy={230} r={night ? 92 : 110} fill={night ? "#fdf6d8" : "#fffbe0"} />
        <circle cx={800} cy={230} r={400} fill="url(#tn-glow)" opacity={0.45} style={screen} />
        <path d={`M-20,${hz + 6} L120,${hz - 60} L260,${hz - 20} L430,${hz - 96} L640,${hz - 24} L820,${hz - 84} L1100,${hz + 6} Z`} fill={mix(night ? "#1f2a5c" : "#8fa8b8", fog, 0.5)} />
        <rect y={hz} width={W} height={H - hz} fill="url(#ts-ag)" />
        <polygon points={pts([...rows.map((r) => pj(river(r) - 190, 0, r * 0.5)), ...[...rows].reverse().map((r) => pj(river(r) + 190, 0, r * 0.5))])} fill={night ? "#5f7fd8" : "#7fc0e0"} opacity={0.85} />
        {rows.map((r) => {
          const z = r * 0.5;
          const t = Math.min(0.85, z / 8);
          const id = r + shift;
          const s = S(z) * 0.62;
          return (
            <g key={id}>
              {Array.from({ length: 23 }, (_, k) => k - 11)
                .sort((a, b) => Math.abs(b) - Math.abs(a))
                .map((c) => {
                  const wx = c * 330 + (id % 2) * 90;
                  if (Math.abs(wx - river(r)) < 380) return null;
                  const k = id * 41 + c;
                  const w = 190 + rnd(k, 3) * 70;
                  const spire = rnd(k, 6) > 0.95;
                  const hh = 170 + rnd(k, 4) * 260 + (spire ? 520 : 0);
                  const a = pj(wx - w / 2, 0, z);
                  if (a[0] > W + 500 || a[0] < -700) return null;
                  const b = pj(wx + w / 2, 0, z);
                  const a1 = pj(wx - w / 2, hh, z);
                  const b1 = pj(wx + w / 2, hh, z);
                  const g0 = pj(wx, hh + 120, z);
                  const g2 = pj(wx, hh + 120, z + 0.28);
                  const fi = Math.abs(k) % 6;
                  const col = mix(night ? mix(FACADES[fi], "#1a2454", 0.62) : FACADES[fi], fog, t);
                  const roof = mix(night ? "#3a2c50" : ["#b5563c", "#a8603f", "#7f5a50"][fi % 3], fog, t);
                  return (
                    <g key={c} stroke={INK} strokeWidth={Math.max(0.8, 6 * S(z))} strokeLinejoin="round">
                      <polygon points={pts([a, a1, b1, b])} fill={col} />
                      <polygon points={pts([a1, g0, b1])} fill={tone(col, -0.08)} />
                      {spire ? (
                        <polygon points={pts([a1, pj(wx, hh + 620, z + 0.1), b1])} fill={mix(night ? "#3f5a7a" : "#5f8a80", fog, t)} />
                      ) : (
                        <g>
                          <polygon points={pts([a1, g0, g2, pj(wx - w / 2, hh, z + 0.28)])} fill={tone(roof, 0.12)} />
                          <polygon points={pts([b1, g0, g2, pj(wx + w / 2, hh, z + 0.28)])} fill={tone(roof, -0.2)} />
                        </g>
                      )}
                      {s > 0.1
                        ? Array.from({ length: Math.min(5, Math.floor(hh / 95)) }, (_, y) =>
                            [0.2, 0.5, 0.8].map((u) => {
                              const on = rnd(k * 9 + y * 3 + u * 10, 8) > 0.45;
                              const q = pj(wx - w / 2 + w * u - 17, 62 + y * 92, z);
                              return <rect key={`${y}${u}`} x={q[0]} y={q[1] - 50 * s} width={34 * S(z)} height={50 * s} fill={night ? (on ? "#ffcf7a" : "#141b44") : on ? "#e6f4ff" : "#5f7488"} stroke="none" opacity={1 - t * 0.5} />;
                            }),
                          )
                        : null}
                    </g>
                  );
                })}
            </g>
          );
        })}
        <rect y={hz - 60} width={W} height={260} fill={fog} opacity={0.35} filter="url(#tn-b40)" />
        {/* 눈앞을 지나는 구름 */}
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${((f * (0.9 + i * 0.25) + i * 320) % 1900) - 420},${[330, 760, 1180, 1560][i]}) scale(${1 + i * 0.35})`} opacity={night ? 0.2 : 0.5} filter="url(#tn-b18)">
            <ellipse rx={230} ry={42} fill={night ? "#a9b8f0" : "#fff"} />
            <ellipse cx={80} cy={-30} rx={130} ry={40} fill={night ? "#a9b8f0" : "#fff"} />
          </g>
        ))}
      </g>
    ),
    items: [],
  };
};

/* ───────── 기존 야외 배경(하늘·산·땅) 위에 세우는 시설 ───────── */

const Tower: React.FC<{ f: number; k: number }> = ({ f, k }) => {
  const legs = "M-190,0 L-130,-1000 M190,0 L130,-1000 M-176,-240 L150,-660 M176,-240 L-150,-660 M-160,-660 H160 M-178,-240 H178";
  return (
    <g>
      <ellipse cy={6} rx={260} ry={24} fill="#000" opacity={0.45} />
      <path d={legs} stroke={INK} strokeWidth={46} />
      <path d={legs} stroke="#5f4a3a" strokeWidth={30} />
      <rect x={-210} y={-1290} width={420} height={290} fill="#6b5543" {...line} />
      <rect x={-170} y={-1230} width={340} height={110} fill="#ffe2a0" {...line} />
      <path d="M-260,-1290 L0,-1450 L260,-1290 Z" fill="#33282a" {...line} />
      <g transform={`translate(0,-1060) rotate(${Math.sin(f / 34 + k) * 26 + (k ? 46 : -46)})`}>
        <polygon points="-26,0 26,0 380,2300 -380,2300" fill="url(#tn-cone)" opacity={0.55} style={screen} />
      </g>
      <circle cy={-1060} r={44} fill="#fffbe0" {...line} />
      <circle cy={-1060} r={220} fill="url(#tn-glow)" opacity={0.8} style={screen} />
    </g>
  );
};

/** 안쪽으로 멀어지는 철책 */
const fence = (wx: number, z1: number, cam: Cam, key: string): SetItem[] => {
  const out: SetItem[] = [];
  for (let z = z1; z > cz(cam) - 0.34; z -= 0.3) {
    const s = sOf(z - cz(cam));
    const a = P3(wx, 0, z, cam);
    const b = P3(wx, 620, z, cam);
    const c = P3(wx - Math.sign(wx) * 110, 730, z, cam);
    const zn = Math.max(z - 0.3, cz(cam) - 0.55);
    const d = `M${a[0]},${a[1]} L${b[0]},${b[1]} L${c[0]},${c[1]}`;
    out.push({
      z,
      el: (
        <g key={`${key}${z.toFixed(2)}`} fill="none" strokeLinecap="round">
          {[100, 220, 340, 460, 580].map((h) => {
            const p = P3(wx, h, z, cam);
            const r = P3(wx, h, zn, cam);
            return <path key={h} d={`M${p[0]},${p[1]} L${r[0]},${r[1]}`} stroke="#9aa3b5" strokeWidth={SW(6, s)} />;
          })}
          <path d={d} stroke={INK} strokeWidth={SW(40, s)} />
          <path d={d} stroke="#8a8f9a" strokeWidth={SW(26, s)} />
        </g>
      ),
    });
  }
  return out;
};

/** 활주로에 서 있는 비행기(옆모습, 길이 약 2200) */
const ParkedPlane: React.FC<{ old: boolean; f: number; night: boolean }> = ({ old, f, night }) => {
  const c = night ? "#8f9cc0" : old ? "#b9c2c8" : "#eef2f6";
  const B = { ...line, strokeWidth: 11 };
  return (
    <g>
      <ellipse cy={10} rx={1100} ry={46} fill="#000" opacity={0.35} />
      <path d="M-420,-120 V0 M360,-130 V0" stroke={INK} strokeWidth={34} />
      {[-450, -390, 340].map((x) => (
        <circle key={x} cx={x} cy={-44} r={48} fill="#22242c" {...B} />
      ))}
      <path d="M-760,-420 L-1010,-900 Q-1000,-930 -930,-930 L-850,-930 L-560,-440 Z" fill={old ? tone(c, -0.2) : "#c9402f"} {...B} />
      <path d="M-1060,-380 Q-900,-470 -500,-480 L560,-480 Q900,-460 980,-300 Q960,-170 700,-150 L-560,-150 Q-900,-200 -1060,-380 Z" fill={c} {...B} />
      <path d="M-1060,-380 Q-900,-470 -500,-480 L560,-480 Q900,-460 980,-300 Q960,-170 700,-150 L-560,-150 Q-900,-200 -1060,-380 Z" fill="url(#tn-down)" />
      <path d="M740,-430 Q880,-400 930,-330 L760,-330 Z" fill={night ? "#ffe2a0" : "#7fb6e0"} {...B} strokeWidth={8} />
      {Array.from({ length: 11 }, (_, i) => (
        <rect key={i} x={-480 + i * 100} y={-390} width={52} height={60} rx={16} fill={night ? "#ffdf9a" : "#7fb6e0"} stroke={INK} strokeWidth={7} />
      ))}
      {old ? null : <rect x={-900} y={-300} width={1830} height={22} fill="#c9402f" />}
      <path d="M-120,-230 L-420,-70 L-180,-60 L260,-210 Z" fill={tone(c, -0.18)} {...B} />
      <rect x={-130} y={-190} width={300} height={120} rx={54} fill={tone(c, -0.3)} {...B} />
      {old ? <ellipse cx={190} cy={-130} rx={16} ry={190 * Math.abs(Math.sin(f * 0.9)) + 20} fill="#22242c" opacity={0.75} /> : <ellipse cx={164} cy={-130} rx={20} ry={50} fill="#22242c" />}
    </g>
  );
};

export const outdoorItems = (place: ToonPlace, f: number, cam: Cam, old = false): SetItem[] => {
  const items: SetItem[] = [];
  const put = (key: string, wx: number, z: number, el: React.ReactNode) => {
    if (!near(z, cam))
      items.push({
        z,
        el: (
          <At key={key} wx={wx} z={z} cam={cam}>
            {el}
          </At>
        ),
      });
  };
  if (place === "airfield-day" || place === "airfield-night") {
    const night = place === "airfield-night";
    const zn = cz(cam) - 0.55;
    const strip = (a: number, b: number, z0: number, z1: number) => pts([P3(a, 0, z0, cam), P3(b, 0, z0, cam), P3(b, 0, z1, cam), P3(a, 0, z1, cam)]);
    items.push({
      z: 98,
      el: (
        <g key="runway">
          <polygon points={strip(-520, 520, zn, 9)} fill={night ? "#262b46" : "#6a6f7a"} />
          <polygon points={strip(-480, -455, zn, 9)} fill="#f4f1ea" opacity={0.8} />
          <polygon points={strip(455, 480, zn, 9)} fill="#f4f1ea" opacity={0.8} />
          {Array.from({ length: 16 }, (_, i) => -1.8 + i * 0.42)
            .filter((z) => z > zn)
            .map((z) => (
              <polygon key={z} points={strip(-20, 20, z, z + 0.2)} fill="#f4f1ea" opacity={0.85} />
            ))}
          {Array.from({ length: 14 }, (_, i) => -1.4 + i * 0.5)
            .filter((z) => z > zn + 0.2)
            .flatMap((z) => [-560, 560].map((x) => [x, z]))
            .map(([x, z], i) => {
              const [px, py] = P3(x, 20, z, cam);
              return <circle key={i} cx={px} cy={py} r={(night ? 70 : 16) * sOf(z - cz(cam))} fill={night ? "url(#tn-fire)" : "#f2c230"} style={night ? screen : undefined} />;
            })}
        </g>
      ),
    });
    put("plane", -330, 1.9, <ParkedPlane old={old} f={f} night={night} />);
    put(
      "ctl",
      1250,
      2.3,
      <g>
        <rect x={-700} y={-420} width={1400} height={420} fill={night ? "#3f4a70" : "#d9d2c2"} {...line} strokeWidth={10} />
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x={-640 + i * 190} y={-320} width={120} height={150} fill={night ? "#ffcf7a" : "#7fa8c4"} {...line} />
        ))}
        <rect x={-130} y={-1500} width={260} height={1100} fill={night ? "#4a567e" : "#e6dfcf"} {...line} strokeWidth={10} />
        <path d="M-230,-1500 L-290,-1780 H290 L230,-1500 Z" fill={night ? "#ffe2a0" : "#9fd0ea"} {...line} strokeWidth={10} />
        <rect x={-320} y={-1850} width={640} height={74} fill="#5a606e" {...line} strokeWidth={10} />
        <circle cy={-1900} r={40} fill="#ff4a3a" opacity={0.6 + 0.4 * Math.sin(f / 5)} />
      </g>,
    );
  }
  if (place === "camp-night") {
    items.push(...fence(-820, 3, cam, "fa"), ...fence(820, 3, cam, "fb"));
    put("t1", -900, 1.25, <Tower f={f} k={0} />);
    put("t2", 1000, 2.2, <Tower f={f} k={1} />);
    for (let i = 0; i < 4; i++)
      for (const sg of [-1, 1])
        put(
          `b${i}${sg}`,
          sg * 430,
          1.7 + i * 0.55,
          <g>
            <rect x={-330} y={-330} width={660} height={330} fill="#4a4048" {...line} />
            <path d="M-380,-320 L0,-560 L380,-320 Z" fill="#2a2430" {...line} />
            {[-210, 0, 210].map((x, n) => (
              <rect key={x} x={x - 50} y={-230} width={100} height={110} fill={(n + i) % 3 === 0 ? "#ffcf7a" : "#161420"} {...line} />
            ))}
          </g>,
        );
  }
  if (place === "border-night") {
    put(
      "line",
      0,
      1.25,
      <g fill="none" strokeLinecap="round">
        {[110, 250, 390, 520].map((h) => (
          <path key={h} d={`M-2600,${-h} H-400 M400,${-h} H2600`} stroke="#9aa3b5" strokeWidth={9} />
        ))}
        {Array.from({ length: 24 }, (_, i) => -2600 + i * 220)
          .filter((x) => Math.abs(x) > 380)
          .map((x) => (
            <g key={x}>
              <path d={`M${x},0 V-600 l60,-70`} stroke={INK} strokeWidth={40} />
              <path d={`M${x},0 V-600 l60,-70`} stroke="#8a7a6a" strokeWidth={26} />
            </g>
          ))}
      </g>,
    );
    put(
      "gate",
      0,
      1.15,
      <g>
        <rect x={-400} y={-250} width={70} height={250} fill="#5a5f6a" {...line} />
        <g transform="translate(-365,-200)">
          <rect x={-60} y={-24} width={800} height={48} rx={10} fill="#f4f1ea" {...line} />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${i * 150 - 20},-20 h64 l-26,40 h-64 Z`} fill="#c9302c" />
          ))}
        </g>
      </g>,
    );
    put(
      "hut",
      640,
      1.05,
      <g>
        <rect x={-210} y={-520} width={420} height={520} fill="#6b5543" {...line} />
        <path d="M-270,-510 L0,-700 L270,-510 Z" fill="#3a2c30" {...line} />
        <rect x={-150} y={-420} width={200} height={170} fill="#ffdf9a" {...line} />
        <path d="M-50,-420 V-250 M-150,-335 H50" stroke={INK} strokeWidth={9} />
        <rect x={80} y={-360} width={100} height={360} fill="#3a2a22" {...line} />
        <circle cx={-50} cy={-330} r={420} fill="url(#tn-glow)" opacity={0.5} style={screen} />
      </g>,
    );
    put("tw", -1100, 1.7, <Tower f={f} k={0} />);
  }
  if (place === "ruins-day") {
    const column = (broken: number) => {
      const h = broken || 1480;
      return (
        <g>
          <ellipse cx={50} cy={6} rx={210} ry={24} fill="#000" opacity={0.3} />
          <rect x={-130} y={-70} width={260} height={70} fill="#d9b478" {...line} />
          <path d={broken ? `M-95,-70 V${-broken} l40,-50 l50,34 l50,-60 l50,40 V-70 Z` : "M-95,-70 L-84,-1500 H84 L95,-70 Z"} fill="#e6c68c" {...line} />
          {[-50, 0, 50].map((x) => (
            <rect key={x} x={x - 7} y={-h + 60} width={14} height={h - 140} fill="#000" opacity={0.13} />
          ))}
          <rect x={20} y={-h + 60} width={70} height={h - 130} fill="#000" opacity={0.14} />
          {broken ? null : <path d="M-84,-1500 L-150,-1610 H150 L84,-1500 Z" fill="#d9b478" {...line} />}
        </g>
      );
    };
    for (let i = 0; i < 5; i++) for (const sg of [-1, 1]) put(`c${i}${sg}`, sg * 640, 0.35 + i * 0.5, column(i === 1 && sg > 0 ? 700 : i === 3 && sg < 0 ? 460 : 0));
    put("lintel", 0, 2.36, <rect x={-760} y={-1760} width={1520} height={150} fill="#d9b478" {...line} />);
    put(
      "pyr",
      -150,
      6,
      <g>
        <path d="M-3000,0 L-200,-3300 L2600,0 Z" fill="#e0b870" {...line} strokeWidth={26} />
        <path d="M-200,-3300 L2600,0 H500 Z" fill="#b98a4a" />
      </g>,
    );
  }
  return items;
};

/** 새로 만든 큰 장소면 배경 + 깊이별 물건을 돌려준다. 아니면 undefined(하늘·산·땅 배경을 쓰는 곳) */
export const buildSet = (place: ToonPlace, f: number, cam: Cam): SetOut | undefined => {
  if (place === "cave") return buildCave(f, cam);
  if (place === "plaza-day" || place === "plaza-night") return buildPlaza(place === "plaza-night", f, cam);
  if (place === "aerial-day" || place === "aerial-night") return buildAerial(place === "aerial-night", f, cam);
  return buildHall(place, f, cam);
};
