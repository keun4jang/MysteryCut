import path from "node:path";
import fs from "node:fs/promises";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { config } from "./config.js";
import type { ReelInputProps, LongformInputProps } from "./types.js";

let cachedServeUrl: string | null = null;

/** Remotion 프로젝트를 번들링 (최초 1회 캐시) */
async function getServeUrl(): Promise<string> {
  if (cachedServeUrl) return cachedServeUrl;
  cachedServeUrl = await bundle({
    entryPoint: config.paths.remotionEntry,
    // public/ 의 오디오 등 static 파일을 함께 serve
    publicDir: config.paths.public,
    // ESM `.js` 임포트를 실제 `.ts/.tsx` 로 해석하도록
    webpackOverride: (c) => ({
      ...c,
      resolve: {
        ...c.resolve,
        extensionAlias: {
          ".js": [".ts", ".tsx", ".js"],
          ".jsx": [".tsx", ".jsx"],
          ...(c.resolve?.extensionAlias ?? {}),
        },
      },
    }),
  });
  return cachedServeUrl;
}

/** 입력 props 로 릴스 mp4 를 렌더하고 파일 경로를 반환 */
export async function renderReel(
  inputProps: ReelInputProps,
  outFile = "reel.mp4",
): Promise<string> {
  await fs.mkdir(config.paths.out, { recursive: true });
  const serveUrl = await getServeUrl();

  const composition = await selectComposition({
    serveUrl,
    id: "MysteryReel",
    inputProps,
  });

  const outputLocation = path.join(config.paths.out, outFile);
  // 만화 장면은 흐림 효과가 많아 창 하나가 무겁다. 코어 수만큼 띄우면 크롬이 죽는다(1/1 시험 'Page crashed!').
  // 만화는 2개로 시작하고, 그래도 죽으면 하나로 다시 뽑는다 — 렌더 한 번 실패로 그날 게시를 잃지 않게.
  const toon = inputProps.segments.some((s) => s.toon);
  const attempts: Array<number | null> = toon ? [2, 1] : [null, 2];
  for (let i = 0; i < attempts.length; i++) {
    try {
      await renderMedia({
        composition,
        serveUrl,
        codec: "h264",
        outputLocation,
        inputProps,
        // 용량↓·속도↑ (인스타 업로드용으로 적당한 화질)
        crf: 24,
        x264Preset: "veryfast",
        jpegQuality: 80,
        concurrency: attempts[i], // null = 사용 가능한 코어 자동 활용
      });
      break;
    } catch (e) {
      if (i === attempts.length - 1) throw e;
      console.warn(`   ⚠️ 렌더 실패(동시 ${attempts[i] ?? "자동"}) — 동시 ${attempts[i + 1]}개로 다시: ${e instanceof Error ? e.message : e}`);
    }
  }

  return outputLocation;
}

/** 롱폼(가로 1920x1080) 렌더 */
export async function renderLongform(
  inputProps: LongformInputProps,
  outFile = "longform.mp4",
): Promise<string> {
  await fs.mkdir(config.paths.out, { recursive: true });
  const serveUrl = await getServeUrl();
  const composition = await selectComposition({ serveUrl, id: "LongformDoc", inputProps });
  const outputLocation = path.join(config.paths.out, outFile);
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation,
    inputProps,
    crf: 23,
    x264Preset: "veryfast",
    jpegQuality: 80,
    concurrency: null,
  });
  return outputLocation;
}

/** 롱폼 유튜브 커스텀 썸네일(1280x720) — 첫 프레임 추출이 아니라 전용 컴포지션 */
export async function renderLongformThumb(
  inputProps: LongformInputProps,
  outFile = "longform-thumb.jpg",
): Promise<string> {
  await fs.mkdir(config.paths.out, { recursive: true });
  const serveUrl = await getServeUrl();
  const composition = await selectComposition({ serveUrl, id: "LongformThumb", inputProps });
  const output = path.join(config.paths.out, outFile);
  // imageFormat 을 명시해야 jpegQuality 를 넘길 수 있다(안 주면 png 기본값이라 에러).
  await renderStill({
    composition,
    serveUrl,
    output,
    inputProps,
    frame: 0,
    imageFormat: "jpeg",
    jpegQuality: 90,
  });
  return output;
}
