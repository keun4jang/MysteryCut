import React from "react";
import { findVote } from "../lib/vote.js";
import { OVERLAY_PROPS } from "../lib/toonSpec.js";
import { ToonScene } from "./Toon.js";
import { pickPunches, splitCaption, splitToCount, chunkAt, type Punch } from "../lib/punch.js";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { NarratedSegment, ReelInputProps, ReelTheme } from "../types.js";
import { breathFramesAfter, THUMB_FRAMES, totalDurationInFrames } from "./timing.js";
import { ensureFonts, FONT_FAMILY } from "./fonts.js";

// 기본 테마 (theme 미지정 시)
const DEFAULT_THEME: ReelTheme = {
  colors: { normal: "#ffffff", tension: "#ffd76b", reveal: "#ff5a5a" },
  boxStyle: "box",
  kenburns: "in",
};
// 어두운 미스터리 배경음(항상 깔리도록) — 폰 스피커에서도 들리는 중음역 포함
const BGM_VOLUME = 0.26;
// 반전 순간 BGM 을 여기까지 낮춰 나레이션만 남긴다 (무음에 가까운 '숨 죽임')
const BGM_DIP_VOLUME = 0.13;

// ── 전환·모션 상수 (프레임, 30fps 기준) ──
const DISSOLVE_FRAMES = 6; // 같은 장면 안 컷 연결: 6f 소프트 디졸브
const CAPTION_DELAY = 2; //   자막은 배경보다 2f 늦게 —
const CAPTION_IN = 9; //      9f 에 걸쳐 떠오르듯 등장 (컷마다 '치는' 느낌 제거)
const CAPTION_OUT = 4; //     디졸브로 이어질 때 자막 먼저 4f 퇴장
const easeOutSoft = Easing.bezier(0.22, 1, 0.36, 1);

// 자막 패널 소형 라벨 — 세그먼트 톤에 맞는 방송 다큐식 분류표
/** 자막 상자 위 작은 노란 분류 글씨(사건 기록·핵심 정황·사건의 반전). 12/27 사장님 지시로 끔 */
const SHOW_PANEL_LABEL = false;
const PANEL_LABELS: Record<NarratedSegment["emphasis"], string> = {
  normal: "사건 기록",
  tension: "핵심 정황",
  reveal: "사건의 반전",
};

