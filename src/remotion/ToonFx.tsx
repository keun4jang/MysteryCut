/** 군중과 사건 효과(폭발·불·비·번개·탐조등…) — 1/1 "스케일이 더 크게" */
import React from "react";
import { interpolate } from "remotion";
import type { ToonCrowd, ToonFx } from "../lib/toonSpec.js";
import { INK, W, H, clamp, rnd, tone, type Cam, type Light } from "./toonBase.js";
import { At, P3, mix, near, type SetItem } from "./ToonHall.js";

const screen = { mixBlendMode: "screen" as const };
const ln = (w: number) => ({ stroke: INK, strokeWidth: w, strokeLinejoin: "round" as const, strokeLinecap: "round" as const });

const CLOTH_OLD = ["#5d5143", "#3f4a52", "#6b4a3a", "#4a4038", "#7a6a50", "#39455a", "#6a5a5f"];
const CLOTH_NEW = ["#3f74c4", "#c8527f", "#5f8a5a", "#d08a3a", "#6a5fa8", "#4a5668", "#b5504a"];
const SKIN = ["#f3cba2", "#eec092", "#f6d3ae", "#d9a577"];
const HAIR = ["#3a2a22", "#5a3c26", "#2a2428", "#8a6a44", "#b9b4ac"];

type View = "back" | "front" | "side";

