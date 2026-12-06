import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  LongformFrameKind,
  LongformInputProps,
  NarratedChapter,
  ReelGrade,
  ResolvedVisual,
} from "../types.js";
import {
  LONGFORM_OPENER_LEAD,
  longformChapterFrames,
  longformSegmentFrames,
} from "./timing.js";
import { textEm, THUMB_LINE_MAX } from "../lib/text.js";
import { VisualQuantity } from "./VisualQuantity.js";
import { FRAME_V_BOTTOM, FRAME_V_TOP, scrim } from "./visualTokens.js";
import { ensureFonts, FONT_FAMILY } from "./fonts.js";
import { FILE, PAPER, pickStylePack, STYLE_PACKS, type StylePack } from "./stylePacks.js";

/**
 * 롱폼 사건 분석 다큐 (1920x1080).
 *
 * ── 설계의 출발점 ──
 * 가로 16:9 영상을 휴대폰 **세로로 들고 인라인 재생**하면 영상 높이가 221pt 로
 * 줄어든다. 배율이 393/1920 = 0.205 이므로 42px 글자는 8.6pt 로 보인다.
 * iOS 기본 본문이 17pt 인데 그 절반이다. 시청자의 87%가 45세 이상인 채널에서
 * 이건 '작다'가 아니라 '못 읽는다'에 가깝다.
 *
 * 그런데 글자만 키우면 한 화면에 항목이 하나도 안 들어간다. 그래서 크기가
 * 아니라 **정보 구조**를 바꿨다.
 *
 *  · 한 화면에 자료 항목은 **하나만**.
 *  · 자막과 자료 본문을 따로 띄우지 않는다 — 자료 화면에서는 지금 말하는
 *    문장 자체가 96px 로 크게 뜨고, 하단 자막은 없다. 시선 중심이 하나다.
 *  · 반박·모순은 같은 화면의 작은 글씨가 아니라 **다음 화면**으로 분리한다.
 *  · 상시 챕터 라벨과 워터마크는 없앴다. 읽을 정보가 아닌데 시선만 끈다.
 *
 * 화면은 두 가지 모드뿐이다.
 *   모드 A(내레이션): 배경 + 하단 자막 84px
 *   모드 B(자료): 분류 56px + 본문 96px + (선택) 보조 72px, 하단 자막 없음
 */

const BGM_VOLUME = 0.2;
const BGM_DIP = 0.1;
const easeOut = Easing.bezier(0.22, 1, 0.36, 1);

const TEXT = "#F4F5F6";
const SUB_TEXT = "rgba(255,255,255,0.84)";
const WARN = "#FF8A7A";
/*
 * 영어는 화면에 굽지 않는다.
 * 38~40px 은 폰 인라인(축소율 0.2047)에서 7.8~8.2pt 라 실용적인 자막이 아니면서
 * 화면 정보량만 늘린다. 미국 조회수 27% 는 전부 쇼츠 트래픽이라 롱폼 영어 수요의
 * 근거가 되지 못한다(롱폼 조회수 2회). 대신 정확한 영어 자막 트랙을 유튜브에
 * 그대로 올리므로, 필요한 시청자는 CC 로 켜서 크기·색까지 직접 조절할 수 있다.
 * 대본의 textEn 은 그 트랙을 위해 계속 생성한다.
 */
const DEFAULT_ACCENT = "#7fa8c9";

/** 챕터 오프너: 번호+제목을 잠깐 크게 띄우고 사라진다 (상시 라벨 없음) */
/**
 * 유튜브 자막(CC) 안전선 — 화면 아래에서 이만큼은 '의미 있는 글자'를 두지 않는다.
 *
 * 유튜브는 올린 영상마다 자동자막을 만들고, 시청자가 CC 를 켜면 플레이어가
 * 화면 하단 중앙에 검은 상자(#080808, 불투명도 0.7~0.75)를 깔고 그 위에 글자를
 * 그린다. 구워 넣은 자막이 그 자리에 있으면 '지저분해지는' 정도가 아니라 아예
 * 가려진다. 자동자막 생성을 끄는 설정은 유튜브 스튜디오에도 API 에도 없고,
 * 같은 언어의 자막을 우리가 올려도 자동 트랙은 그대로 남는다(실측 확인).
 * 결국 겹침은 화면 배치로만 풀 수 있다.
 *
 * 자막 창의 세로 위치는 컨트롤바 표시 여부에 따라 움직인다. 1080 기준 자막
 * 블록 윗변은 컨트롤이 숨으면 y≈946, 전체화면에서 컨트롤이 뜨면 y≈836 까지
 * 올라온다. 그래서 812 를 경계로 잡는다(= 하단 268px 을 비운다).
 * 시청자가 자막 글자 크기를 400% 로 키운 극단은 대응하지 않는다 — 그 경우까지
 * 피하려면 화면 상단 38% 만 써야 해서 영상이 성립하지 않는다.
 */
const SAFE_BOTTOM = 268;

// 0.93초로는 45세 이상 시청자가 번호와 제목을 읽어내지 못한다. 1.67초로 늘린다.
const OPENER_IN = 10;
const OPENER_HOLD = 30;
const OPENER_OUT = 8;
/**
 * 오프너가 사라지고 첫 컷 화면이 들어오는 프레임.
 *
 * 오프너를 첫 컷 위에 겹쳐 그리면 글자가 서로 밟는다(실측: 챕터 번호·제목이
 * 자막 패널을 뚫고 나옴). 자료 프레임 모드에서는 화면 위아래가 이미 다 차 있어
 * 오프너가 비집고 들어갈 빈 자리가 없다.
 * 그래서 오프너가 떠 있는 0.93초 동안은 컷 화면을 아예 띄우지 않는다.
 * 나레이션 오디오는 그대로 흐르므로 영상이 길어지지도 않는다.
 */