/** 미스터리 릴스: 장면(챕터) 단위 배경 + 장르 그레이드 + 자막 + 나레이션 + BGM */
export const MysteryReel: React.FC<ReelInputProps> = ({
  segments,
  bgmSrc,
  theme,
  thumbTitle,
  thumbBadge,
}) => {
  const { fps } = useVideoConfig();
  ensureFonts(); // Pretendard 폰트 로드 (렌더 전 대기)
  const t = theme ?? DEFAULT_THEME;

  // ── 타임라인 사전 계산 (렌더 결정적: 입력 props 만의 순수 함수) ──
  const slots = segments.map((seg, i) => {
    const audioFrames = Math.max(1, Math.round(seg.durationInSeconds * fps));
    // '숨' 간격을 세그먼트 길이에 포함시켜 화면을 끊김 없이 이어 붙인다.
    const breath = i < segments.length - 1 ? breathFramesAfter(seg.emphasis, fps) : 0;
    return audioFrames + breath;
  });
  const startFrames: number[] = [];
  {
    let f = thumbTitle ? THUMB_FRAMES : 0;
    slots.forEach((len) => {
      startFrames.push(f);
      f += len;
    });
  }
  // 롱폼 유도 배지 노출 구간 — 대본 프롬프트가 정의하는 "마무리 구간"(마지막 3
  // 세그먼트)과 정확히 맞춘다. 결말이 밝혀진 뒤부터만 뜨므로 본문 이탈을 유발하지 않는다.
  const totalFrames = totalDurationInFrames(segments, fps, Boolean(thumbTitle));
  const ctaStart = startFrames[Math.max(0, segments.length - 3)] ?? 0;
  const vote = findVote(segments);
  // 12/26: 숫자를 화면에 크게 박는다(영상당 최대 5번) — 투표 카드가 뜨는 구간은 뺀다
  const punches = pickPunches(segments);

  // 장면(비주얼 챕터) 판별 — sceneIndex 가 없는 구버전 데이터는 컷=장면(디졸브 없음)
  const sceneOf = (i: number) => segments[i].sceneIndex ?? i;
  // 같은 장면 안의 다음 컷으로는 6f 디졸브, 장면 경계·반전 시작은 하드컷
  const dissolvesIn = (i: number) =>
    i > 0 &&
    sceneOf(i) === sceneOf(i - 1) &&
    !(segments[i].emphasis === "reveal" && segments[i - 1].emphasis !== "reveal");

  // 반전 임팩트 지점: 연속 reveal 은 첫 컷만, 영상당 최대 2회 (남발하면 무뎌진다)
  const impactSet = new Set<number>(
    segments
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => s.emphasis === "reveal" && segments[i - 1]?.emphasis !== "reveal")
      .map(({ i }) => i)
      .slice(0, 2),
  );

  // BGM 딥: 반전 0.4초 전부터 잦아들어 하드컷 순간 최저 → 1.2초 유지 → 1.6초 복귀
  const impactStarts = [...impactSet].map((i) => startFrames[i]);
  const bgmVolume = (f: number): number => {
    let v = BGM_VOLUME;
    for (const s of impactStarts) {
      const pre = s - Math.round(fps * 0.4);
      const hold = s + Math.round(fps * 1.2);
      const back = hold + Math.round(fps * 1.6);
      if (f >= pre && f < s) {
        v = Math.min(v, interpolate(f, [pre, s], [BGM_VOLUME, BGM_DIP_VOLUME]));
      } else if (f >= s && f < hold) {
        v = Math.min(v, BGM_DIP_VOLUME);
      } else if (f >= hold && f < back) {
        v = Math.min(v, interpolate(f, [hold, back], [BGM_DIP_VOLUME, BGM_VOLUME]));
      }
    }
    return v;
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {thumbTitle ? (
        <Sequence from={0} durationInFrames={THUMB_FRAMES}>
          <ThumbnailCard title={thumbTitle} badge={thumbBadge} bgSrc={segments[0]?.bgSrc} theme={t} />
        </Sequence>
      ) : null}
      {segments.map((seg, i) => {
        // 다음 컷이 디졸브로 들어오면 이 컷의 배경을 6f 더 남겨 겹침 구간을 만든다
        // (뒤 시퀀스가 위에 쌓이므로 from 계산·오디오 타이밍은 그대로다)
        const tail = i < segments.length - 1 && dissolvesIn(i + 1) ? DISSOLVE_FRAMES : 0;
        // 같은 장면의 컷들은 배경 영상을 끊지 않고 이어서 튼다 — 장면 첫 컷부터 지난 프레임 수
        const sceneOf = (k: number) => segments[k].sceneIndex ?? k;
        let first = i;
        while (first > 0 && sceneOf(first - 1) === sceneOf(i)) first--;
        const sceneOffset = startFrames[i] - startFrames[first];
        return (
          <Sequence key={i} from={startFrames[i]} durationInFrames={slots[i] + tail}>
            {/* 나레이션: 오디오는 파일 길이만큼 재생, 남는 시간은 자연 무음(호흡) */}
            <Audio src={staticFile(seg.audioSrc)} />
            <SegmentView
              seg={seg}
              index={i}
              slotFrames={slots[i]}
              sceneOffset={sceneOffset}
              theme={t}
              dissolveIn={dissolvesIn(i)}
              dissolveOut={tail > 0}
              impact={impactSet.has(i)}
              preImpact={impactSet.has(i + 1)}
              punch={vote && i >= vote.start ? undefined : punches.get(i)}
            />
          </Sequence>
        );
      })}

      {bgmSrc ? <Audio src={staticFile(bgmSrc)} volume={bgmVolume} loop /> : null}
      <Watermark />
      {/* ★쇼츠→롱폼 교차유도(2026-08-27)가 설명란·댓글 텍스트뿐이라 사실상 안 읽힌다
          (실측 2026-09-13: 재생목록 90일 유입 7회). 유사 채널 리서치 결론과 일치 —
          텍스트 링크보다 영상 안의 시각적 신호가 실제 전환을 만든다. 나레이션 대본의
          엔딩(마지막 3세그먼트)은 리텐션·루프 재생을 위해 이미 정교하게 튜닝돼 있어
          그대로 두고, 순수 시각 오버레이만 그 구간에 겹쳐 얹는다 — 이야기 본문 시청엔
          전혀 끼어들지 않고, 시청자가 결말을 다 보고 "다음엔 뭐 볼까" 하는 바로 그
          타이밍에만 뜬다. */}
      <Sequence from={ctaStart} durationInFrames={Math.max(1, totalFrames - ctaStart)}>
        <LongformCTA />
      </Sequence>
      {/* 12/16 인스타 분석: 캡션 속 '1번/2번' 질문은 묻혀서 댓글 0개 → 대본의 번호 질문을 화면에 크게 띄운다 */}
      {vote ? (
        <Sequence from={startFrames[vote.start]} durationInFrames={Math.max(1, totalFrames - startFrames[vote.start])}>
          <VoteCard options={vote.options} accent={t.colors.tension} high={segments.some((s) => s.toon)} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

// 같은 사진을 나눠 쓰는 컷들의 크롭·줌 변주 — 사진 1장이라도 다른 프레이밍으로
const SHOT_VARIANTS = [
  { z0: 1.04, z1: 1.12, pos: "50% 42%" }, // 기본 프레이밍
  { z0: 1.14, z1: 1.22, pos: "44% 30%" }, // 더 당긴 컷, 초점 위쪽
  { z0: 1.1, z1: 1.18, pos: "58% 60%" }, // 반대편 아래 초점
];

/** 정적 필름 그레인 — 시드 고정 SVG 노이즈(프레임마다 동일 → 렌더 결정적) */
const grainUri = (seed: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${seed}" stitchTiles="stitch"/></filter><rect width="240" height="240" filter="url(#n)"/></svg>`,
  )}`;

const SegmentView: React.FC<{
  seg: NarratedSegment;
  index: number;
  slotFrames: number;
  /** 이 컷이 속한 장면이 시작된 뒤 지난 프레임 수 — 배경 영상을 컷 사이에 이어 틀기 위한 값 */
  sceneOffset: number;
  theme: ReelTheme;
  /** 이 컷이 앞 컷에서 디졸브로 이어져 들어오는가 (같은 장면) */
  dissolveIn: boolean;
  /** 다음 컷이 디졸브로 들어오는가 (자막을 먼저 4f 퇴장시킨다) */
  dissolveOut: boolean;
  /** 반전 임팩트 컷 — 하드컷 + 펀치 줌 (BGM 딥은 상위에서) */
  impact: boolean;
  /** 다음 컷이 반전 — 마지막 0.6초 화면을 조여 '숨을 죽인다' */
  preImpact: boolean;
  /** 이 컷에서 화면에 크게 박을 숫자 */
  punch?: Punch;
}> = ({ seg, index, slotFrames, sceneOffset, theme, dissolveIn, dissolveOut, impact, preImpact, punch }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grade = theme.grade;
  // 만화 장면(12/26 시험) — 있으면 사진·영상 대신 코드로 그린 만화를 깐다
  // 숫자 강조가 오른쪽 위에 박히는 컷에서는 떠 있는 소품(시계·서류 등)을 뺀다 — 서로 겹침
  const toon = seg.toon && punch ? { ...seg.toon, props: (seg.toon.props ?? []).filter((p) => !OVERLAY_PROPS.includes(p.kind)) } : seg.toon;

  // 켄번즈 방향: 테마에 따라 확대/축소/교차 + 장면 내 샷별 크롭 변주
  const v = SHOT_VARIANTS[(seg.shot ?? 0) % SHOT_VARIANTS.length];
  const zoomIn = theme.kenburns === "in" || (theme.kenburns === "mixed" && index % 2 === 0);
  const [s0, s1] = zoomIn ? [v.z0, v.z1] : [v.z1, v.z0];
  let scale = interpolate(frame, [0, slotFrames], [s0, s1], {
    extrapolateRight: "clamp",
  });

  // 반전 3단계 중 '충격': 하드컷 직후 펀치 줌 1.0→1.035→1.02
  if (impact) {
    scale *= interpolate(frame, [0, 4, 12], [1.0, 1.035, 1.02], {
      extrapolateRight: "clamp",
    });
  }

  // 반전 3단계 중 '압축': 반전 직전 0.6초 동안 채도·밝기를 조인다
  const squeeze = preImpact
    ? interpolate(frame, [slotFrames - Math.round(fps * 0.6), slotFrames], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;
  const bgFilter = [
    grade?.bgFilter ?? "",
    squeeze > 0
      ? `saturate(${(1 - 0.35 * squeeze).toFixed(3)}) brightness(${(1 - 0.18 * squeeze).toFixed(3)})`
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  // 장면 내 컷 연결: 앞 컷의 남긴 배경 위로 6f 페이드 인 (장면 경계는 하드컷)
  const viewOpacity = dissolveIn
    ? interpolate(frame, [0, DISSOLVE_FRAMES], [0, 1], { extrapolateRight: "clamp" })
    : 1;

  // 자막 모션 — 반전은 즉시 펀치(축소 팝), 평상시는 2f 지연 + 9f 상승 등장
  const enter = impact
    ? interpolate(frame, [0, 5], [0, 1], {
        extrapolateRight: "clamp",
        easing: easeOutSoft,
      })
    : interpolate(frame, [CAPTION_DELAY, CAPTION_DELAY + CAPTION_IN], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: easeOutSoft,
      });
  const exit = dissolveOut
    ? interpolate(frame, [slotFrames - CAPTION_OUT, slotFrames], [1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;
  // 12/26: 긴 자막은 구절 단위로 끊어 말하는 속도에 맞춰 바꿔 보여 준다(한 번에 2줄 안쪽 — 화면이 더 자주 바뀌고 글자가 덜 빽빽하다)
  const speechFrames = Math.max(1, Math.round(seg.durationInSeconds * fps));
  const chunks = splitCaption(seg.text);
  const chunksEn = seg.textEn ? splitToCount(seg.textEn, chunks.map((c) => c.length)) : undefined;
  const cur = chunkAt(chunks, frame, speechFrames);
  // 조각이 바뀔 때 살짝 튀어나오게(첫 조각은 기존 등장 모션을 그대로 쓴다)
  const pop = cur.index > 0 ? interpolate(cur.since, [0, 5], [0, 1], { extrapolateRight: "clamp", easing: easeOutSoft }) : 1;
  const captionMotion = {
    opacity: enter * exit * (0.35 + 0.65 * pop),
    transform:
      (impact
        ? `scale(${(1.04 - 0.04 * enter).toFixed(4)})`
        : `translateY(${((1 - enter) * 12).toFixed(2)}px) scale(${(0.992 + 0.008 * enter).toFixed(4)})`) +
      ` translateY(${((1 - pop) * 10).toFixed(2)}px)`,
  };

  // 배경 영상(쇼츠 11/26~): 파일 끝을 넘겨 읽지 않게 2프레임 여유를 두고 반복
  const videoFrames = seg.bgVideoSrc ? Math.floor((seg.bgVideoDuration ?? 0) * fps) - 2 : 0;
  const useVideo = !!seg.bgVideoSrc && videoFrames >= fps;
  // 사람이 나올 수 있는 영상은 누구인지 알아볼 수 없게 전체를 강하게 흐리고 어둡게
  const videoFilter = [seg.bgBlur ? "blur(30px) brightness(0.62)" : "brightness(0.9)", bgFilter]
    .filter(Boolean)
    .join(" ");

  return (
    <AbsoluteFill style={{ opacity: viewOpacity }}>
      {/* 배경: 스톡 영상(쇼츠) · 스톡 사진(켄번즈 + 장르 그레이드) · 그라디언트 폴백 */}
      {toon ? (
        <ToonScene spec={toon} sceneOffset={0} sceneFrames={slotFrames} />
      ) : useVideo ? (
        <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#000" }}>
          <Sequence from={-(sceneOffset % videoFrames)} layout="none">
            <Loop durationInFrames={videoFrames} layout="none">
              <OffthreadVideo
                src={staticFile(seg.bgVideoSrc!)}
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  // 흐린 영상은 가장자리가 비치지 않게 더 키운다. 영상은 스스로 움직이므로 켄번즈는 약하게
                  transform: `scale(${(seg.bgBlur ? 1.18 : 1.02) * (impact ? scale / s0 : 1)})`,
                  filter: videoFilter,
                }}
              />
            </Loop>
          </Sequence>
        </AbsoluteFill>
      ) : seg.bgSrc && seg.bgReal && !seg.bgReal.tall ? (
        // 실제 자료 사진(12/1~): 잘라서 채우지 않는다 — 흐린 같은 사진을 바탕에 깔고,
        // 워터마크 아래·자막 위 구역에 사진 전체를 액자처럼 보여 준다(기록 사진은 가로형·저해상도가 많다).
        <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#000" }}>
          <Img
            src={staticFile(seg.bgSrc)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: "scale(1.25)",
              filter: `blur(26px) brightness(0.82) saturate(0.95) ${bgFilter}`,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 266,
              left: 26,
              right: 26,
              height: 528,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Img
              src={staticFile(seg.bgSrc)}
              style={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
                border: "4px solid rgba(255,255,255,0.92)",
                boxShadow: "0 18px 60px rgba(0,0,0,0.75)",
                // 액자 사진은 아주 천천히만 움직인다(컷마다 방향 교차)
                transform: `scale(${(1 + 0.03 * (zoomIn ? frame / slotFrames : 1 - frame / slotFrames)).toFixed(4)}) rotate(${(seg.shot ?? 0) % 2 === 0 ? -0.6 : 0.6}deg)`,
              }}
            />
          </div>
        </AbsoluteFill>
      ) : seg.bgSrc ? (
        <AbsoluteFill>
          <Img
            src={staticFile(seg.bgSrc)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: v.pos,
              transform: `scale(${scale})`,
              filter: bgFilter || undefined,
            }}
          />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(circle at 50% 40%, #1a1030 0%, #0a0a12 60%, #000 100%)",
            filter: bgFilter || undefined,
          }}
        />
      )}

      {/* 장르 틴트 — 사진이 제각각이어도 한 벌의 색으로 묶는다 (실제 자료 사진은 원래 색 그대로) */}
      {grade && !(seg.bgReal && !useVideo) ? <AbsoluteFill style={{ background: grade.tintCss }} /> : null}

      {/* 가독성 오버레이 — 전체는 옅게(사진 살림), 하단만 릴스 UI 대비로 진하게 */}
      <AbsoluteFill
        style={{
          // 만화 장면은 색이 탁해지지 않게 아래쪽만 살짝 어둡힌다
          background: toon
            ? "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0) 22%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.55) 100%)"
            : "linear-gradient(180deg, rgba(0,0,0,0.38) 0%, rgba(0,0,0,0.10) 30%, rgba(0,0,0,0.16) 55%, rgba(0,0,0,0.82) 100%)",
        }}
      />
      {/* 실제 자료 표시 + 출처(CC BY 저작자 표시) — 액자 바로 아래 */}
      {seg.bgReal ? (
        <div
          style={{
            position: "absolute",
            top: useVideo || seg.bgReal.tall ? 290 : 754,
            left: 48,
            right: 48,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              maxWidth: "100%",
              padding: "7px 18px",
              borderRadius: 6,
              background: "rgba(0,0,0,0.78)",
              color: "rgba(255,255,255,0.92)",
              fontFamily: FONT_FAMILY,
              fontSize: 25,
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            <span style={{ color: grade?.accent ?? "#ffd76b", fontWeight: 800 }}>
              {seg.bgReal.origin === "owner" ? "실제 자료" : "관련 기록 사진"}
            </span>
            {seg.bgReal.credit ? ` · ${seg.bgReal.credit}` : ""}
          </div>
        </div>
      ) : null}
      {/* 자막 중심 로컬 스크림 — 화면 전체 대신 자막 뒤만 정밀하게 어둡힌다 */}
      <AbsoluteFill
        style={{
          background:
            toon ? "none" : "radial-gradient(ellipse 62% 30% at 50% 58%, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 72%)",
        }}
      />

      {/* 정적 필름 그레인 (soft-light) — 스톡 사진의 '깨끗한 광고 느낌'을 눌러준다 */}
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

      {punch ? <PunchSlam punch={punch} speechFrames={speechFrames} accent={grade?.accent ?? "#ffd400"} high={!!toon} /> : null}

      <Caption
        text={chunks[cur.index]}
        textEn={chunksEn?.[cur.index]}
        color={theme.colors[seg.emphasis]}
        boxStyle={theme.boxStyle}
        accent={grade?.accent ?? theme.colors.tension}
        label={PANEL_LABELS[seg.emphasis]}
        motion={captionMotion}
        low={!!toon}
      />
    </AbsoluteFill>
  );
};

/**
 * 자막 — 화면 중앙 안전 밴드에 배치. 한글(위) + 영어 번역(아래) 이중 자막.
 * 기본(box)은 방송 다큐형 매트 패널: 낮은 radius, 좌측 강조바, 소형 분류 라벨.
 * 인스타 릴스 UI(하단 캡션/오디오/진행바, 우측 액션 버튼)를 피하려고
 * 하단이 아니라 세로 중앙(약간 아래)로 올리고, 폭을 좁혀 우측 버튼 열도 비운다.
 */
const Caption: React.FC<{
  text: string;
  textEn?: string;
  color: string;
  boxStyle: ReelTheme["boxStyle"];
  /** 장르 강조색 — 매트 패널 좌측 바·라벨 */
  accent: string;
  /** 패널 소형 라벨 (매트 패널에서만 표시) */
  label: string;
  /** 등장/퇴장 모션 (상위에서 프레임 계산 완료) */
  motion: { opacity: number; transform: string };
  /** 만화 장면에서는 인물을 가리지 않게 자막을 아래로 내린다 */
  low?: boolean;
}> = ({ text, textEn, color, boxStyle, accent, label, motion, low }) => {
  const isPanel = boxStyle === "box";
  // 자막 배경 스타일 3종 (버라이어티 팩이 영상마다 선택 — 매트 패널이 기본 룩)
  const boxCss: React.CSSProperties =
    boxStyle === "minimal"
      ? {
          // 배경 없음 — 그림자만으로는 밝은 사진 위에서 대비가 무너진다(실측: 흰
          // 배경 사진에서 흰 글자 대비 1.0~1.45:1, WCAG AA 4.5:1 기준 크게 미달).
          // 텍스트 자체에 검은 외곽선을 둘러 배경 밝기와 무관하게 대비를 보장한다
          // (연구 기준 아웃라인 처리 ~12:1 — 그림자 단독보다 훨씬 안전).
          // 폭을 우측 릴스 버튼 열(하트/댓글) 앞에서 끊는다 — 길면 균형 2줄로 줄바꿈
          maxWidth: "82%",
          padding: "10px 8px",
          filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.95))",
          WebkitTextStroke: "3px rgba(0,0,0,0.9)",
          paintOrder: "stroke fill",
        }
      : boxStyle === "bar"
        ? {
            // 화면 가로를 꽉 채우는 띠 (글자는 우측 버튼 열을 피해 안쪽에만)
            width: "100%",
            padding: "26px 130px",
            borderRadius: 0,
            background:
              "linear-gradient(90deg, rgba(8,8,12,0) 0%, rgba(8,8,12,0.72) 12%, rgba(8,8,12,0.72) 88%, rgba(8,8,12,0) 100%)",
          }
        : {
            // 기본: 방송형 매트 패널 — 각진 radius + 좌측 강조바 + 옅은 테두리
            maxWidth: "84%",
            padding: "22px 42px 26px 46px",
            borderRadius: 10,
            // 0.68→0.85: 밝은 사진 위에서 reveal 강조색(#e85454 등 채도 높은
            // 빨강 계열)이 WCAG AA(4.5:1) 에 못 미쳤다(실측: 흰 배경 사진에서
            // 2.9:1). 흰 글자는 이미 충분했지만 강조색은 루미넌스가 낮아 더
            // 어두운 패널이 필요하다 — 롱폼 카드 패널도 같은 이유로 0.80→0.86
            // 올린 전례가 있다(LongformDoc.tsx). 실측 재렌더로 4.5:1 이상 확인.
            background: "rgba(10,11,15,0.90)",
            border: "1px solid rgba(255,255,255,0.12)",
            borderLeft: `4px solid ${accent}`,
            boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
          };

  return (
    <AbsoluteFill
      style={{
        // 세로 중앙(약간 아래로 바이어스)에 배치 → 릴스 상/하단 UI 모두 회피
        justifyContent: "center",
        alignItems: "center",
        padding: boxStyle === "bar" ? 0 : "0 70px",
        transform: `translateY(${low ? 420 : 70}px)`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: isPanel ? "flex-start" : "center",
          gap: 14,
          opacity: motion.opacity,
          transform: motion.transform,
          ...boxCss,
        }}
      >
        {/* 소형 분류 라벨 — 매트 패널에서만 (방송 다큐의 자료 화면 표기 느낌) */}
        {isPanel && SHOW_PANEL_LABEL ? (
          <div
            style={{
              color: accent,
              fontFamily: FONT_FAMILY,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: "4px",
              lineHeight: 1,
            }}
          >
            {label}
          </div>
        ) : null}

        {/* 한글 자막 (강조색, ExtraBold)
            — 시청자 87%가 45세 이상(스튜디오 실측)이라 크게. 실제 대본 최장
            문장(43자)이 4줄로 박스 안에 안전하게 들어가는 것을 렌더로 확인함 */}
        <div
          style={{
            color,
            fontFamily: FONT_FAMILY,
            // 영어 자막이 없으면(12/3 시험: 시청자 97%가 45세 이상) 그 자리만큼 한글을 더 키운다
            fontSize: textEn ? 64 : 80,
            fontWeight: 800,
            lineHeight: 1.3,
            letterSpacing: "0px",
            textAlign: isPanel ? "left" : "center",
            textWrap: "balance", // 여러 줄일 때 줄 길이를 고르게(디자인 균형)
            wordBreak: "keep-all", // 한국어를 구절 단위로 줄바꿈
            // 패널이 대비를 만들어 주므로 그림자는 옅게 (패널 밖 스타일은 강하게)
            textShadow: isPanel ? "0 2px 8px rgba(0,0,0,0.6)" : "0 3px 14px rgba(0,0,0,0.92)",
          }}
        >
          {text}
        </div>

        {/* 영어 번역 자막 (아래, 한글보다 작게 — 시청자 65%가 한국인이라
            영어는 보조 정보지만 고연령 해외 시청자를 위해 40px 유지) */}
        {textEn ? (
          <div
            style={{
              width: "100%",
              paddingTop: 14,
              borderTop: "1px solid rgba(255,255,255,0.16)",
              color: "rgba(255,255,255,0.92)",
              fontFamily: FONT_FAMILY,
              fontSize: 40,
              fontWeight: 500,
              lineHeight: 1.32,
              letterSpacing: "0px",
              textAlign: isPanel ? "left" : "center",
              textWrap: "balance",
              textShadow: isPanel ? "0 2px 8px rgba(0,0,0,0.6)" : "0 3px 14px rgba(0,0,0,0.92)",
            }}
          >
            {textEn}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

/**
 * 썸네일(커버) 카드 — 영상 맨 앞 1프레임.
 * 인스타 커버·유튜브 썸네일이 첫 프레임을 쓰므로 피드에서 이 카드가 보인다.
 * '사건 파일 포스터' 방향: 글로우 언더라인 대신 코너 브래킷/세로바 마커.
 * 데드존 회피: 텍스트를 세로 중앙 밴드(상단 UI·하단 캡션바 사이)에, 좌우 90px 안쪽.
 * 인스타 그리드는 커버를 3:4 중앙 크롭하므로 중앙 배치가 그리드에서도 안전.
 */
const ThumbnailCard: React.FC<{
  title: string;
  badge?: string;
  bgSrc?: string;
  theme: ReelTheme;
}> = ({ title, badge, bgSrc, theme }) => {
  // LLM 이 줄바꿈을 실제 개행 대신 '\n' 두 글자(백슬래시+n)로 출력하는 경우가 있어
  // 정규화 후 분리. 빈 줄/양끝 공백도 정리.
  const given = title
    .replace(/\\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  // 11/30 주간 점검: 문구 칸 폭(약 770px)에 비해 글자가 커서 한 줄이 브라우저 임의로 다시 꺾였다
  // ('두개골' 한 낱말만 다음 줄, 조사 단위 개행 — 4주 연속 지적). 7자 넘는 줄은 가운데에 가장 가까운
  // 띄어쓰기에서 우리가 직접 나누고, 가장 긴 줄이 한 줄에 들어가는 크기로 맞춘다.
  const splitMid = (l: string): string[] => {
    if (l.length <= 7 || !l.includes(" ")) return [l];
    const mid = l.length / 2;
    let at = -1;
    for (let i = 0; i < l.length; i++) if (l[i] === " " && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i;
    return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
  };
  // 12/7 주간 점검: 줄마다 따로 나누다 보니 '도서관 / 한복판에서 / 사라진 목소리',
  // '영하의 / 알래스카 / 84일의 생존'처럼 한 낱말만 외톨이로 남는 3줄이 반복됐다.
  // 제목 전체를 두 줄로 고르게 나눠 긴 줄이 9자 이하면 그 두 줄을 쓰고, 아니면 기존 방식.
  const balanced2 = (t: string): string[] | null => {
    const words = t.split(/\s+/).filter(Boolean);
    if (words.length < 2) return null;
    let best: string[] | null = null;
    for (let k = 1; k < words.length; k++) {
      const pair = [words.slice(0, k).join(" "), words.slice(k).join(" ")];
      if (!best || Math.max(...pair.map((p) => p.length)) < Math.max(...best.map((p) => p.length))) best = pair;
    }
    return best && Math.max(...best.map((p) => p.length)) <= 9 ? best : null;
  };
  const whole = given.join(" ");
  const expanded = given.flatMap(splitMid);
  // 12/28 주간 점검: 두 줄에 안 들어가는 긴 제목은 줄마다 따로 나누다 '총을 들지 / 않고 / 75명을 /
  // 구한 병사'(4줄), '돌아오지 않는 / 주인을 / 10년 동안'처럼 외톨이 낱말이 생겼다(2주 연속).
  // 제목 전체를 세 줄로 고르게(가장 긴 줄이 가장 짧게) 나눈다.
  const balanced3 = (t: string): string[] | null => {
    const words = t.split(/\s+/).filter(Boolean);
    if (words.length < 3) return null;
    let best: string[] | null = null;
    const worst = (ls: string[]) => Math.max(...ls.map((p) => p.length));
    for (let a = 1; a < words.length - 1; a++)
      for (let b = a + 1; b < words.length; b++) {
        const tri = [words.slice(0, a).join(" "), words.slice(a, b).join(" "), words.slice(b).join(" ")];
        if (!best || worst(tri) < worst(best)) best = tri;
      }
    return best;
  };
  const two = expanded.length > 2 ? balanced2(whole) : null;
  const three = !two && expanded.length > 2 ? balanced3(whole) : null;
  const lines = two ?? three ?? (expanded.length <= 4 ? expanded : given);
  const longest = Math.max(...lines.map((l) => l.length), 1);
  // 가장 긴 줄이 한 줄에 들어가는 크기(글자당 약 1em, 칸 폭 760px 기준), 84~160px
  const fontSize = Math.max(84, Math.min(160, Math.floor(760 / longest)));

  const accent = theme.grade?.accent ?? theme.colors.reveal;
  const marker = theme.grade?.thumbMarker ?? "brackets";
  // 코너 브래킷 4개 — 사건 파일 포스터의 '프레임' 마커
  const bracket = (side: React.CSSProperties): React.CSSProperties => ({
    position: "absolute",
    width: 58,
    height: 58,
    ...side,
  });
  const bw = `6px solid ${accent}`;

  return (
    <AbsoluteFill>
      {/* 배경: 첫 장면 자료화면(어둡게 + 장르 그레이드) 또는 그라디언트 */}
      {bgSrc ? (
        <Img
          src={staticFile(bgSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: "scale(1.08)",
            filter: `${theme.grade?.bgFilter ?? ""} brightness(0.55) saturate(0.9)`.trim(),
          }}
        />
      ) : (
        <AbsoluteFill
          style={{
            background: "radial-gradient(circle at 50% 40%, #1a1030 0%, #0a0a12 60%, #000 100%)",
          }}
        />
      )}
      {/* 어두운 비네트 + 핏빛 기운 */}
      <AbsoluteFill
        style={{
          background:
            // 맨 앞 층: 문구가 놓이는 가운데 띠만 살짝 눌러 복잡한 배경(철골·건물)과 글자가 겹쳐 보이지 않게(11/2 아트디렉터 점검 —
            // 10/29·11/1 '배경과 글자 겹침·대비' 지적 반복)
            "radial-gradient(ellipse 75% 20% at 50% 50%, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0) 100%), radial-gradient(ellipse at 50% 52%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.72) 100%), linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.12) 35%, rgba(80,0,10,0.28) 100%)",
        }}
      />

      {/* 텍스트 블록 — 세로 중앙 밴드(데드존·그리드 크롭 모두 안전) */}
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
          padding: "0 90px",
          transform: "translateY(-20px)",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: marker === "brackets" ? "54px 64px" : "42px 56px 42px 72px",
          }}
        >
          {marker === "brackets" ? (
            <>
              <div style={bracket({ top: 0, left: 0, borderTop: bw, borderLeft: bw })} />
              <div style={bracket({ top: 0, right: 0, borderTop: bw, borderRight: bw })} />
              <div style={bracket({ bottom: 0, left: 0, borderBottom: bw, borderLeft: bw })} />
              <div style={bracket({ bottom: 0, right: 0, borderBottom: bw, borderRight: bw })} />
            </>
          ) : (
            // 좌측 세로바 — 보도 자료 표지의 인덱스 바
            <div
              style={{
                position: "absolute",
                left: 0,
                top: "10%",
                bottom: "10%",
                width: 10,
                borderRadius: 5,
                background: accent,
              }}
            />
          )}

          {/* 실화 배지 — 소재 종류에 맞춰 LLM 이 정한다(미제사건/법정사건/괴담 등).
              그리드 축소판에서도 읽히도록 60px 이상 유지(고연령 시청자·3열 그리드) */}
          <div
            style={{
              background: "#c1121f",
              color: "#ffffff",
              fontFamily: FONT_FAMILY,
              fontSize: 64,
              fontWeight: 800,
              letterSpacing: "2px",
              padding: "14px 40px",
              borderRadius: 10,
              marginBottom: 38,
              boxShadow: "0 6px 24px rgba(0,0,0,0.55)",
            }}
          >
            {badge?.trim() || "실화 미스터리"}
          </div>

          {/* 초대형 타이틀 */}
          <div
            style={{
              color: "#ffffff",
              fontFamily: FONT_FAMILY,
              fontSize,
              fontWeight: 800,
              lineHeight: 1.16,
              letterSpacing: "-1px",
              textAlign: "center",
              wordBreak: "keep-all",
              textWrap: "balance",
              textShadow: "0 6px 30px rgba(0,0,0,0.95), 0 2px 8px rgba(0,0,0,0.9)",
            }}
          >
            {lines.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** 워터마크 — 좌측 상단 안쪽(인스타 상단 계정바/우상단 아이콘과 겹치지 않게) */
const Watermark: React.FC = () => (
  <AbsoluteFill
    style={{ justifyContent: "flex-start", alignItems: "flex-start", padding: "230px 0 0 52px" }}
  >
    <div
      style={{
        color: "rgba(255,255,255,0.5)",
        // fontFamily 가 빠져 있어 워터마크만 명조(세리프) 기본체로 찍혔다(10/27 아트디렉터 점검)
        fontFamily: FONT_FAMILY,
        fontSize: 30,
        fontWeight: 700,
        letterSpacing: "1px",
        textShadow: "0 2px 10px rgba(0,0,0,0.85)",
      }}
    >
      @mystery.cut
    </div>
  </AbsoluteFill>
);

/**
 * 롱폼 교차유도 배지 — 워터마크 바로 아래, 같은 안전지대(좌측 상단 안쪽)에 얹는다.
 * 결말이 밝혀진 마무리 구간에만 뜨고(호출부에서 Sequence 로 구간 제한), 페이드인으로
 * 조용히 등장해 본문 몰입을 방해하지 않는다. 특정 영상·재생목록을 가리키지 않는
 * 고정 문구라 렌더 파이프라인에 새 데이터를 끌어올 필요가 없다 — 실제 링크는 이미
 * 설명란·댓글·재생목록이 담당하고, 이 배지는 그쪽으로 눈을 돌리게 하는 역할만 한다.
 */
const LongformCTA: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill
      style={{ justifyContent: "flex-start", alignItems: "flex-start", padding: "280px 0 0 52px" }}
    >
      <div
        style={{
          opacity,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 14px",
          borderRadius: 999,
          backgroundColor: "rgba(0,0,0,0.45)",
          color: "rgba(255,255,255,0.92)",
          fontFamily: FONT_FAMILY, // 워터마크와 같은 누락 — 기본체로 찍히지 않게
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: "-0.2px",
          textShadow: "0 2px 10px rgba(0,0,0,0.85)",
        }}
      >
        🎬 더 깊은 사건 다큐는 프로필에서
      </div>
    </AbsoluteFill>
  );
};

/** 번호 투표 카드 — 자막(화면 중앙 아래)과 겹치지 않게 위쪽, 우측 버튼 열을 비운 폭 */
const VoteCard: React.FC<{ options: string[]; accent: string; high?: boolean }> = ({ options, accent, high }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const lift = interpolate(frame, [0, 12], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: high ? 330 : 362 }}>
      <div
        style={{
          opacity,
          transform: `translateY(${lift}px)`,
          width: "78%",
          padding: "30px 40px 34px",
          borderRadius: 18,
          backgroundColor: "rgba(10,10,14,0.86)",
          border: `3px solid ${accent}`,
          boxShadow: "0 10px 40px rgba(0,0,0,0.6)",
          fontFamily: FONT_FAMILY,
          color: "#fff",
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 800, color: accent, marginBottom: 18, textAlign: "center" }}>
          여러분의 생각은?
        </div>
        {options.map((o, k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 22, margin: "12px 0" }}>
            <div
              style={{
                flex: "0 0 auto",
                width: 70,
                height: 70,
                borderRadius: 999,
                backgroundColor: accent,
                color: "#000",
                fontSize: 44,
                fontWeight: 900,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {k + 1}
            </div>
            <div style={{ fontSize: o.length > 13 ? 42 : 50, fontWeight: 800, lineHeight: 1.2, wordBreak: "keep-all" }}>{o}</div>
          </div>
        ))}
        <div style={{ fontSize: 36, fontWeight: 600, marginTop: 20, textAlign: "center", color: "rgba(255,255,255,0.9)" }}>
          댓글에 숫자만 남겨 주세요
        </div>
      </div>
    </AbsoluteFill>
  );
};

/**
 * 숫자 강조 — 말하는 순간에 굵은 숫자가 쾅 박힌다(크게 들어와 제자리로 줄어듦, 살짝 기울임).
 * 사진 액자 아래쪽·자막 패널 위쪽 사이에 걸쳐 놓아 둘 다 가리지 않는다.
 */
const PunchSlam: React.FC<{ punch: Punch; speechFrames: number; accent: string; high?: boolean }> = ({ punch, speechFrames, high }) => {
  const frame = useCurrentFrame();
  const start = Math.round(punch.at * speechFrames * 0.9);
  const t = frame - start;
  if (t < 0) return null;
  const scale = interpolate(t, [0, 4, 9], [2.2, 0.94, 1], { extrapolateRight: "clamp" });
  const opacity = interpolate(t, [0, 3], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "flex-end", padding: high ? "330px 110px 0 0" : "560px 150px 0 0" }}>
      <div
        style={{
          opacity,
          transform: `scale(${scale.toFixed(4)}) rotate(-5deg)`,
          transformOrigin: "70% 50%",
          fontFamily: FONT_FAMILY,
          fontSize: punch.label.length > 5 ? 150 : 190,
          fontWeight: 900,
          lineHeight: 1,
          letterSpacing: "-4px",
          color: "#ffd400",
          WebkitTextStroke: "14px #0a0a0e",
          paintOrder: "stroke fill",
          filter: "drop-shadow(0 12px 0 rgba(0,0,0,0.55)) drop-shadow(0 0 40px rgba(0,0,0,0.6))",
          whiteSpace: "nowrap",
        }}
      >
        {punch.label}
      </div>
    </AbsoluteFill>
  );
};