/** 배경 사람 한 명(간단한 그림). 발밑이 원점, 키 약 470 */
const Extra: React.FC<{ k: number; view: View; act: ToonCrowd; f: number; old: boolean; army?: boolean; seated?: boolean; sad?: boolean; fog: string; ft: number }> = ({ k, view, act, f, old, army, seated, sad, fog, ft }) => {
  const r = (n: number) => rnd(k, n);
  const cloth = mix((old ? CLOTH_OLD : CLOTH_NEW)[Math.floor(r(1) * 7)], fog, ft);
  const skin = mix(SKIN[Math.floor(r(2) * 4)], fog, ft);
  const hair = mix(HAIR[Math.floor(r(3) * 5)], fog, ft);
  const hat = act === "march" || army ? 3 : old ? (r(4) < 0.34 ? 1 : r(4) < 0.58 ? 2 : 0) : r(4) < 0.12 ? 1 : 0;
  const woman = act !== "march" && !army && r(5) > 0.62;
  const uniform = act === "march" || army ? mix("#5d6b3f", fog, ft) : cloth;
  const ph = f / (act === "panic" ? 2.2 : 4) + k * (act === "march" ? 0 : 1.7);
  const run = act === "panic";
  const walk = run || act === "march";
  const sn = walk ? Math.sin(ph) : 0;
  const hop = act === "cheer" ? -Math.abs(Math.sin(f / 5 + k)) * 46 : run ? -Math.abs(Math.cos(ph)) * 18 : Math.sin(f / 17 + k) * 2;
  const hip = seated ? -120 : -205;
  const arm = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, key: string) => (
    <g key={key}>
      <path d={`M${x1},${y1} L${x2},${y2} L${x3},${y3}`} fill="none" {...ln(40)} />
      <path d={`M${x1},${y1} L${x2},${y2} L${x3},${y3}`} fill="none" {...ln(30)} stroke={uniform} />
      <circle cx={x3} cy={y3} r={17} fill={skin} {...ln(5)} />
    </g>
  );
  const up = act === "cheer" || run;
  const wave = Math.sin(f / 4 + k) * 16;
  return (
    <g>
      {seated ? null : (
        <g>
          <ellipse cy={4} rx={90} ry={14} fill="#000" opacity={0.3} />
          {[-1, 1].map((sg) => (
            <g key={sg}>
              <path d={`M${sg * 18},${hip + hop} L${sg * 20 + sg * sn * 26},${hip / 2 + hop} L${sg * 22 + sg * sn * 62},${-Math.max(0, sg * Math.cos(ph)) * (walk ? 30 : 0) - 8}`} fill="none" {...ln(46)} />
              <path d={`M${sg * 18},${hip + hop} L${sg * 20 + sg * sn * 26},${hip / 2 + hop} L${sg * 22 + sg * sn * 62},${-Math.max(0, sg * Math.cos(ph)) * (walk ? 30 : 0) - 8}`} fill="none" {...ln(36)} stroke={tone(uniform, -0.35)} />
            </g>
          ))}
        </g>
      )}
      <g transform={`translate(0,${hip + hop}) rotate(${run ? 10 : Math.sin(f / 23 + k) * 1.5})`}>
        {woman && !seated ? <path d="M-50,-20 L-84,120 Q0,140 84,120 L50,-20 Z" fill={uniform} {...ln(7)} /> : null}
        <path d="M-58,14 L-64,-118 Q-60,-156 -22,-158 H22 Q60,-156 64,-118 L58,14 Q0,28 -58,14 Z" fill={uniform} {...ln(7)} />
        <path d="M14,-156 H22 Q60,-156 64,-118 L58,14 L26,20 Z" fill="#000" opacity={0.16} />
        {view !== "back" && old && !woman && !army ? <path d="M-16,-157 L2,-100 L20,-157 Z" fill={mix("#efe8d6", fog, ft)} /> : null}
        {seated ? (
          <g>
            <path d="M-54,-120 L-76,-52 L-50,6 M54,-120 L76,-52 L50,6" fill="none" {...ln(38)} />
            <path d="M-54,-120 L-76,-52 L-50,6 M54,-120 L76,-52 L50,6" fill="none" {...ln(28)} stroke={uniform} />
            {[-46, 0, 46].map((x) => <rect key={x} x={x - 9} y={-66} width={18} height={176} fill={mix("#6b4022", fog, ft)} {...ln(5)} />)}
            <rect x={-74} y={-86} width={148} height={34} rx={12} fill={mix("#8a5730", fog, ft)} {...ln(6)} />
            <rect x={-78} y={34} width={156} height={22} rx={6} fill={mix("#8a5730", fog, ft)} {...ln(6)} />
            <path d="M-68,56 V120 M68,56 V120" {...ln(18)} />
          </g>
        ) : up ? [arm(-52, -128, -96, -190, -84 + wave * 0.5, -262, "a"), arm(52, -128, 96, -190, 88 + wave, -262, "b")] : view === "side" ? arm(0, -124, 14 - sn * 40, -60, 30 - sn * 70, -10, "c") : [arm(-54, -124, -74, -60, -56, 0, "a"), arm(54, -124, 74, -60, 56, 0, "b")]}
        <rect x={-15} y={-182} width={30} height={34} fill={tone(skin, -0.2)} />
        <g transform={`translate(0,-226) rotate(${Math.sin(f / 19 + k * 2) * (sad ? 2 : 4) + (sad ? 9 : 0)})`}>
          {woman ? <path d="M-60,40 Q-78,-62 0,-66 Q78,-62 60,40 Z" fill={hair} {...ln(7)} /> : null}
          {view === "back" ? [-54, 54].map((x) => <ellipse key={x} cx={x} cy={8} rx={11} ry={15} fill={skin} {...ln(5)} />) : null}
          <circle r={55} fill={view === "back" ? hair : skin} {...ln(7)} />
          {view === "back" ? (
            <path d="M-30,-20 Q-34,20 -18,46 M0,-24 V50 M30,-20 Q34,20 18,46" fill="none" stroke="#000" strokeWidth={5} opacity={0.2} strokeLinecap="round" />
          ) : (
            <g>
              <path d="M-56,-2 Q-62,-60 0,-62 Q62,-60 56,-2 Q30,-34 -20,-28 Q-44,-22 -56,-2 Z" fill={hair} {...ln(5)} />
              {[-4, 28].map((x) => (
                <g key={x}>
                  <ellipse cx={x} cy={2} rx={run ? 9 : 6} ry={run ? 11 : 7} fill={run ? "#fff" : INK} stroke={INK} strokeWidth={3} />
                  {run ? <circle cx={x + 2} cy={3} r={4} fill={INK} /> : null}
                </g>
              ))}
              {run ? <ellipse cx={14} cy={32} rx={9} ry={12} fill="#5a1f1f" stroke={INK} strokeWidth={3} /> : act === "cheer" ? <path d="M-2,24 Q14,46 30,24 Z" fill="#5a1f1f" stroke={INK} strokeWidth={3} /> : <path d={sad ? "M4,34 q10,-9 20,0" : "M5,31 H23"} fill="none" {...ln(5)} />}
            </g>
          )}
          {hat === 1 ? <path d="M-84,-24 Q0,-46 84,-24 L56,-30 Q56,-90 0,-88 Q-56,-90 -56,-30 Z" fill={tone(uniform, -0.3)} {...ln(7)} /> : null}
          {hat === 2 ? <path d="M-60,-22 Q-68,-76 0,-78 Q62,-76 64,-34 Q84,-30 84,-20 Q0,-36 -60,-22 Z" fill={tone(uniform, -0.22)} {...ln(7)} /> : null}
          {hat === 3 ? <path d="M-64,-14 Q-62,-84 0,-84 Q62,-84 64,-14 Q0,-30 -64,-14 Z" fill={mix("#55633a", fog, ft)} {...ln(7)} /> : null}
        </g>
      </g>
    </g>
  );
};