const OPENER_END = 2 + OPENER_IN + OPENER_HOLD + OPENER_OUT; // = LONGFORM_OPENER_LEAD

const grainUri = (seed: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed}" stitchTiles="stitch"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>`,
  )}`;

/** "1948년 1월 26일" → "1948. 01. 26." (방송 자막식) */
function normalizeDateLabel(s: string): string {
  const m = /^(\d{3,4})년\s*(?:(\d{1,2})월)?\s*(?:(\d{1,2})일)?\s*$/.exec(s.trim());
  if (!m) return s;
  const [, y, mo, d] = m;
  const p = (v: string) => v.padStart(2, "0");
  if (mo && d) return `${y}. ${p(mo)}. ${p(d)}.`;
  if (mo) return `${y}. ${p(mo)}.`;
  return y;
}

/** 반박·문제 계열은 라벨을 경고색으로 (빨강을 '상태'에만 쓴다) */
const labelColor = (kind: LongformFrameKind, accent: string) =>
  kind === "problem" ? WARN : accent;

export const LongformDoc: React.FC<LongformInputProps> = ({
  title,
  chapters,
  bgmSrc,
  grade,
  stylePack,
  sourceLabel,
}) => {
  const { fps } = useVideoConfig();
  ensureFonts();
  // 스타일 팩은 제목 해시로 결정적으로 고른다 — 같은 회차를 다시 렌더해도 같은 옷
  const pack = STYLE_PACKS[pickStylePack(title ?? "", stylePack)];

  const lens = chapters.map((c) => longformChapterFrames(c, fps));
  const starts: number[] = [];
  {
    let f = 0;
    for (const l of lens) {
      starts.push(f);
      f += l;
    }
  }

  const dips: Array<[number, number]> = [];
  chapters.forEach((c, ci) => {
    let f = starts[ci] + LONGFORM_OPENER_LEAD;
    c.segments.forEach((s, i) => {
      const segFrames = longformSegmentFrames(s, i === c.segments.length - 1, fps);
      if (s.emphasis === "reveal") {
        dips.push([f - Math.round(fps * 0.3), f + segFrames + Math.round(fps * 0.8)]);
      }
      f += segFrames;
    });
  });
  const bgmVolume = (f: number): number =>
    dips.some(([a, b]) => f >= a && f < b) ? BGM_DIP : BGM_VOLUME;

  return (
    <AbsoluteFill style={{ backgroundColor: "#07080b" }}>
      {chapters.map((c, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={lens[i]}>
          <ChapterView
            chapter={c}
            chapterNumber={i + 1}
            frames={lens[i]}
            grade={grade}
            showWatermark={i === 0}
            pack={pack}
            sourceLabel={i === 0 ? sourceLabel?.trim() || undefined : undefined}
          />
        </Sequence>
      ))}
      {bgmSrc ? <Audio src={staticFile(bgmSrc)} volume={bgmVolume} loop /> : null}
    </AbsoluteFill>
  );
};

const ChapterView: React.FC<{
  chapter: NarratedChapter;
  chapterNumber: number;
  frames: number;
  grade?: ReelGrade;
  showWatermark: boolean;
  pack: StylePack;
  sourceLabel?: string;
}> = ({ chapter, chapterNumber, frames, grade, showWatermark, pack, sourceLabel }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const accent = grade?.accent ?? DEFAULT_ACCENT;

  // ── 세그먼트 타임라인 ──
  const segStarts: number[] = [];
  const segLens: number[] = [];
  {
    // 오프너 여백만큼 뒤로 밀어 시작 — 오디오도 같이 밀려 자막과 어긋나지 않는다
    let f = LONGFORM_OPENER_LEAD;
    chapter.segments.forEach((s, i) => {
      const len = longformSegmentFrames(s, i === chapter.segments.length - 1, fps);
      segStarts.push(f);
      segLens.push(len);
      f += len;
    });
  }

  // 타임라인 진행 점 — 이 챕터의 timeline 프레임이 몇 번째인지
  const timelineIdx = new Map<number, number>();
  let tCount = 0;
  chapter.segments.forEach((s, i) => {
    if (s.frame?.kind === "timeline") timelineIdx.set(i, tCount++);
  });

  const contentIn = interpolate(frame, [OPENER_END - 6, OPENER_END + 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });

  const bright = chapter.bgBrightness ?? 0.78;
  // 켄번즈는 팩이 정한다 (noir = 예전 값 그대로). 배율·이동만 바뀌고 길이는 챕터 길이 그대로
  const kb = pack.kenBurns(chapterNumber);
  const kenburns = interpolate(frame, [0, frames], kb.scale, { extrapolateRight: "clamp" });
  const panX =
    kb.panX[0] === 0 && kb.panX[1] === 0
      ? 0
      : interpolate(frame, [0, frames], kb.panX, { extrapolateRight: "clamp" });
  const settle = interpolate(frame, [0, 12], [1.016, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });

  return (
    <AbsoluteFill>
      {chapter.bgSrc ? (
        <Img
          src={staticFile(chapter.bgSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: panX
              ? `scale(${kenburns * settle}) translateX(${panX}%)`
              : `scale(${kenburns * settle})`,
            filter: `${grade?.bgFilter ?? ""} brightness(${bright}) saturate(0.88)${
              pack.extraFilter ? ` ${pack.extraFilter}` : ""
            }`.trim(),
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background: "radial-gradient(circle at 42% 42%, #1a1f2e 0%, #0b0d14 62%, #06070a 100%)",
          }}
        />
      )}
      {grade ? <AbsoluteFill style={{ background: grade.tintCss }} /> : null}
      {pack.tintCss ? <AbsoluteFill style={{ background: pack.tintCss }} /> : null}

      {grade && grade.grainOpacity > 0 ? (
        <AbsoluteFill
          style={{
            backgroundImage: `url("${grainUri(grade.grainSeed)}")`,
            backgroundRepeat: "repeat",
            mixBlendMode: "soft-light",
            opacity: grade.grainOpacity,
          }}
        />
      ) : null}

      <ChapterOpener
        number={chapterNumber}
        heading={chapter.heading}
        accent={accent}
        pack={pack}
        sourceLabel={sourceLabel}
      />
      {showWatermark ? <Watermark /> : null}

      {/* 오프너가 걷힌 뒤에 컷 화면이 들어온다 (오디오는 opacity 와 무관하게 계속 흐른다) */}
      <AbsoluteFill style={{ opacity: contentIn }}>
        {chapter.segments.map((s, i) => (
          <Sequence key={i} from={segStarts[i]} durationInFrames={segLens[i]}>
            <Audio src={staticFile(s.audioSrc)} />
            {s.frame ? (
              <DataFrame
                kind={s.frame.kind}
                label={s.frame.label}
                main={s.text}
                support={s.frame.support}
                visual={s.frame.visual}
                accent={accent}
                emphasis={s.emphasis}
                timelinePos={timelineIdx.get(i)}
                timelineTotal={tCount}
                pack={pack}
                fileNo={`${String(chapterNumber).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`}
              />
            ) : (
              <NarrationSubtitle text={s.text} emphasis={s.emphasis} accent={accent} pack={pack} />
            )}
          </Sequence>
        ))}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * 챕터 오프너 — 번호와 제목을 0.8초쯤 크게 띄우고 사라진다.
 * 상시 라벨로 계속 띄우면 시청자가 "핵심 증거와 모순"이라는 말을 8분 내내
 * 봐야 하고, 시선 중심만 하나 더 늘어난다.
 */
const ChapterOpener: React.FC<{
  number: number;
  heading: string;
  accent: string;
  pack: StylePack;
  sourceLabel?: string;
}> = ({ number, heading, accent, pack, sourceLabel }) => {
  const frame = useCurrentFrame();
  const inAmt = interpolate(frame, [2, 2 + OPENER_IN], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const outAmt = interpolate(
    frame,
    [2 + OPENER_IN + OPENER_HOLD, 2 + OPENER_IN + OPENER_HOLD + OPENER_OUT],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const vis = inAmt * outAmt;
  if (vis <= 0.002) return null;
  const lineW = interpolate(frame, [4, 18], [0, 300], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const num = String(number).padStart(2, "0");

  // ── archive: 낡은 기록지 한 장 — 어두운 화면 위 미색 종이 카드 ──
  if (pack.id === "archive") {
    return (
      <>
        <AbsoluteFill style={{ background: "rgba(8,6,4,0.62)", opacity: vis }} />
        <div
          style={{
            position: "absolute",
            left: 120,
            top: 300,
            maxWidth: 1500,
            minWidth: 820,
            padding: "46px 72px 52px 72px",
            background: PAPER.BG,
            boxShadow: PAPER.SHADOW,
            border: `1px solid ${PAPER.EDGE}`,
            opacity: vis,
            transform: `translateX(${(1 - inAmt) * -14}px)`,
          }}
        >
          {/* 안쪽 이중 괘선 — 공문서 양식 느낌 */}
          <div
            style={{
              position: "absolute",
              inset: 14,
              border: `2px solid ${PAPER.RULE}`,
              outline: `1px solid ${PAPER.RULE}`,
              outlineOffset: -8,
              pointerEvents: "none",
            }}
          />
          <div style={{ display: "flex", alignItems: "baseline", gap: 26 }}>
            <div
              style={{
                color: PAPER.INK_LABEL,
                fontFamily: FONT_FAMILY,
                fontSize: 72,
                fontWeight: 800,
                lineHeight: 1,
              }}
            >
              {num}
            </div>
            <div
              style={{
                color: PAPER.INK_SUB,
                fontFamily: FONT_FAMILY,
                fontSize: 40,
                fontWeight: 500,
                letterSpacing: "8px",
              }}
            >
              사건 기록
            </div>
          </div>
          <div style={{ height: 3, width: lineW, background: PAPER.INK_LABEL, margin: "24px 0 22px" }} />
          <div
            style={{
              color: PAPER.INK,
              fontFamily: FONT_FAMILY,
              fontSize: 88,
              fontWeight: 800,
              lineHeight: 1.18,
              wordBreak: "keep-all",
            }}
          >
            {heading}
          </div>
          {sourceLabel ? (
            <div
              style={{
                marginTop: 30,
                paddingTop: 18,
                borderTop: `1px solid ${PAPER.RULE}`,
                color: PAPER.INK_SUB,
                fontFamily: FONT_FAMILY,
                fontSize: 40,
                fontWeight: 600,
                letterSpacing: "2px",
              }}
            >
              기록 출처 · {sourceLabel}
            </div>
          ) : null}
        </div>
      </>
    );
  }

  // ── casefile: 수사 파일 표지 — 괘선, 자간 넓힌 파일 번호, '기록' 도장 ──
  if (pack.id === "casefile") {
    return (
      <>
        <AbsoluteFill style={{ background: "rgba(4,8,13,0.66)", opacity: vis }} />
        <AbsoluteFill style={{ background: CASEFILE_RULES, opacity: vis }} />
        <div
          style={{
            position: "absolute",
            left: 120,
            right: 120,
            top: 330,
            opacity: vis,
            transform: `translateX(${(1 - inAmt) * -14}px)`,
          }}
        >
          <div
            style={{
              color: accent,
              fontFamily: FONT_FAMILY,
              fontSize: 44,
              fontWeight: 700,
              letterSpacing: "12px",
              lineHeight: 1,
            }}
          >
            수사 기록 · {num}
          </div>
          <div
            style={{
              height: 2,
              width: lineW * 4, // 도장(오른쪽) 앞에서 끊는다
              background: FILE.RULE_STRONG,
              margin: "26px 0 30px",
            }}
          />
          <div
            style={{
              color: TEXT,
              fontFamily: FONT_FAMILY,
              fontSize: 88,
              fontWeight: 800,
              lineHeight: 1.18,
              wordBreak: "keep-all",
              maxWidth: 1180,
              textShadow: "0 4px 20px rgba(0,0,0,0.92)",
            }}
          >
            {heading}
          </div>
          {sourceLabel ? (
            <div
              style={{
                marginTop: 34,
                color: FILE.TAG,
                fontFamily: FONT_FAMILY,
                fontSize: 40,
                fontWeight: 600,
                letterSpacing: "3px",
                textShadow: "0 2px 10px rgba(0,0,0,0.9)",
              }}
            >
              기록 출처 · {sourceLabel}
            </div>
          ) : null}
        </div>
        {/* 도장 — 정적인 기울기만, 움직임은 페이드뿐 */}
        <div
          style={{
            position: "absolute",
            right: 200,
            top: 300,
            transform: "rotate(-7deg)",
            opacity: 0.9 * vis,
            border: `6px solid ${FILE.STAMP}`,
            outline: `2px solid ${FILE.STAMP}`,
            outlineOffset: 6,
            padding: "8px 30px 12px 44px",
            color: FILE.STAMP,
            fontFamily: FONT_FAMILY,
            fontSize: 80,
            fontWeight: 800,
            letterSpacing: "14px",
            lineHeight: 1,
          }}
        >
          기록
        </div>
      </>
    );
  }

  // ── noir: 예전 오프너 그대로 (+ 출처가 있을 때만 배지 한 줄) ──
  return (
    <>
      <AbsoluteFill style={{ background: "rgba(5,7,10,0.52)", opacity: vis }} />
      <div
        style={{
          position: "absolute",
          left: 120,
          top: 360,
          opacity: vis,
          transform: `translateX(${(1 - inAmt) * -14}px)`,
        }}
      >
        <div style={{ height: 6, width: lineW, background: accent, borderRadius: 3, marginBottom: 30 }} />
        <div
          style={{
            color: accent,
            fontFamily: FONT_FAMILY,
            fontSize: 72,
            fontWeight: 700,
            lineHeight: 1,
          }}
        >
          {num}
        </div>
        <div
          style={{
            marginTop: 18,
            color: TEXT,
            fontFamily: FONT_FAMILY,
            fontSize: 88,
            fontWeight: 800,
            lineHeight: 1.18,
            wordBreak: "keep-all",
            textShadow: "0 4px 20px rgba(0,0,0,0.92)",
          }}
        >
          {heading}
        </div>
        {sourceLabel ? (
          <div
            style={{
              display: "inline-block",
              marginTop: 30,
              padding: "8px 20px 10px",
              border: `2px solid ${accent}`,
              borderRadius: 4,
              background: "rgba(5,7,10,0.55)",
              color: SUB_TEXT,
              fontFamily: FONT_FAMILY,
              fontSize: 40,
              fontWeight: 600,
              letterSpacing: "2px",
            }}
          >
            기록 출처 · {sourceLabel}
          </div>
        ) : null}
      </div>
    </>
  );
};

/** casefile 팩 바탕 괘선 — 72px 간격 가로줄 + 왼쪽 여백의 붉은 세로줄(수사 노트) */
const CASEFILE_RULES = [
  "linear-gradient(90deg, transparent 0, transparent 82px, rgba(224,69,58,0.38) 82px, rgba(224,69,58,0.38) 85px, transparent 85px)",
  "repeating-linear-gradient(180deg, transparent 0, transparent 71px, rgba(200,220,240,0.06) 71px, rgba(200,220,240,0.06) 72px)",
].join(", ");

/**
 * 자료 프레임 — 화면 전체를 쓰는 한 장짜리 기록판.
 * 여기서는 **하단 자막을 띄우지 않는다.** main 이 곧 지금 말하는 문장이다.
 *
 * 팩별 차이(배치·글자 크기·등장 타이밍은 셋 다 같다):
 *  noir     — 예전 그대로. 사진 위 흰 글자 + 그림자
 *  archive  — 글자 그룹 뒤에 미색 기록지 한 장. 종이 위라 그림자 대신 진한 잉크색
 *  casefile — 바탕 괘선·붉은 여백선, 테두리 꼬리표 라벨, 라벨 아래 가는 괘선, 문서번호
 */
const DataFrame: React.FC<{
  kind: LongformFrameKind;
  label: string;
  main: string;
  support?: string;
  visual?: ResolvedVisual;
  accent: string;
  emphasis: "normal" | "tension" | "reveal";
  timelinePos?: number;
  timelineTotal: number;
  pack: StylePack;
  fileNo: string;
}> = ({
  kind,
  label,
  main,
  support,
  visual,
  accent,
  emphasis,
  timelinePos,
  timelineTotal,
  pack,
  fileNo,
}) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [2, 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const supportEnter = interpolate(frame, [14, 26], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  // 타임라인 세로선의 '자라나는' 애니메이션. 예전엔 최종 높이(300/420px)를
  // 미리 추측해서 interpolate 했는데, 그룹을 세로 중앙 정렬로 바꾸면서 본문
  // 줄 수에 따라 실제 높이가 매번 달라진다. scaleY 는 레이아웃이 아니라 페인트
  // 단계에서만 동작하므로, flex stretch 로 정해진 실제 높이를 그대로 두고
  // 자라나는 것처럼 보이게만 하면 된다 — 높이를 몰라도 애니메이션이 맞는다.
  const railGrow = interpolate(frame, [6, 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const isTimeline = kind === "timeline";
  const isQuestion = kind === "question";
  const isPaper = pack.id === "archive";
  const isFile = pack.id === "casefile";
  const lc = isPaper ? (kind === "problem" ? PAPER.INK_WARN : PAPER.INK_LABEL) : labelColor(kind, accent);
  const shown = isTimeline ? normalizeDateLabel(label) : label;

  // casefile: 왼쪽 위 문서번호 — 읽을 정보가 아니라 '파일' 감각만 준다
  const fileTag = isFile ? (
    <div
      style={{
        position: "absolute",
        left: 120,
        top: 52,
        opacity: 0.9 * enter,
        color: FILE.TAG,
        fontFamily: FONT_FAMILY,
        fontSize: 30,
        fontWeight: 600,
        letterSpacing: "8px",
        textShadow: "0 2px 10px rgba(0,0,0,0.9)",
      }}
    >
      문서 {fileNo}
    </div>
  ) : null;

  // 그래픽이 붙은 문장은 그래픽이 화면의 주인공이다. 같은 문장을 100px 로
  // 또 띄우면 '자막의 확대판'이 되어 그래픽을 넣은 의미가 없어진다.
  if (visual) {
    return (
      <>
        <AbsoluteFill style={{ background: scrim() }} />
        {isFile ? <AbsoluteFill style={{ background: CASEFILE_RULES, opacity: enter }} /> : null}
        {isPaper ? (
          // 수치 화면은 흰 글자 그대로 두고, 기록지 테두리만 둘러 같은 팩으로 묶는다
          <div
            style={{
              position: "absolute",
              left: 64,
              right: 64,
              top: 60,
              bottom: 220,
              border: "2px solid rgba(233,222,197,0.30)",
              outline: "1px solid rgba(233,222,197,0.18)",
              outlineOffset: -12,
              opacity: enter,
            }}
          />
        ) : null}
        {fileTag}
        <VisualQuantity visual={visual} accent={accent} />
      </>
    );
  }

  const labelEl = (
    <div
      style={{
        color: lc,
        fontFamily: FONT_FAMILY,
        fontSize: isTimeline ? 92 : 60,
        fontWeight: isTimeline ? 800 : 700,
        lineHeight: 1.1,
        letterSpacing: isTimeline ? (isFile ? "4px" : undefined) : isFile ? "6px" : "2px",
        opacity: enter,
        transform: `translateY(${(1 - enter) * 10}px)`,
        textShadow: isPaper
          ? "none"
          : isTimeline
            ? "0 3px 16px rgba(0,0,0,0.9)"
            : "0 3px 14px rgba(0,0,0,0.9)",
        marginBottom: isFile ? 16 : isTimeline ? 14 : 30,
        ...(isFile && !isTimeline
          ? { border: `3px solid ${lc}`, padding: "4px 22px 8px 26px", background: "rgba(4,8,13,0.45)" }
          : {}),
        ...(isFile && isTimeline ? { fontVariantNumeric: "tabular-nums" as const } : {}),
      }}
    >
      {shown}
    </div>
  );

  // casefile: 라벨과 본문 사이 가는 괘선 (오프너와 같은 선)
  const ruleEl = isFile ? (
    <div
      style={{
        width: "100%",
        height: 2,
        background: `linear-gradient(90deg, ${FILE.RULE_STRONG} 0%, ${FILE.RULE} 70%, transparent 100%)`,
        marginBottom: 22,
        transform: `scaleX(${railGrow})`,
        transformOrigin: "left",
      }}
    />
  ) : null;

  const bodyEl = (
    <div
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "stretch",
        width: "100%",
      }}
    >
      {isTimeline ? (
        // 세로선 — 예전엔 최종 높이(300/420px)를 미리 추측해서 interpolate 했다.
        // 그룹을 가운데 정렬로 바꾸면서 본문 줄 수에 따라 실제 높이가 매번
        // 달라지므로, alignItems:"stretch" 로 옆 텍스트 칼럼과 같은 높이를
        // 그대로 받고(레이아웃), scaleY 로 자라나는 것처럼만 보이게 한다(페인트).
        <div style={{ position: "relative", width: 5, marginRight: 99, flexShrink: 0 }}>
          <div
            style={{
              position: "absolute",
              inset: 0,
              transform: `scaleY(${railGrow})`,
              transformOrigin: "top",
              background: isPaper
                ? `linear-gradient(180deg, ${lc} 0%, rgba(90,62,30,0.18) 100%)`
                : isFile
                  ? lc
                  : `linear-gradient(180deg, ${lc} 0%, rgba(255,255,255,0.12) 100%)`,
              borderRadius: isFile ? 0 : 3,
            }}
          />
        </div>
      ) : null}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            color: isPaper
              ? emphasis === "reveal"
                ? PAPER.INK_REVEAL
                : PAPER.INK
              : emphasis === "reveal"
                ? "#FFD9D2"
                : TEXT,
            fontFamily: FONT_FAMILY,
            fontSize: isQuestion ? 108 : 100,
            fontWeight: 800,
            lineHeight: 1.13,
            wordBreak: "keep-all",
            textWrap: "balance",
            textShadow: isPaper ? "none" : "0 4px 20px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.9)",
            opacity: enter,
            transform: `translateY(${(1 - enter) * 12}px)`,
            // 안전장치 — 프롬프트 상한(40자)을 크게 넘긴 문장이 와도 안전선을 못 넘게
            display: "-webkit-box",
            WebkitBoxOrient: "vertical",
            WebkitLineClamp: 3,
            overflow: "hidden",
          }}
        >
          {main}
        </div>

        {support ? (
          <div
            style={{
              marginTop: 40,
              marginRight: 40,
              opacity: supportEnter,
              transform: `translateY(${(1 - supportEnter) * 10}px)`,
              color: isPaper ? PAPER.INK_SUB : SUB_TEXT,
              fontFamily: FONT_FAMILY,
              fontSize: 80,
              fontWeight: 700,
              lineHeight: 1.2,
              wordBreak: "keep-all",
              textWrap: "balance",
              textShadow: isPaper ? "none" : "0 3px 16px rgba(0,0,0,0.92)",
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 2,
              overflow: "hidden",
            }}
          >
            {support}
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      {/* 글자가 놓인 자리만 눌러 배경 사진은 형태를 남긴다 */}
      <AbsoluteFill
        style={{
          background: isPaper
            ? "linear-gradient(180deg, rgba(8,6,4,0.58) 0%, rgba(8,6,4,0.78) 22%, rgba(8,6,4,0.78) 74%, rgba(8,6,4,0.62) 100%)"
            : "linear-gradient(180deg, rgba(5,7,10,0.52) 0%, rgba(5,7,10,0.74) 22%, rgba(5,7,10,0.74) 74%, rgba(5,7,10,0.58) 100%)",
        }}
      />
      {isFile ? <AbsoluteFill style={{ background: CASEFILE_RULES, opacity: enter }} /> : null}
      {fileTag}

      {/* 증거는 큰 번호를 배경 장식으로 (읽지 못해도 되는 요소).
          본문(top 262~)과 겹치면 96px 문장이 읽히지 않으므로 아래쪽 빈 영역에 둔다. */}
      {kind === "evidence" ? (
        <div
          style={{
            position: "absolute",
            right: 110,
            bottom: 20,
            color: isPaper ? "#E9DEC5" : "#ffffff",
            opacity: 0.11 * enter,
            fontFamily: FONT_FAMILY,
            fontSize: 300,
            fontWeight: 800,
            lineHeight: 1,
          }}
        >
          {(label.match(/\d+/)?.[0] ?? "").padStart(2, "0")}
        </div>
      ) : null}

      {/*
        라벨(날짜) + 본문 + 보조 문구를 한 그룹으로 묶어 화면 중앙 대역
        (FRAME_V_TOP~FRAME_V_BOTTOM) 안에서 justifyContent:"center" 로 놓는다.
        예전엔 라벨 top:96/104, 본문 top:194/210 처럼 고정값을 썼는데, 문장
        길이가 회차마다 달라서 어떤 컷은 화면 위쪽에, 어떤 컷은 중간 밑에
        떠 있는 것처럼 보였다 — "위/아래 쏠림" 피드백의 원인. 그룹째로 가운데
        정렬하면 길이가 달라도 항상 같은 무게중심에서 시작한다. 가로는 그대로
        왼쪽 정렬(alignItems:"flex-start").
      */}
      <div
        style={{
          position: "absolute",
          left: 120,
          right: 120,
          top: FRAME_V_TOP,
          bottom: FRAME_V_BOTTOM,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
        }}
      >
        {isPaper ? (
          // 종이는 레이아웃 밖(absolute)으로 번지게 깐다 — 글자 위치·줄바꿈은 noir 와
          // 똑같이 두고 종이 여백만 바깥으로 늘어나므로 안전선 계산이 그대로다.
          <div
            style={{
              position: "relative",
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: -64,
                right: -64,
                // 최악(본문 3줄+보조 2줄)에서도 종이 아랫변이 안전선(812) 위에 남도록
                top: -40,
                bottom: -34,
                background: PAPER.BG,
                boxShadow: PAPER.SHADOW,
                border: `1px solid ${PAPER.EDGE}`,
                opacity: enter,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 14,
                  border: `2px solid ${PAPER.RULE}`,
                }}
              />
            </div>
            <div style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
              {labelEl}
              {bodyEl}
            </div>
          </div>
        ) : (
          <>
            {labelEl}
            {ruleEl}
            {bodyEl}
          </>
        )}
      </div>

      {/* 타임라인 진행 점 — 읽는 정보가 아니라 위치 감각만 준다 */}
      {isTimeline && timelineTotal > 1 ? (
        <div style={{ position: "absolute", left: 120, bottom: 96, display: "flex", gap: 22 }}>
          {Array.from({ length: timelineTotal }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: isFile ? 0 : 7,
                background:
                  i === timelinePos
                    ? accent
                    : i < (timelinePos ?? 0)
                      ? "rgba(255,255,255,0.35)"
                      : "rgba(255,255,255,0.12)",
              }}
            />
          ))}
        </div>
      ) : null}
    </>
  );
};

/**
 * 내레이션 화면 — 배경 위에 하단 자막만.
 * 화면에서 의미를 갖는 텍스트 블록은 이것 하나뿐이다.
 * 팩마다 패널 모양만 다르고, 바탕 불투명도는 noir 이상으로 둔다(대비를 깎지 않는다).
 */
const NarrationSubtitle: React.FC<{
  text: string;
  emphasis: "normal" | "tension" | "reveal";
  accent: string;
  pack: StylePack;
}> = ({ text, emphasis, accent, pack }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [1, 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: easeOut,
  });
  const bar = emphasis === "reveal" ? "#FF6B5A" : accent;
  const panel =
    pack.id === "archive"
      ? {
          borderRadius: 2,
          background:
            "linear-gradient(90deg, rgba(17,12,7,0.93) 0%, rgba(17,12,7,0.90) 62%, rgba(17,12,7,0.85) 100%)",
          boxShadow: "inset 0 0 0 1px rgba(233,222,197,0.16)",
        }
      : pack.id === "casefile"
        ? {
            borderRadius: 0,
            background: "rgba(6,10,15,0.92)",
            borderTop: `2px solid ${FILE.RULE_STRONG}`,
          }
        : {
            borderRadius: 6,
            background:
              "linear-gradient(90deg, rgba(7,10,15,0.92) 0%, rgba(7,10,15,0.88) 62%, rgba(7,10,15,0.82) 100%)",
          };

  return (
    <div
      style={{
        position: "absolute",
        left: 120,
        right: 120,
        bottom: SAFE_BOTTOM,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 8}px)`,
        padding: "26px 40px 30px 40px",
        borderLeft: `10px solid ${bar}`, // 폰 인라인(852px)에서도 강조바가 보이도록
        ...panel,
      }}
    >
      <div
        style={{
          color: TEXT,
          fontFamily: FONT_FAMILY,
          fontSize: 92,
          fontWeight: 800,
          lineHeight: 1.18,
          textAlign: "left",
          wordBreak: "keep-all",
          textWrap: "balance",
          textShadow: "0 3px 14px rgba(0,0,0,0.9)",
        }}
      >
        {text}
      </div>
    </div>
  );
};

