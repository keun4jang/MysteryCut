/**
 * 화면 밀도 올리기(12/26 사장님 참고 영상: 굵은 숫자가 쾅 박히고 자막이 짧게 끊겨 나오는 설명 쇼츠).
 * 대본 문장만 보고 계산한다 — 새 데이터·새 API 호출 없음(렌더 결정적).
 */

const TENS: Record<string, number> = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 };
const ONES: Record<string, number> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
const UNIT = "(?:억\\s?달러|만\\s?달러|억\\s?원|만\\s?원|억|만\\s?명|천\\s?명|명|년|개월|일|시간|분|초|달러|파운드|원|마일|킬로미터|km|미터|통|개|번째|세|살|층|톤|배|퍼센트|%|건|척|발|권)";
const DIGIT_RE = new RegExp(`(\\d[\\d,.]*)\\s?(${UNIT})(?![가-힣]*번지)`);
const SINO: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
// 한자어 수(삼십 년, 이십오 명) — 앞이 낱말 경계일 때만
const SINO_RE = new RegExp(`(?<![가-힣])([이삼사오육칠팔구])?십([일이삼사오육칠팔구])?\\s?(${UNIT})`);
const KO_RE = new RegExp(`(${Object.keys(TENS).join("|")})(${Object.keys(ONES).join("|")})?\\s?(${UNIT})`);

export interface Punch {
  /** 화면에 박을 글자(예: '15분', '27마일') */
  label: string;
  /** 문장 안에서 이 숫자가 나오는 위치 비율(0~1) — 말하는 순간에 맞춰 띄운다 */
  at: number;
}

/** 문장에서 화면에 크게 박을 숫자 하나를 찾는다. 연도(네 자리+년)는 사건 숫자가 아니라서 뺀다. */
export function findPunch(text: string): Punch | undefined {
  const d = text.match(DIGIT_RE);
  if (d && d.index !== undefined) {
    const isYear = /^\d{4}$/.test(d[1]) && d[2] === "년";
    const tiny = /^\d$/.test(d[1]) && !/억|만|천/.test(d[2]);
    if (!isYear && !tiny) return { label: `${d[1]}${d[2].replace(/\s/g, "")}`, at: d.index / text.length };
  }
  const k = text.match(KO_RE);
  // '백 스물 개'(120)처럼 앞에 더 큰 자리가 붙은 수는 잘못 읽으므로 건너뛴다
  if (k && k.index !== undefined && !/[백천만]\s?$/.test(text.slice(0, k.index))) {
    const n = TENS[k[1]] + (k[2] ? ONES[k[2]] : 0);
    return { label: `${n}${k[3].replace(/\s/g, "")}`, at: k.index / text.length };
  }
  const c = text.match(SINO_RE);
  if (c && c.index !== undefined && !/[백천만가-힣]$/.test(text.slice(0, c.index).trimEnd().slice(-1) === "" ? "" : text.slice(0, c.index).replace(/\s$/, "").slice(-1).replace(/[^백천만]/, ""))) {
    const n = (c[1] ? SINO[c[1]] : 1) * 10 + (c[2] ? SINO[c[2]] : 0);
    return { label: `${n}${c[3].replace(/\s/g, "")}`, at: c.index / text.length };
  }
  return undefined;
}

/** 숫자 강조를 띄울 세그먼트 고르기 — 너무 잦으면 무뎌지므로 영상당 최대 5개, 서로 2컷 이상 띄운다 */
export function pickPunches(segments: Array<{ text: string }>): Map<number, Punch> {
  const out = new Map<number, Punch>();
  let last = -9;
  segments.forEach((s, i) => {
    if (out.size >= 5 || i - last < 2 || i >= segments.length - 2) return;
    const p = findPunch(s.text);
    if (p) {
      out.set(i, p);
      last = i;
    }
  });
  return out;
}

/**
 * 긴 자막을 구절 단위로 나눈다(한 번에 2줄 안쪽만 보이게). 띄어쓰기에서만 끊고, 조각 길이를 고르게 맞춘다.
 * @param max 한 조각 최대 글자 수(공백 포함)
 */
export function splitCaption(text: string, max = 24): string[] {
  const t = text.trim();
  if (t.length <= max) return [t];
  const words = t.split(/\s+/);
  const n = Math.min(words.length, Math.ceil(t.length / max));
  if (n < 2) return [t];
  const target = t.length / n;
  // 낱말 k 뒤에서 끊을 때의 어색함 벌점: 수와 단위 사이('15분 / 만에', '한 / 대가'), 짧은 꼬리 낱말 앞
  const bad = (k: number): number => {
    const a = words[k];
    const b = words[k + 1];
    let p = 0;
    if (/\d$/.test(a) || /^(한|두|세|네|단|약|총)$/.test(a)) p += 30;
    if (b.length <= 2) p += 18;
    if (/\d[가-힣]{1,2}$/.test(a) && b.length <= 3) p += 18;
    if (/[,，]$/.test(a)) p -= 6;
    if (/^\d번/.test(b)) p -= 14;
    return p;
  };
  let best: number[] = [];
  let bestCost = Infinity;
  const walk = (from: number, cuts: number[]) => {
    if (cuts.length === n - 1) {
      const idx = [-1, ...cuts, words.length - 1];
      let cost = 0;
      for (let c = 1; c < idx.length; c++) {
        const len = words.slice(idx[c - 1] + 1, idx[c] + 1).join(" ").length;
        cost += Math.abs(len - target) + (len > max + 4 ? (len - max - 4) * 6 : 0);
      }
      for (const c of cuts) cost += bad(c);
      if (cost < bestCost) {
        bestCost = cost;
        best = cuts;
      }
      return;
    }
    for (let k = from; k < words.length - 1; k++) walk(k + 1, [...cuts, k]);
  };
  walk(0, []);
  const idx = [-1, ...best, words.length - 1];
  return idx.slice(1).map((e, c) => words.slice(idx[c] + 1, e + 1).join(" "));
}

/** 영어 자막을 한글 조각 수만큼 단어 수 비율로 나눈다 */
export function splitToCount(text: string, weights: number[]): string[] {
  const words = text.trim().split(/\s+/);
  const total = weights.reduce((a, b) => a + b, 0);
  const out: string[] = [];
  let used = 0;
  let acc = 0;
  weights.forEach((w, i) => {
    acc += w;
    const end = i === weights.length - 1 ? words.length : Math.round((acc / total) * words.length);
    out.push(words.slice(used, end).join(" "));
    used = end;
  });
  return out;
}

/** 지금 프레임에 보여 줄 조각 번호와 그 조각이 시작된 뒤 지난 프레임 수(글자 수 비율로 시간 배분) */
export function chunkAt(chunks: string[], frame: number, speechFrames: number): { index: number; since: number } {
  const total = chunks.reduce((a, c) => a + c.length, 0);
  let start = 0;
  for (let i = 0; i < chunks.length; i++) {
    const len = (chunks[i].length / total) * speechFrames;
    if (frame < start + len || i === chunks.length - 1) return { index: i, since: Math.max(0, frame - start) };
    start += len;
  }
  return { index: 0, since: frame };
}