/**
 * 군중을 깊이 줄마다 세운다.
 * audience = 등을 보이고 앞을 보는 청중, onlookers = 이쪽을 보는 구경꾼, panic = 달아남, cheer = 환호, march = 행진
 * keep: 주인공 자리(가로 세계 좌표). 그 둘레는 비워 둔다.
 */
export const crowdItems = (mode: ToonCrowd, f: number, cam: Cam, L: Light, o: { old: boolean; army?: boolean; indoor: boolean; seated: boolean; sad?: boolean; keep?: number; z0?: number; z1?: number }): SetItem[] => {
  const out: SetItem[] = [];
  const z0 = o.z0 ?? 0.55;
  const z1 = o.z1 ?? 2.6;
  const span = o.indoor ? 860 : 1500;
  const view: View = mode === "audience" ? "back" : mode === "march" ? "side" : mode === "panic" ? "side" : "front";
  let row = 0;
  for (let z = z1; z >= z0; z -= 0.27, row++) {
    if (near(z + 0.06, cam)) continue;
    const gap = mode === "march" ? 230 : mode === "panic" ? 300 : 172;
    const n = Math.ceil((span * 2) / gap);
    for (let c = 0; c < n; c++) {
      const k = row * 53 + c * 7;
      if (mode !== "march" && rnd(k, 21) < 0.1) continue;
      let wx = -span + (c + 0.5) * gap + (row % 2) * gap * 0.5 + (mode === "march" ? 0 : (rnd(k, 22) - 0.5) * 50);
      let dir = 1;
      if (mode === "panic") {
        dir = c % 2 ? 1 : -1;
        wx += dir * ((f * (11 + rnd(k, 23) * 7)) % 700);
      }
      if (mode === "march") wx = ((wx + span + f * 7) % (span * 2)) - span;
      if (o.keep !== undefined && z < 1.1 && Math.abs(wx - o.keep) < 230) continue;
      // 통로
      if (mode === "audience" && Math.abs(wx) < 105) continue;
      const [x] = P3(wx, 0, z, cam);
      if (x < -160 || x > W + 160) continue;
      const ft = Math.max(0, Math.min(0.55, (z - (cam.z ?? 0)) * 0.19));
      out.push({
        z: z + rnd(k, 24) * 0.05,
        el: (
          <At key={`cr${row}-${c}`} wx={wx} z={z} cam={cam}>
            <g transform={`scale(${dir * (0.93 + rnd(k, 25) * 0.14)},${0.93 + rnd(k, 25) * 0.14})`}>
              <Extra k={k} view={view} act={mode} f={f} old={o.old} army={o.army} seated={o.seated && mode === "audience"} sad={o.sad} fog={L.fog} ft={ft} />
            </g>
          </At>
        ),
      });
    }
  }
  return out;
};

/** 폭발이 일어나는 프레임(컷의 이 비율 지점) */
export const BOOM_AT = 0.3;