/** 워터마크는 첫 챕터에서 잠깐만 — 상시 표시는 시선만 뺏는다 */
const Watermark: React.FC = () => {
  const frame = useCurrentFrame();
  const vis = interpolate(frame, [60, 75, 165, 180], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  if (vis <= 0.002) return null;
  return (
    <div
      style={{
        position: "absolute",
        right: 120,
        // 유튜브 상단 정보바(제목·채널)가 컨트롤 표시 때 여기까지 내려온다
        top: 150,
        opacity: 0.34 * vis,
        color: "#ffffff",
        fontFamily: FONT_FAMILY,
        fontSize: 28,
        fontWeight: 700,
        letterSpacing: "1px",
        textShadow: "0 2px 10px rgba(0,0,0,0.85)",
      }}
    >
      @mystery.cut
    </div>
  );
};

/**
 * 유튜브 커스텀 썸네일 (1280x720).
 *
 * 설계 기준은 1280px 이 아니라 **360px** 이다 — 시청자가 실제로 보는 크기가
 * 피드의 360×202 라서, 크게 놓고 예쁜 것보다 작게 줄였을 때 한눈에 읽히는
 * 쪽이 이긴다. 4개 안을 360px 로 놓고 비교해 정했다.
 *
 * 45세 이상이 87%인 시청자층에 맞춘 선택:
 * - 노랑(#FFE14D) 본문 + 두꺼운 검정 외곽선 — 어두운 배경에서 대비가 가장 크고,
 *   사진 밝기가 어떻든 글자가 항상 이긴다(스톡 사진은 밝기를 고를 수 없다).
 * - 마지막 줄은 빨간 박스에 흰 글자 — 시선이 꽂히는 지점을 하나만 만든다.
 * - 2026-11: 55세 이상 77%·휴대폰 86% 실측에 맞춰 문구를 8~14자로 줄이고 글자를 키웠다.
 *   글자가 놓인 쪽만 어둡게 눌러 사진 속 사물 하나가 오른쪽에 또렷이 남게 한다.
 * - 배지는 왼쪽 위 구석에 작게 고정해 문구를 밀거나 가리지 않는다.
 *
 * 자극적이되 낚시는 아니다 — 문구는 대본이 실제로 다루는 내용이어야 한다.
 * 유튜브는 '오해를 부르는 메타데이터'를 수익창출 감점 사유로 든다.
 */
const THUMB_YELLOW = "#FFE14D";
const THUMB_RED = "#E01020";
/** 빨간 박스로 강조할 수 있는 마지막 줄 길이 상한 — 넘으면 박스가 화면을 덮는다 */
const THUMB_BOX_MAX = THUMB_LINE_MAX;
/** 글자 영역 폭. 나머지 오른쪽은 사진 속 사물이 보이는 자리다 */
const THUMB_TEXT_WIDTH = 1120;
/** 두 줄 글자 크기 합 상한(720 높이에서 배지·여백을 뺀 값)과 줄 사이 크기 차이 상한 */
const THUMB_FONT_SUM_MAX = 520;
const THUMB_LINE_RATIO_MAX = 1.3;
/** textEm 은 넉넉한 어림값이라 실제 Pretendard 폭은 이 정도다(스틸 실측) */
const THUMB_REAL_WIDTH = 0.85;

export const LongformThumb: React.FC<LongformInputProps> = ({
  thumbTitle,
  thumbBadge,
  chapters,
  thumbBgSrc,
  grade,
  thumbStyle,
}) => {
  ensureFonts();
  const photo = Boolean(thumbStyle);
  const calm = thumbStyle === 'photoCalm';
  // 썸네일 전용 사진이 있으면 그것, 없으면 1챕터 배경으로 폴백
  const bgSrc = thumbBgSrc ?? chapters[0]?.bgSrc;
  const lines = (thumbTitle ?? "")
    .replace(/\\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  // 글자 수만 세면 크기가 안 맞는다 — 한글은 전각(1em)이고 숫자·라틴은 그 절반쯤,
  // 공백은 더 좁다. '37년 만에'와 '존재하지만'은 둘 다 5자지만 폭이 다르다.
  // 실제 폭을 em 으로 어림해 상자에 맞춰야 넘치지도 비지도 않는다.
  const widest = Math.max(...lines.map(textEm), 0.1);
  // 줄마다 폭에 맞춰 키운다 — 짧은 줄까지 긴 줄 크기에 묶으면 휴대폰에서 손해다
  const baseSize = Math.min(216, Math.max(104, THUMB_TEXT_WIDTH / widest));
  const rawSizes = lines.map((l) =>
    Math.min(216, baseSize * THUMB_LINE_RATIO_MAX, Math.max(104, THUMB_TEXT_WIDTH / Math.max(textEm(l), 0.1))),
  );
  const sum = rawSizes.reduce((a, b) => a + b, 0);
  const fit = sum > THUMB_FONT_SUM_MAX ? THUMB_FONT_SUM_MAX / sum : 1;
  const sizes = rawSizes.map((s) => Math.round(s * fit));
  // 실제 글자 끝 위치까지만 어둡게 눌러, 짧은 문구일수록 사진이 더 드러나게 한다
  const textPx = Math.max(...lines.map((l, i) => textEm(l) * sizes[i] * THUMB_REAL_WIDTH), 0);
  const textEndPct = Math.min(88, Math.round(((64 + 56 + textPx) / 1280) * 100));
  // 외곽선이 두꺼우면 글자가 뭉개져 '사건 요약 쇼츠'처럼 보인다. 5%면 사진 위에서
  // 읽히면서도 글자 형태가 살아 있다(160px 글자 → 8px).
  const strokeCss = (fontSize: number) =>
    ({ WebkitTextStroke: `${Math.round(fontSize * (photo ? 0.09 : 0.05))}px #000`, paintOrder: "stroke fill" }) as const;
  const last = lines.length - 1;
  // 마지막 줄이 짧을 때만 빨간 박스 — 길면 박스가 화면을 덮어 오히려 안 읽힌다
  const boxed = lines.length > 1 && lines[last].length <= THUMB_BOX_MAX;

  return (
    <AbsoluteFill style={{ backgroundColor: "#07080b" }}>
      {bgSrc ? (
        <Img
          src={staticFile(bgSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: "scale(1.06)",
            filter: photo ? "brightness(1.02) saturate(1.08)" : `${grade?.bgFilter ?? ""} brightness(0.92) saturate(0.95)`.trim(),
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background: "radial-gradient(circle at 40% 40%, #1a1f2e 0%, #0b0d14 60%, #06070a 100%)",
          }}
        />
      )}
      {/* 글자가 놓이는 쪽만 눌러 노란 글자가 이기게 하고, 오른쪽 사물은 살린다 */}
      <AbsoluteFill
        style={{
          background: photo
            ? "linear-gradient(90deg, rgba(4,5,8,0.5) 0%, rgba(4,5,8,0.28) 55%, rgba(4,5,8,0) 100%)"
            : `linear-gradient(90deg, rgba(4,5,8,0.92) 0%, rgba(4,5,8,0.82) ${Math.max(20, textEndPct - 16)}%, rgba(4,5,8,0.08) ${Math.min(100, textEndPct + 12)}%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: 0,
          bottom: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          gap: 18,
        }}
      >
        {lines.map((l, i) =>
          boxed && i === last && !calm ? (
            <div key={i} style={{ background: THUMB_RED, padding: `6px 28px ${Math.round(sizes[i] * 0.09)}px` }}>
              <span
                style={{
                  ...strokeCss(sizes[i]),
                  color: "#fff",
                  fontFamily: FONT_FAMILY,
                  fontSize: sizes[i],
                  fontWeight: 800,
                  lineHeight: 1,
                  letterSpacing: "-5px",
                }}
              >
                {l}
              </span>
            </div>
          ) : (
            <div
              key={i}
              style={{
                ...strokeCss(sizes[i]),
                color: calm ? (i === last && lines.length > 1 ? THUMB_YELLOW : "#fff") : i === last && lines.length > 1 ? "#fff" : THUMB_YELLOW,
                fontFamily: FONT_FAMILY,
                fontSize: sizes[i],
                fontWeight: 800,
                lineHeight: 1.0,
                letterSpacing: "-5px",
                wordBreak: "keep-all",
              }}
            >
              {l}
            </div>
          ),
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 64,
          top: 26,
          background: calm ? "rgba(0,0,0,0.72)" : THUMB_RED,
          color: "#fff",
          fontFamily: FONT_FAMILY,
          fontSize: 30,
          fontWeight: 800,
          letterSpacing: "1px",
          padding: "6px 16px",
        }}
      >
        {thumbBadge?.trim() || "실화 사건 기록"}
      </div>
    </AbsoluteFill>
  );
};
