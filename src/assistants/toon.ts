import { generateStructured } from "../lib/llm.js";
import { ToonLlmSchema, sanitizeToon, hasSnow, directShots, OVERLAY_PROPS, TOON_CROWDS, TOON_FX, TOON_OBJECTS, TOON_OUTDOOR, TOON_INDOOR, TOON_ROLES, TOON_POSES, TOON_FACES, TOON_PROPS, type ToonSpec } from "../lib/toonSpec.js";
import { findVote } from "../lib/vote.js";
import type { NarratedSegment, StoryIdea } from "../types.js";

/**
 * 움직이는 만화 장면(12/27 사장님 지시: 사진 자료화면 대신 '3D 느낌의 2D 만화').
 * 무료 Gemini 가 문장마다 "어디서·누가·무엇을 하는지"를 정해진 목록에서 고르고(ToonSpec),
 * 렌더는 그 설계도를 코드로 그린다(src/remotion/Toon.tsx) — 그림 AI·그림 파일·Claude 를 쓰지 않는다.
 *
 * 실제 자료(bgReal)는 최대 2컷만 남긴다(기록 사진이 신뢰를 주지만, 많으면 만화가 아니게 된다).
 * 사진이 어느 문장에 붙는지는 앞 단계(realMedia.placeRealMedia)가 내용에 맞춰 이미 정했다.
 * 실패하면 예외를 던진다 — 부르는 쪽이 잡아서 사진 방식으로 계속 간다.
 */