/** 화면 흔들림(폭발) */
export const shakeOf = (fx: ToonFx | undefined, f: number, total: number): [number, number] => {
  if (fx !== "explosion") return [0, 0];
  const q = f - total * BOOM_AT;
  if (q < 0) return [Math.sin(f * 0.9) * 1.2, 0];
  const a = 34 * Math.exp(-q / 16);
  return [Math.sin(q * 2.3) * a, Math.cos(q * 2.9) * a];
};

/** 깊이 속에 들어가는 효과(불길·폭발 불덩이) */
export const fxItems = (fx: ToonFx | undefined, f: number, total: number, cam: Cam): SetItem[] => {
  if (fx === "explosion") {
    const q = f - total * BOOM_AT;
    if (q < 0) return [];
    const z = (cam.z ?? 0) + interpolate(q, [0, 40], [1.25, 0.45], clamp);
    const grow = interpolate(q, [0, 6, 50], [0.1, 1, 1.5], clamp);
    const die = interpolate(q, [16, 62], [1, 0], clamp);
    return [
      {
        z,
        el: (
          <At key="boom" wx={0} h={420} z={z} cam={cam}>
            <circle r={2300 * grow} fill="url(#tn-glow)" opacity={0.9 * die + 0.12} style={screen} />
            {/* 검은 연기가 화면을 채운다 */}
            {Array.from({ length: 22 }, (_, i) => {
              const a = (i / 22) * Math.PI * 2 + rnd(i, 3);
              const far = Math.sqrt((i + 0.5) / 22);
              const d = interpolate(q, [1, 24, 90], [60, 200 + far * 760, 120 + far * 1250], clamp);
              return <circle key={i} cx={Math.cos(a) * d} cy={Math.sin(a) * d * 0.85 - q * 4} r={Math.min(620, 200 + q * 9 + rnd(i, 5) * 150)} fill={["#2a2226", "#3a2d2e", "#54403a"][i % 3]} opacity={interpolate(q, [1, 8, 100], [0, 1, 0.94], clamp)} filter="url(#tn-b18)" />;
            })}
            {/* 불덩이: 바깥 붉은색 → 안쪽 흰색, 불투명하게 겹친다 */}
            {[
              ["#e8401a", 700, 300],
              ["#ff7a1a", 540, 280],
              ["#ffb02a", 350, 240],
              ["#ffe27a", 170, 210],
            ].map(([col, d0, r0], n) =>
              Array.from({ length: 13 - n * 2 }, (_, i) => {
                const a = (i / (13 - n * 2)) * Math.PI * 2 + n * 0.5 + q * 0.012;
                const d = (d0 as number) * grow * (0.72 + rnd(i + n * 20, 6) * 0.5);
                // 바깥 불부터 연기에 먹힌다(동그라미가 따로 떨어져 풍선처럼 보이지 않게 크기는 유지)
                const r = (r0 as number) * grow * (0.75 + rnd(i + n * 20, 7) * 0.5);
                return <circle key={`${n}${i}`} cx={Math.cos(a) * d} cy={Math.sin(a) * d - q * 4} r={r} fill={col as string} stroke={n === 0 ? INK : "none"} strokeWidth={14} opacity={interpolate(q, [14 + n * 3, 27 + n * 5], [1, 0], clamp)} filter={q > 10 ? "url(#tn-b18)" : undefined} />;
              }),
            )}
            <circle r={330 * grow} cy={-q * 4} fill="#fffbe6" opacity={interpolate(q, [9, 24], [1, 0], clamp)} filter="url(#tn-b18)" />
            {/* 불이 꺼진 뒤 연기 속 잔불 */}
            {[-520, -120, 330, 640].map((x, i) => (
              <circle key={x} cx={x} cy={260 + (i % 2) * 120} r={420} fill="url(#tn-fire)" opacity={(1 - die) * (0.75 + 0.2 * Math.sin(f / 3 + i))} style={screen} />
            ))}
            <ellipse cy={320} rx={q * 110} ry={q * 20} fill="none" stroke="#fff3d0" strokeWidth={34} opacity={interpolate(q, [0, 24], [0.9, 0], clamp)} />
          </At>
        ),
      },
    ];
  }
  if (fx === "fire") {
    return [-620, -250, 180, 560].map((wx, i) => ({
      z: 1.15 + (i % 2) * 0.5,
      el: (
        <At key={`fi${i}`} wx={wx} z={1.15 + (i % 2) * 0.5} cam={cam}>
          <circle cy={-250} r={900} fill="url(#tn-fire)" opacity={0.6 + 0.12 * Math.sin(f / 3 + i)} style={screen} />
          {[
            [0, 1.5, "#ff4a1a"],
            [-120, 1, "#ff7a2a"],
            [120, 1.1, "#ff7a2a"],
            [0, 0.95, "#ffb03a"],
            [0, 0.5, "#fff0a0"],
          ].map(([x, k, col], n) => {
            const s = (k as number) * (1 + 0.13 * Math.sin(f / 2.3 + n * 1.9 + i));
            return <path key={n} d="M0,0 Q-170,-90 -90,-260 Q-60,-170 -10,-430 Q70,-280 90,-210 Q150,-90 0,0 Z" transform={`translate(${x},0) scale(${s * (1 + 0.05 * Math.sin(f / 1.9 + n))},${s})`} fill={col as string} stroke={n < 3 ? INK : "none"} strokeWidth={6} />;
          })}
        </At>
      ),
    }));
  }
  return [];
};

