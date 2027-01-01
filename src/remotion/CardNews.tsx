/** 유튜브 게시물용 카드뉴스 한 장(1080×1080). 그림은 쇼츠와 같은 만화 엔진을 쓴다 — scripts/cardNews.mts */
import React from "react";
import { AbsoluteFill, Composition, registerRoot } from "remotion";
import { ToonScene, type ToonSpec } from "./Toon.js";
import { ensureFonts, FONT_FAMILY } from "./fonts.js";

export type CardProps = {
  kind: "cover" | "story" | "vote";
  /** 줄바꿈은 \n, 강조할 말은 {중괄호} */
  text: string;
  label?: string;
  options?: [string, string];
  page: number;
  total: number;
  spec: ToonSpec | null;
};
const INK = "#15161c", PAPER = "#fff8e7", MARK = "#ffd94a";
/** 세로 1920 그림에서 카드에 보일 부분의 위쪽 위치 — 화면 크기마다 인물 높이가 다르다 */
const TOP: Record<string, number> = { close: 300, medium: 250, wide: 520, epic: 470 };

const Marked: React.FC<{ text: string; dark?: boolean }> = ({ text, dark }) => (
  <>
    {text.split(/(\{[^}]+\})/).map((p, i) =>
      p.startsWith("{") ? (
        <span key={i} style={dark ? { color: MARK } : { background: `linear-gradient(transparent 52%, ${MARK} 52%, ${MARK} 94%, transparent 94%)` }}>{p.slice(1, -1)}</span>
      ) : (
        <React.Fragment key={i}>{p}</React.Fragment>
      ),
    )}
  </>
);

const Card: React.FC<CardProps> = ({ kind, text, label, options, page, total, spec }) => {
  ensureFonts();
  const picH = kind === "cover" ? 1080 : kind === "vote" ? 470 : 690;
  const top = (TOP[spec?.shot ?? "medium"] ?? 300) - (kind === "cover" ? 90 : 0) + (kind === "vote" ? 40 : 0);
  const size = kind === "cover" ? 104 : kind === "vote" ? 60 : text.replace(/[{}]/g, "").length > 50 ? 60 : 68;
  const base: React.CSSProperties = { fontFamily: FONT_FAMILY, fontWeight: 800, wordBreak: "keep-all", whiteSpace: "pre-line", letterSpacing: "-0.03em", textWrap: "balance" };
  return (
    <AbsoluteFill style={{ background: PAPER }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: picH, overflow: "hidden", background: INK }}>
        <div style={{ position: "absolute", left: 0, top: -top, width: 1080, height: 1920 }}>{spec ? <ToonScene spec={spec} sceneOffset={0} sceneFrames={120} /> : null}</div>
      </div>
      {kind === "cover" ? (
        <>
          <AbsoluteFill style={{ background: "linear-gradient(transparent 30%, rgba(10,11,18,.72) 58%, rgba(10,11,18,.96) 100%)" }} />
          <div style={{ ...base, position: "absolute", left: 64, right: 64, bottom: 150, color: "#fff", fontSize: size, lineHeight: 1.16 }}>
            {label ? <div style={{ display: "inline-block", fontSize: 40, letterSpacing: 0, background: MARK, color: INK, padding: "8px 22px", borderRadius: 10, marginBottom: 26 }}>{label}</div> : null}
            <div><Marked text={text} dark /></div>
          </div>
          <div style={{ ...base, position: "absolute", left: 64, right: 64, bottom: 62, color: "#fff", fontSize: 40, fontWeight: 700, letterSpacing: 0, display: "flex", justifyContent: "space-between" }}>
            <span>미스터리 컷</span><span>옆으로 넘겨 보세요 →</span>
          </div>
        </>
      ) : (
        <div style={{ position: "absolute", left: 0, right: 0, top: picH, bottom: 0, borderTop: `10px solid ${INK}`, padding: "0 60px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ ...base, color: INK, fontSize: size, lineHeight: 1.36 }}><Marked text={text} /></div>
          {options ? (
            <div style={{ marginTop: 34, display: "grid", gap: 20 }}>
              {options.map((o, i) => (
                <div key={i} style={{ ...base, display: "flex", alignItems: "center", gap: 26, fontSize: 52, color: INK, background: "#fff", border: `6px solid ${INK}`, borderRadius: 22, padding: "16px 28px" }}>
                  <span style={{ background: MARK, borderRadius: 14, width: 76, height: 76, flex: "none", display: "grid", placeItems: "center" }}>{i + 1}</span>{o}
                </div>
              ))}
              <div style={{ ...base, fontSize: 42, fontWeight: 700, color: INK, marginTop: 6 }}>번호를 댓글로 남겨 주세요</div>
            </div>
          ) : null}
        </div>
      )}
      {kind === "cover" ? null : (
        <div style={{ ...base, position: "absolute", right: 28, top: 28, fontSize: 36, fontWeight: 700, letterSpacing: 0, color: "#fff", background: "rgba(10,11,18,.78)", borderRadius: 999, padding: "8px 24px" }}>{page} / {total}</div>
      )}
    </AbsoluteFill>
  );
};
registerRoot(() => <Composition id="Card" component={Card} width={1080} height={1080} fps={30} durationInFrames={120} defaultProps={{ kind: "story", text: "", page: 1, total: 1, spec: null } as CardProps} />);
