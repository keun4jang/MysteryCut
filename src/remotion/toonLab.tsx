/** 만화 장소·동작을 한 컷씩 확인하는 시험용 화면(게시에는 안 쓰임) — scripts/toonLab.mts */
import React from "react";
import { Composition, registerRoot } from "remotion";
import { ToonScene, type ToonSpec } from "./Toon.js";

const Lab: React.FC<{ spec: ToonSpec; frames: number }> = ({ spec, frames }) => <ToonScene spec={spec} sceneOffset={0} sceneFrames={frames} />;
registerRoot(() => <Composition id="Lab" component={Lab} width={1080} height={1920} fps={30} durationInFrames={120} defaultProps={{ spec: { place: "room", actors: [] } as ToonSpec, frames: 120 }} />);