const SYSTEM = [
  "You are the storyboard artist for a Korean true-story short video. For EVERY narration line you choose a simple cartoon shot from fixed lists. The renderer draws it with code, so you may only use the listed values.",
  "",
  `place — outdoor: ${TOON_OUTDOOR.join(", ")} / indoor: ${TOON_INDOOR.join(", ")}`,
  "  rail-night: railway at night. street-night / city-day: city street with buildings. farm-dusk: countryside at sunset. field-day: open grass field by day.",
  "  forest-night: dark woods. snow-mountain: snow-covered mountains, ONLY when the story itself is about snow, ice or winter. sea-day / sea-night: shore with the sea behind. desert-day: sand dunes.",
  "  mountain-day: rocky mountains without snow. cliff-day: foot of a tall steep rock cliff. battlefield: war front with smoke, sandbags and bare trees — use it for war and combat lines.",
  "  Match climate and region: a tropical island, summer or desert story never has snow.",
  "  plaza-day / plaza-night: old European city square with a cathedral (use for any old city or town in Europe or the Americas before 1960). aerial-day / aerial-night: a whole city seen from the sky, no people — for a line about the time, the city, the country, war in the air, or news spreading. camp-night: prison camp with fences and watchtowers. border-night: mountain border with a gate and fence. ruins-day: ancient temple columns and a pyramid. airfield-day / airfield-night: runway with a parked aircraft and a control tower.",
  "  room: small home interior at night. court: grand courtroom. office: office, police station, newsroom, laboratory. hospital: long hospital ward. prison: huge cell block. hall: giant beer hall, assembly hall or theatre with lights on. hall-night: the same hall empty and dark at night. palace: royal or government marble hall. archive: towering library or records room. factory: machines and furnaces. cave: cave, tunnel, tomb or mine. station: airport terminal or train station building. Never use hall for an airport or a station.",
  `role: ${TOON_ROLES.join(", ")}`,
  "  shadow = a dark faceless silhouette. Use shadow for any unknown person, any suspect, anyone not proven guilty by a court, and any person whose identity is the mystery.",
  "  thief = masked burglar; ONLY for robbers/thieves the narration itself states as the established perpetrators of a theft or robbery.",
  "  man / woman / elder / child / farmer / worker / sailor / pilot / soldier / doctor (also scientist) / police / detective (also investigator, reporter, researcher) / judge.",
  `pose: ${TOON_POSES.join(", ")}  (walk, run, sneak need toX different from x; carry = carrying a sack; read = holding a paper; talk = explaining with a hand; think = hand on chin; rescue = carrying another person on the back to safety, use it for saving, carrying or evacuating people; work = kneeling and working with hammer and chisel: building, digging, repairing, secretly making something; sit = on a chair, for prisoners, questioning or waiting; crouch = hiding; mourn = head bowed for a death; speech = giving a speech)`,
  `face: ${TOON_FACES.join(", ")}`,
  `props: ${TOON_PROPS.join(", ")}`,
  "  magnifier, question, document, clock, medal float over the picture (at most one of them per shot, and only when the line really mentions such a thing). medal = an award or honour. medkit = first-aid bag, for bandages, medicine or treatment. stretcher = for carrying the wounded. rope = coil of rope. sandbags = war front. question = a big question mark for unanswered questions. document = a paper record/letter/report. clock = time passing or a time/date.",
  "  gears = a turning clockwork mechanism, for a timer, machine or device. podium = speaker's stand. pillar = a big wooden pillar with a hole carved in it, only when the line is about carving or hiding something in a pillar or wall. statue = a giant monument, for being remembered or honoured. fountain = city square.",
  `  object = a big picture of the ONE concrete thing the line is about. Set kind "object" and its name in "object", from: ${TOON_OBJECTS.join(", ")}. Use it in about a quarter of the shots, and only when the line mentions that very thing.`,
  "  train, truck, car, plane, ship, boat can move with toX. ship, boat, lighthouse only at sea-day/sea-night. table, desk, safe, bed only indoors. footprints = tracks on the ground.",
  "",
  `crowd (optional): ${TOON_CROWDS.join(", ")} — dozens of background people. audience = people watching a speech or hearing (give the speaker pose speech), onlookers = people looking on, panic = people running away, cheer = celebrating, march = soldiers marching.`,
  `fx (optional): ${TOON_FX.join(", ")} — explosion = a huge blast in an empty place (no actors needed), fire, rain, storm (lightning), fog, searchlight, spotlight = one person alone in the light, sparks, confetti, leaves.`,
  "",
  "THINK BIG. This must feel like a film, not a person standing in a room. For every scene choose the grandest place that still fits the facts. Use a crowd whenever the line involves the public, soldiers, an event or society. When the line tells of an explosion, fire, storm or battle, SHOW it with fx. At least a third of the shots need a crowd or an fx. Never leave someone simply standing if the line has an action: use work, sit, crouch, sneak, run, point, speech, mourn.",
  "",
  "Positions: x and toX are horizontal positions, 0 = left edge, 1 = right edge. A character entering starts at -0.2 or 1.2. A vehicle leaving ends at 1.6 or -0.6. Keep standing characters between 0.15 and 0.85 and at least 0.3 apart.",
  "cam: right, left or push (slow move toward the subject; use push for the key moment of a line). Vary it between shots.",
  "",
  "Rules:",
  "- One shot per narration line, same i as the line. Do not skip any line.",
  "- The FIRST line is the hook: give it the most spectacular shot of the whole video (a whole city, a huge crowd, an explosion, a storm), never a person just standing.",
  "- 0 to 3 actors per shot (0 only for aerial places or an explosion), 0 to 3 props. Show what the line actually says: who is there, what they do, what object matters.",
  "- When a line involves two sides (robbers and staff, police and suspect, doctor and patient, a speaker and a listener), draw both. About half of the shots should have 2 or 3 actors.",
  "- Lines with the same scene number happen in one place: keep the same place, and keep the same characters unless the line says otherwise. Change something in every shot (pose, positions, a prop, the camera) so no two neighbouring shots look the same.",
  "- When many lines in a row happen in the same place, do not repeat one person just standing: change who is there, the pose, and the object that the line mentions.",
  "- Decide first which ONE role draws the main person of the story, and use that same role for that person in every shot from beginning to end. The viewer must recognise them. An army medic is a soldier in every shot, never a doctor.",
  "- carry shows a heavy sack on the back: only for loot, mail, luggage or supplies in the line. For a person being carried use rescue.",
  "- document only for a paper, letter, record or report in the line. Never use it for other objects.",
  "- Match the era and setting of the case. If nothing fits exactly, choose the closest place.",
  "- Keep the time of day consistent: events of one night stay in night places (rail-night, street-night, plaza-night, aerial-night, hall-night, camp-night, border-night, forest-night, sea-night, room) until the narration moves to another day.",
  "- NEVER show violence, weapons, injuries, bodies or a person being harmed. For a death, disappearance or attack show the aftermath instead: an investigator (detective, police) with magnifier or footprints, an empty place with a shadow, worried relatives (sad or scared face), or a question mark.",
  "- A line about people who died: one person in mourn pose with a sad face (a woman, elder or man — never the person who caused the deaths) and crowd onlookers, at the place where it happened. Never a question mark.",
  "- Keep the place where the story is at that moment. Do not jump to mountains, sea or desert unless the line says so.",
  "- Do not draw a victim as a target. Victims may appear only before the event in a neutral pose, or not at all.",
  "- A line that asks the viewer a question or gives numbered choices: a detective in think pose with the question prop.",
  "- A closing line (thanks, like, follow): one friendly character in wave pose with happy face.",
  "- Faces must fit the mood: scared or sad for frightening or tragic lines, happy only for clearly good news.",
].join("\n");