/** 화면 맨 앞에 깔리는 효과 */
export const FxOverlay: React.FC<{ fx?: ToonFx; f: number; total: number }> = ({ fx, f, total }) => {
  if (!fx) return null;
  if (fx === "explosion") {
    const q = f - total * BOOM_AT;
    if (q < 0) return null;
    return (
      <g>
        <rect width={W} height={H} fill="#fff6dc" opacity={interpolate(q, [0, 2, 14], [1, 0.92, 0], clamp)} />
        <rect width={W} height={H} fill="#ff8a3a" opacity={interpolate(q, [0, 10, 70], [0.5, 0.3, 0.08], clamp)} style={screen} />
        {/* 불이 나가 어두워진 실내 */}
        <rect width={W} height={H} fill="#140a0c" opacity={interpolate(q, [26, 60], [0, 0.45], clamp)} />
        {/* 이쪽으로 날아오는 조각 */}
        {Array.from({ length: 34 }, (_, i) => {
          const a = rnd(i, 1) * Math.PI * 2;
          const v = 9 + rnd(i, 2) * 20;
          const s = 0.35 + (q / 24) * (0.5 + rnd(i, 3) * 1.6);
          const x = 540 + Math.cos(a) * v * q * 1.5;
          const y = 690 + Math.sin(a) * v * q * 1.5 + q * q * 0.5;
          if (q > 75 || y > H + 200) return null;
          return <path key={i} d={i % 3 ? "M-34,-10 L36,-16 L40,8 L-30,14 Z" : "M-22,-18 L16,-26 L30,10 L-8,26 Z"} transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${q * (8 + rnd(i, 4) * 16)}) scale(${s})`} fill={["#6b4022", "#a8703c", "#4a3a34", "#c9a27a"][i % 4]} {...ln(6)} />;
        })}
        {Array.from({ length: 46 }, (_, i) => {
          const p = ((q * (0.6 + rnd(i, 8)) + i * 9) % 90) / 90;
          return <circle key={i} cx={rnd(i, 9) * W + Math.sin(p * 7 + i) * 50} cy={1500 - p * 1500} r={2.5 + rnd(i, 10) * 4} fill="#ffb04a" opacity={(1 - p) * Math.min(1, q / 12)} />;
        })}
      </g>
    );
  }
  if (fx === "rain" || fx === "storm") {
    const fl = fx === "storm" ? Math.max(0, ...[0.22, 0.27, 0.68].map((a) => interpolate(f - total * a, [0, 1, 7], [0, 1, 0], clamp))) : 0;
    const bx = f < total * 0.5 ? 300 : 800;
    return (
      <g>
        <rect width={W} height={H} fill="#0a1434" opacity={0.42} />
        {fl > 0 ? (
          <g>
            <rect width={W} height={H} fill="#dfe8ff" opacity={0.6 * fl} />
            <path d={`M${bx},-20 l-50,210 l70,-14 l-90,220 l76,-18 l-120,300`} fill="none" stroke="#fff" strokeWidth={16} strokeLinejoin="round" opacity={fl} />
          </g>
        ) : null}
        {Array.from({ length: 110 }, (_, i) => {
          const d = 0.5 + rnd(i, 41) * 1.6;
          const y = (rnd(i, 42) * H + f * 46 * d) % (H + 200);
          const x = (((rnd(i, 44) * (W + 300) - f * 9 * d) % (W + 300)) + W + 300) % (W + 300) - 60;
          return <line key={i} x1={x} y1={y - 100} x2={x - 15 * d} y2={y - 100 + 74 * d} stroke="#cfe0ff" strokeWidth={1.4 + d * 1.5} opacity={0.24 + d * 0.12} strokeLinecap="round" />;
        })}
      </g>
    );
  }
  if (fx === "fog")
    return (
      <g filter="url(#tn-b40)">
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse key={i} cx={((rnd(i, 21) * 1600 + f * (1.3 + i * 0.35)) % 2100) - 520} cy={560 + i * 130} rx={620} ry={96} fill="#dfe6f4" opacity={0.3} />
        ))}
      </g>
    );
  if (fx === "searchlight")
    return (
      <g style={screen}>
        {[140, 560, 960].map((x, i) => (
          <polygon key={i} points="-5,0 5,0 190,-1900 -190,-1900" fill="url(#tn-beam)" opacity={0.26} filter="url(#tn-b3)" transform={`translate(${x},${[1120, 980, 1240][i]}) rotate(${Math.sin(f / (30 + i * 6) + i * 2) * 30})`} />
        ))}
      </g>
    );
  if (fx === "spotlight")
    return (
      <g>
        <defs>
          <radialGradient id="tx-spot" gradientUnits="userSpaceOnUse" cx={540} cy={820} r={760}>
            <stop offset="0.3" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#03040c" stopOpacity="0.72" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#tx-spot)" />
        <polygon points="470,-20 610,-20 980,1160 100,1160" fill="url(#tn-cone)" opacity={0.34} style={screen} />
      </g>
    );
  if (fx === "sparks" || fx === "confetti")
    return (
      <g>
        {Array.from({ length: 70 }, (_, i) => {
          const spark = fx === "sparks";
          const p = ((f * (0.5 + rnd(i, 8) * 0.8) + i * 13) % 110) / 110;
          const x = rnd(i, 9) * W + Math.sin(p * 8 + i) * 60;
          return spark ? (
            <circle key={i} cx={x} cy={1300 - p * 1300} r={2 + rnd(i, 10) * 4} fill="#ffc46a" opacity={1 - p} />
          ) : (
            <rect key={i} x={-9} y={-5} width={18} height={11} fill={["#f2c230", "#e8604a", "#5aa0d8", "#7fc47a", "#fff"][i % 5]} transform={`translate(${x},${-40 + p * 1500}) rotate(${f * 7 + i * 40}) scale(1,${Math.cos(f / 5 + i)})`} />
          );
        })}
      </g>
    );
  if (fx === "leaves")
    return (
      <g>
        {Array.from({ length: 26 }, (_, i) => {
          const d = 0.6 + rnd(i, 8);
          const x = (((rnd(i, 9) * 1500 - f * 7 * d) % 1500) + 1500) % 1500 - 200;
          return <path key={i} d="M0,-14 Q14,0 0,16 Q-14,0 0,-14 Z" fill={["#d9843a", "#b5562c", "#e0b04a"][i % 3]} stroke={INK} strokeWidth={2.5} transform={`translate(${x},${260 + rnd(i, 10) * 900 + Math.sin(f / 9 + i) * 40}) rotate(${f * 6 * d + i * 50}) scale(${d * 1.3})`} />;
        })}
      </g>
    );
  return null;
};