export async function attachToon(segments: NarratedSegment[], idea: StoryIdea): Promise<number> {
  const lines = segments.map((s, i) => `[${i}] (scene ${s.sceneIndex ?? i}, ${s.emphasis}) ${s.text}`).join("\n");
  const res = await generateStructured({
    schema: ToonLlmSchema,
    system: SYSTEM,
    user: `Case title: ${idea.title}\nHook: ${idea.hook}\n\nNarration lines:\n${lines}\n\nReturn one shot for each of the ${segments.length} lines (i = 0 … ${segments.length - 1}).`,
    temperature: 0.6,
    maxRetries: 2,
  });
  const snowy = hasSnow(`${idea.title} ${segments.map((s) => s.text).join(" ")}`);
  const byIndex = new Map<number, ToonSpec>();
  for (const shot of res.shots) {
    const i = Math.round(shot.i);
    if (i < 0 || i >= segments.length || byIndex.has(i)) continue;
    if (shot.place === "snow-mountain" && !snowy) shot.place = "mountain-day";
    // 물음표는 정말 묻는 문장에만
    if (!/[?？]|까요|을까|일까/.test(segments[i].text)) shot.props = shot.props?.filter((p) => p.kind !== "question");
    // 돈자루는 돈·금품·우편물 이야기에만(폭발물 문장에 £ 자루가 나온 일)
    if (!/돈|현금|지폐|금괴|금화|보석|몸값|거액|우편|파운드|달러|상금|훔/.test(segments[i].text)) shot.props = shot.props?.filter((p) => p.kind !== "moneybags");
    // 무겁고 위험한 문장에서 웃지 않게
    if (/폭탄|폭발|폭약|희생|사망|숨지|숨졌|죽|납치|체포|감금|처형|살해|실종|비극|위험|전쟁/.test(segments[i].text)) for (const a of shot.actors) if (a.face === "happy") a.face = "neutral";
    const spec = sanitizeToon(shot);
    if (!spec.actors.length && !(spec.props ?? []).length && !spec.fx && !spec.place.startsWith("aerial")) continue;
    byIndex.set(i, spec);
  }
  // 절반도 못 채웠으면 설계가 실패한 것 — 사진으로 돌아가게 한다
  if (byIndex.size < Math.ceil(segments.length * 0.6)) {
    throw new Error(`만화 설계가 ${byIndex.size}/${segments.length}컷만 채워짐`);
  }
  let applied = 0;
  const voteStart = findVote(segments)?.start;
  let realKept = 0;
  let lastReal = -9;
  let prev: ToonSpec | undefined;
  segments.forEach((seg, i) => {
    let spec = byIndex.get(i);
    if (!spec && prev) {
      // 빠진 컷: 앞 컷의 장소에서 탐정이 생각하는 그림으로 메운다
      spec = { place: prev.place, actors: [{ role: "detective", x: 0.3, pose: "think", face: "neutral" }], props: [{ kind: "question", x: 0.7 }] };
    }
    if (!spec) return;
    prev = spec;
    // 실제 자료(기록 사진)는 만화 사이에 끼우는 정도로만: 첫 두 컷은 늘 만화, 최대 2컷, 서로 4컷 이상 떨어지게
    if (seg.bgReal) {
      // 가장 극적인 문장(군중·폭발·불)은 사진에 내주지 않고 만화로 크게 보여 준다
      if (i >= 2 && realKept < 2 && i - lastReal >= 4 && !spec.fx && !spec.crowd && (voteStart === undefined || i < voteStart)) {
        realKept++;
        lastReal = i;
        return;
      }
      delete seg.bgReal;
    }
    // 투표 카드가 뜨는 구간에는 떠 있는 소품(물음표·서류 등)을 빼서 카드와 겹치지 않게
    if (voteStart !== undefined && i >= voteStart) spec.props = (spec.props ?? []).filter((p) => !OVERLAY_PROPS.includes(p.kind));
    seg.toon = spec;
    applied++;
  });
  // 이야기에서 가장 이른 시대가 1960년 이전이면 옛날 옷·옛 도시(1939년 목수가 안전모를 쓰고 현대 빌딩 앞에 선 일, 1/1)
  const years = [...`${idea.title} ${idea.hook ?? ""} ${segments.map((s) => s.text).join(" ")}`.matchAll(/(\d{3,4})년(?!\s*(?:동안|간|만|전|뒤|후|넘게|째|이나))/g)].map((m) => Number(m[1])).filter((y) => y > 500 && y < 2100);
  if (years.length && Math.min(...years) < 1960)
    for (const s of segments) {
      if (!s.toon) continue;
      s.toon.old = true;
      if (s.toon.place === "city-day") s.toon.place = "plaza-day";
      if (s.toon.place === "street-night") s.toon.place = "plaza-night";
      for (const a of s.toon.actors) a.old = true;
    }
  directShots(segments.map((s) => s.toon));
  // 투표 카드 구간: 가까이 잡지 않고 인물을 조금 작게 그려 카드가 머리를 덮지 않게
  if (voteStart !== undefined) {
    for (const s of segments.slice(voteStart)) {
      if (!s.toon) continue;
      s.toon.shot = "wide";
      s.toon.cam = "push";
    }
  }
  const places = [...new Set([...byIndex.values()].map((s) => s.place))].join(", ");
  console.log(`   🎞️  만화 ${applied}/${segments.length}컷 (장소: ${places})`);
  return applied;
}
