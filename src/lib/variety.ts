import type { ReelTheme } from "../types.js";

/**
 * 버라이어티 팩 — 영상마다 포맷이 달라 보이도록 실행 시 랜덤 조합을 뽑는다.
 * (동일 템플릿 반복 신호를 줄여 unoriginal/inauthentic 분류 위험을 낮추고,
 *  시청자에게도 매번 다른 느낌을 준다)
 */

export interface VoicePick {
  voice: string;
  rate: string;
  pitch: string;
  label: string;
}

// 목소리 로테이션: 사용자가 고른 Hyunsu(-6Hz,+15%)를 주력으로, 변형·InJoon 을 섞음
const VOICES: Array<{ weight: number; pick: VoicePick }> = [
  {
    weight: 3,
    pick: { voice: "ko-KR-HyunsuMultilingualNeural", rate: "+28%", pitch: "-6Hz", label: "Hyunsu 기본" },
  },
  {
    weight: 2,
    pick: { voice: "ko-KR-HyunsuMultilingualNeural", rate: "+24%", pitch: "-8Hz", label: "Hyunsu 저음" },
  },
  {
    weight: 2,
    pick: { voice: "ko-KR-InJoonNeural", rate: "+24%", pitch: "-5Hz", label: "InJoon" },
  },
];

/**
 * 롱폼 전용 고정 보이스.
 *
 * 쇼츠는 +24~28% 로 몰아치지만 8분을 그 속도로 들으면 피로해서 중간에 나간다.
 * 그리고 롱폼은 진행자가 매번 바뀌면 다큐로서 신뢰가 안 생기므로 하나로 고정한다.
 */
export const LONGFORM_VOICE: VoicePick = {
  voice: "ko-KR-HyunsuMultilingualNeural",
  rate: "+8%",
  pitch: "-6Hz",
  label: "Hyunsu 롱폼",
};

// 강조색은 더 이상 랜덤 팔레트가 아니다 — 소재(장르)가 정한다(lib/grade.ts).
// 여기서는 클래식 기본값만 두고, index.ts 가 대본 확정 후 장르 색으로 덮어쓴다.
// (매 영상 무작위 색은 '자동 생성' 신호였고, 장르 고정 색은 채널 정체성이 된다)
const DEFAULT_COLORS: ReelTheme["colors"] = {
  normal: "#ffffff",
  tension: "#ffd76b",
  reveal: "#ff5a5a",
};

// 자막 스타일: 방송형 매트 패널(box)을 채널 기본 룩으로 70% 고정,
// 나머지 30%만 변주 — '고정 70 / 랜덤 30'이 정체성과 다양성의 균형점
const BOX_STYLES: Array<{ weight: number; pick: ReelTheme["boxStyle"] }> = [
  { weight: 7, pick: "box" },
  { weight: 1.5, pick: "minimal" },
  { weight: 1.5, pick: "bar" },
];
const KENBURNS: Array<ReelTheme["kenburns"]> = ["in", "out", "mixed"];

/**
 * 오프닝 훅 구조 로테이션 (대본 프롬프트에 주입).
 *
 * ★'이거 지어낸 얘기 아니에요' 류의 실화 선언형은 아예 제거했다.
 * 예전엔 네 방식 모두 '그 다음 실화임을 밝힘'으로 끝나 매 영상이 예외 없이
 * 같은 선언을 반복했고, 실제로 "더이상 하지말아요 듣기싫어요" 댓글이 달렸다.
 * 가중치 1로 낮췄더니 바로 다음 게시에서 또 뽑혀 나왔다 — 낮은 확률로도
 * 시청자는 반복을 알아채므로 선택지에서 완전히 뺀다.
 * 실화라는 사실은 선언이 아니라 '연도·기록·출처' 같은 구체성으로 드러낸다.
 */
const HOOK_STYLES: Array<{ weight: number; pick: string }> = [
  {
    weight: 3,
    pick: "훅 방식: '장면 투입형' — 사건의 가장 기괴한 순간을 먼저 던지고 시작. 예: '한밤중, 등대 불이 꺼졌어요. 그리고 세 사람이 사라졌죠.' 실화라는 말은 하지 말고, 연도·지명·기록으로 자연스럽게 실제 사건임을 느끼게 하라.",
  },
  {
    weight: 3,
    pick: "훅 방식: '숫자/팩트 충격형' — 믿기 힘든 구체적 사실 하나로 시작. 예: '편지 200통. 발신인은 죽은 사람이었어요.' 숫자 자체가 실화의 증거이니 '실화입니다' 같은 선언은 붙이지 마라.",
  },
  {
    weight: 3,
    pick: "훅 방식: '기록 인용형' — 당시 수사 기록·신문 기사·일지에 남은 한 줄을 그대로 던지며 시작. 예: '수사 보고서엔 딱 한 줄이 적혀 있었어요. 창문은 안에서 잠겨 있었음.' 출처가 곧 실화 증명이라 따로 선언하지 마라.",
  },
  {
    weight: 2,
    pick: "훅 방식: '증인 진술형' — 그 자리에 있던 사람의 말로 시작. 예: '마지막으로 그를 본 건 우체부였어요. 근데 그날 배달할 편지가 없었대요.' 실화 선언 없이 진술의 구체성으로 신뢰를 만들어라.",
  },
  {
    weight: 2,
    pick: "훅 방식: '질문형' — 시청자에게 소름 돋는 질문을 먼저 던지고 시작. 예: '만약 집 안에서 낯선 발자국을 발견하면 어떻게 하실 건가요?' 그 다음 사건으로 바로 진입. 실화 선언은 생략.",
  },
  {
    weight: 2,
    pick: "훅 방식: '대비형' — 평범했던 상태를 한 문장으로 깔고 바로 뒤집는다. 예: '그날도 여느 때와 똑같은 저녁이었어요. 딱 하나, 개들이 짖지 않았다는 것만 빼고요.' 실화 선언 없이 대비로 긴장을 만들어라.",
  },
];

/**
 * 제목 구조 로테이션.
 *
 * 실측(2026-08): 최근 게시 20건 중 대부분이 '○○ 미스터리'로 끝났다.
 * 개별 사건은 달라도 제목이 한 틀이면 피드에서 서로 대체 가능해 보이고,
 * 유튜브가 수익창출 부적합 사례로 드는 '서로 유사한 대량생산 콘텐츠' 신호가 된다.
 * 클릭률에도 불리하다 — 같은 접미사가 반복되면 시청자가 이미 본 영상으로 착각한다.
 */
const TITLE_STYLES = [
  "제목 구조: '모순형' — 두 사실을 부딪쳐서 한 문장으로. 예: 'DNA는 범인을 찾았지만 그 사람은 없었다'. '미스터리'라는 단어를 쓰지 마라.",
  "제목 구조: '질문형' — 사건의 핵심 의문을 직접 던진다. 예: '세 남매는 왜 같은 밤에 사라졌나'. '미스터리'라는 단어를 쓰지 마라.",
  "제목 구조: '판결형' — 결말의 반전을 앞세운다. 예: '죽은 아들이 법정에 나타나자 판결이 뒤집혔다'. '미스터리'라는 단어를 쓰지 마라.",
  "제목 구조: '증거형' — 사건을 뒤집은 물건 하나를 제목에 세운다. 예: '16년 수사를 무너뜨린 면봉 한 개'. '미스터리'라는 단어를 쓰지 마라.",
  "제목 구조: '기록 검증형' — 어디에 남은 기록인지를 밝힌다. 예: '조선왕조실록에 기록된 돌아온 아들'. '미스터리'라는 단어를 쓰지 마라.",
  "제목 구조: '사건명형' — 사건의 통용 명칭을 그대로 쓰되 뒤에 한 마디를 붙인다. 예: '하일브론의 유령, 존재하지 않았던 살인자'. 이번 회차는 '미스터리'로 끝내도 된다.",
];

/**
 * 쇼츠 '한 줄 반전' 제목·첫 3초 시험(11/24~, 10편). 화·목·토·일 순서라 미스터리·감동 편이 번갈아 나오므로
 * A-B-B-A 로 배정해 두 편 종류가 양쪽에 고르게 들어가게 한다. 결과는 주간 리포트 ⑥에서 비교.
 */
export const SHORTS_SERIES_START = "2026-11-24";
export const TITLE_TEST_SIZE = 10;
export const TWIST_TITLE_STYLE =
  "제목 구조: '한 줄 반전형' — 18~32자. 사건에서 가장 믿기 어려운 사실 하나를 앞세운 평서문. 예: '범인을 쫓던 DNA의 주인은 공장 직원이었다'. ★원문에 있는 사실만, 영상에서 반드시 확인되는 내용만. 연도로 시작하지 말고 '진실', '무엇인가', '미스터리'라는 단어를 쓰지 마라.";
export const TWIST_HOOK_STYLE =
  "훅 방식: '한 줄 반전형' — 첫 문장(3초 안)에 이 사건의 가장 믿기 어려운 사실을 짧게 말한다. 인사·배경 설명 금지. 그 뒤에 '어떻게 그런 일이 벌어졌는지'를 따라간다. 결말 전체를 말하지 말고 원문에 있는 사실만 쓴다.";

export function titleTestArm(posts: Array<{ at: string; format?: string }>): "twist" | "control" | undefined {
  const n = posts.filter((p) => p.format === "short" && p.at >= SHORTS_SERIES_START).length;
  if (n >= TITLE_TEST_SIZE) return undefined;
  return n % 4 === 0 || n % 4 === 3 ? "twist" : "control";
}

/**
 * 쇼츠 '영어 자막 빼고 한글 크게' 시험(12/4 사장님 승인, 제목 시험 10편이 끝난 다음 10편).
 * 시청자의 97%가 45세 이상·한국 77%(12/2~3 실측)라 글자를 줄이고 키우는 쪽이 나은지 본다. 미국 시청 11%가 줄 수 있어 시험으로 확인.
 * A-B-B-A 배정(미스터리·감동 편이 양쪽에 고르게). 결과는 주간 리포트 ⑦.
 */
export const CAPTION_TEST_SIZE = 10;
export function captionTestArm(posts: Array<{ at: string; format?: string }>): "noEn" | "control" | undefined {
  const n = posts.filter((p) => p.format === "short" && p.at >= SHORTS_SERIES_START).length - TITLE_TEST_SIZE;
  if (n < 0 || n >= CAPTION_TEST_SIZE) return undefined;
  return n % 4 === 0 || n % 4 === 3 ? "noEn" : "control";
}

/**
 * 쇼츠 '움직이는 만화' 시험(12/27 사장님 승인): 이날부터 10편을 만화·사진 반반(A-B-B-A)으로 올려 조회수를 비교한다.
 * 만화 = 사진 자료화면 대신 코드로 그린 3D 느낌 2D 만화(src/assistants/toon.ts). 이력의 visual 로 구분.
 * 10편이 끝나면 undefined — 그때 결과를 보고 기본값을 정한다(그전까지 시험 밖 편은 사진).
 */
export const TOON_TEST_START = "2026-12-27";
export const TOON_TEST_SIZE = 10;
export function toonTestArm(posts: Array<{ at: string; format?: string }>): "toon" | "photo" | undefined {
  const n = posts.filter((p) => p.format === "short" && p.at >= TOON_TEST_START).length;
  if (n >= TOON_TEST_SIZE) return undefined;
  return n % 4 === 0 || n % 4 === 3 ? "toon" : "photo";
}

/** 인스타 캡션 꼬리말 — 시리즈 번호와 팔로우 이유(다음 편이 언제 오는지) */
export function instagramSeriesFooter(posts: Array<{ at: string; format?: string }>, warm: boolean): string {
  const no = posts.filter((p) => p.format === "short" && p.at >= SHORTS_SERIES_START).length + 1;
  return `📁 ${warm ? "실화" : "사건"} 기록 No.${no}\n화·목·토·일, 실제 기록으로 남은 이야기가 이어집니다.\n다음 이야기를 놓치지 않으려면 @mystery.cut 팔로우`;
}

/** 마무리 멘트 로테이션 — 매번 같은 문장으로 끝나지 않게 (평서문, 질문형 금지) */
const SIGNOFF_STYLES = [
  "마무리 멘트 방향: 다음 편 예고형. 예: '다음엔 이거보다 더 이상한 사건 가져올게요. 좋아요 눌러두면 놓치지 않아요.'",
  "마무리 멘트 방향: 시청자 경험 요청형. 예: '비슷한 얘기 들어본 적 있으면 댓글로 남겨주세요. 좋아요는 큰 힘이 돼요.'",
  "마무리 멘트 방향: 담백한 인사형. 예: '오늘 얘기는 여기까지예요. 재밌었으면 좋아요 하나 부탁드려요.'",
  "마무리 멘트 방향: 여운 유지형. 예: '저는 아직도 이 사건이 제일 찝찝해요. 생각나는 게 있으면 댓글로 알려주세요.'",
  "마무리 멘트 방향: 정보 보완 요청형. 예: '혹시 이 사건 더 아는 분 있으면 댓글 부탁드려요. 좋아요도 눌러주시고요.'",
  "마무리 멘트 방향: 다큐 안내형. 예: '이런 사건을 더 깊게 파고든 다큐는 프로필에 있어요. 오늘 얘기가 재밌었다면 거기서 이어서 보세요.'",
];

/**
 * 소재 각도 로테이션 — 실종·의문사에 쏠리는 걸 막는다.
 * (실측: 초기 46건 중 실종 41% + 의문사 26% = 67%로 편중)
 * 실종·의문사는 여전히 강력한 소재라 가중치를 남기되, 나머지 각도를 골고루 섞는다.
 *
 * 앞쪽 3개는 실측 시청자층(45세 이상 87%, 한국 65%)을 겨냥한 소재다.
 *
 * ★'불륜·치정 분쟁'·'유산·재산 분쟁'(국내 판결 기반) 각도는 2026-09-28 에 뺐다.
 * 원문 출처가 위키백과뿐이라 개별 판결문을 확보할 수 없는데, 실측으로 이 각도의
 * 사건들이 '중혼'·'상속회복청구권' 같은 법률 개념 문서만 원문으로 잡고 사건을
 * 지어냈다(9/25 몰아보기 5건 중 4건). 판결문 출처(대법원 판례 등)를 붙이기
 * 전까지 되살리지 말 것.
 */
interface TopicAngle {
  weight: number;
  pick: string;
}

const TOPIC_ANGLES: TopicAngle[] = [
  // ── 주 시청자층(40~70대 한국) 겨냥 ──
  // 12/6 사장님 결정: 강도·탈취와 '그 시절' 비중 상향 — 스튜디오 실측에서 롱폼 중 가장 오래 본 편이 강도 사건(브링크스 평균 7:39, 가짜 경찰 탈취 조회율 41%)
  {
    weight: 3,
    pick: "소재 각도: '세기의 강도·탈취 사건' — 은행·금고·현금 수송차·보석·미술품이 털린 실제 사건. 치밀한 준비, 단 몇 분의 실행, 그리고 추적 끝에 잡혔는지·돈은 어디로 갔는지가 주인공. 폭력 묘사는 줄이고 수법·액수·시간 같은 구체적 숫자와 수사 과정에 집중. 30년 이상 지난 사건을 우선하고, 확정판결이 없는 사람을 범인으로 단정하지 마라.",
  },
  {
    weight: 3,
    pick: "소재 각도: '돈에 얽힌 기묘한 사건' — 상식으로 이해가 안 되는 사기 수법, 통째로 사라진 거액, 수십 년 뒤 엉뚱한 곳에서 나온 돈, 가장 믿었던 사람의 배신. 액수와 수법의 기이함이 주인공.",
  },
  {
    weight: 2,
    pick: "소재 각도: '가족의 숨겨진 비밀' — 한 집안이 수십 년간 감춰온 사실이 뒤늦게 드러난 이야기. 알고 보니 다른 사람이었던 아버지, 존재조차 몰랐던 형제, 낡은 집을 정리하다 나온 물건 하나로 뒤집힌 가족사.",
  },
  {
    weight: 3,
    pick: "소재 각도: '그 시절 사건(1960~1990년대)' — 지금 40~70대가 젊었을 때 세상을 떠들썩하게 했던 실제 사건. 당시엔 끝내 설명이 안 됐거나, 세월이 흘러 완전히 다르게 밝혀진 일. 시청자가 '아, 그거!' 하고 붙잡히게 만드는 소재.",
  },
  // ── 기존 미스터리 각도 ──
  // 12/16 인스타 분석: 이상한 물건·장소·기록(시애틀 자판기 1,267회·공유 6)이 계정 이름과 가장 잘 맞음 → 물건·장소 2→3
  {
    weight: 2,
    pick: "소재 각도: '설명되지 않는 현상' — 하늘에서 떨어진 것, 집단으로 목격된 이상 현상, 물리적으로 말이 안 되는 흔적, 반복되는 괴이한 소리·빛. 사람의 실종이 아니라 '현상 자체'가 주인공.",
  },
  {
    weight: 2,
    pick: "소재 각도: '기묘한 인물' — 정체가 끝내 밝혀지지 않은 사람, 이해할 수 없는 행동을 반복한 사람, 남긴 물건·기록이 더 수수께끼인 사람. 죽음이나 실종이 중심이 아니어도 된다.",
  },
  {
    weight: 3,
    pick: "소재 각도: '풀리지 않은 물건·기록' — 해독되지 않은 암호문, 출처 불명의 사진·필름·녹음, 설명 안 되는 고문서·지도·유물. 사건보다 '물건'이 주인공.",
  },
  {
    weight: 2,
    pick: "소재 각도: '집단이 겪은 이상 사건' — 마을 전체·승객 전원·학교 전체가 동시에 겪은 설명 불가한 일. 집단 환각, 집단 목격, 원인 불명의 집단 증상.",
  },
  {
    weight: 3,
    pick: "소재 각도: '기이한 장소' — 들어간 사람마다 이상한 일이 생기는 건물·숲·바다, 지도에서 지워진 마을, 버려진 시설에 남은 흔적. 장소가 주인공.",
  },
  {
    weight: 2,
    pick: "소재 각도: '미해결 범죄·협박' — 잡히지 않은 범인, 정체불명의 편지·전화·메시지, 동기를 알 수 없는 사건. (죽음 묘사는 최소화하고 '왜 설명이 안 되는지'에 집중)",
  },
  {
    weight: 2,
    pick: "소재 각도: '뒤집힌 상식' — 과학·법·역사의 정설을 흔든 사건, 나중에 완전히 다르게 밝혀진 이야기, 예상 밖의 결말이 난 분쟁.",
  },
  {
    weight: 2,
    pick: "소재 각도: '실종·행방불명' — 사람이 흔적 없이 사라진 사건. (최근 이 각도가 과하게 반복됐으니 정말 신선한 사건일 때만 고르고, 아니면 다른 각도를 택하라)",
  },
  {
    weight: 2,
    pick: "소재 각도: '설명되지 않는 죽음' — 사인이 끝내 규명되지 않은 사건. (표현은 중립적으로, 방법 묘사 금지)",
  },
];

/**
 * 지역 로테이션 — 소재가 해외에 쏠리는 걸 막는다.
 * (실측: 초기 46건 중 국내 소재 0건, 45건이 해외)
 * 한국 소재는 시청자 공감·검색 유입에 유리하지만 명예훼손 리스크가 크므로
 * '안전한 유형'(전설·수백 년 전 역사·30년 이상 된 공적 사건)으로만 한정한다.
 */
const KOREA_REGION = `지역: '한국' — 국내 소재를 골라라. 단 아래 안전 유형 안에서만 고른다(법적 리스크 회피).
  · 한국 전설·민담·괴담 (장산범, 에밀레종, 옛 마을 괴담 등) — 실존 인물이 없어 가장 안전
  · 조선 시대 사건·기록을 우선으로, 고려·삼국 시대 역사 미스터리까지 (실록·야사에 남은 설명 안 되는 기록, 왕실 의문사 논쟁 등)
  · 한국 근현대의 기록 — 30년 이상 지난, 언론·수사기관이 공식 발표해 널리 알려진 미제사건·사고
  ★생존 인물이 특정될 수 있는 사건, 5년 이내 사건, 성범죄 중심 사건, 아동 피해 사건은 절대 금지. 실명·정확한 지역명 금지.
  ★정치 논란 사건은 조선·근현대 모두 제외한다(정권·선거·이념 갈등, 과거사 평가가 지금도 엇갈리는 사건).`;

export const REGION_ANGLES: Array<{ weight: number; pick: string }> = [
  // 시청자의 77%가 한국(2026-11 실측)이라 한국 5 : 아시아 3 : 유럽·미주·그 외 각 1
  { weight: 5, pick: KOREA_REGION },
  // 11/15 구조 점검: 우리 쇼츠 상위와 같은 장르 상위 영상 모두 한국·일본 사건이 강했다 → 아시아 비중 상향
  { weight: 3, pick: "지역: '아시아(한국 외)' — 일본(우선)·중국·대만·동남아·인도·중앙아시아 등의 사건이나 전승." },
  { weight: 1, pick: "지역: '유럽' — 영국·프랑스·독일·북유럽·동유럽·러시아 등의 사건이나 전승." },
  { weight: 1, pick: "지역: '미주' — 북미·중남미의 사건이나 전승. 미국에만 쏠리지 말고 캐나다·멕시코·브라질 등도." },
  { weight: 1, pick: "지역: '그 외 지역' — 아프리카·중동·오세아니아·극지·대양(선박·섬) 등 덜 다뤄진 지역." },
];

/**
 * 감동 실화(선과 악) — 2026-10-03 사장님 결정으로 쇼츠에서 4주 시험한다.
 *
 * 매주 목·일요일 쇼츠만 이 각도로 만든다(isWarmStoryDay — 10/11 사장님 결정으로 주 1→2편, 첫 회 좋아요가 미스터리 편의 4~10배). 랜덤 각도 풀(TOPIC_ANGLES)에는
 * 넣지 않는다 — 넣으면 롱폼 몰아보기에도 섞이고, 몇 편이 나갔는지도 들쭉날쭉해져
 * 미스터리 쇼츠와 비교하기 어렵다. 사장님 관찰: 악역과 선한 사람이 나오는 이야기가
 * 댓글·반응이 좋다.
 *
 * 감동 사연은 지어낸 이야기가 가장 많은 장르다(예: '테디 스토다드와 톰슨 선생님'은
 * 소설로 밝혀짐). 9/28 비공개로 돌린 익명 '판결 기록'과 같은 구조가 되지 않게
 * 위키백과에 실명 문서가 있는 실화만 쓴다. 원문-사건 일치 확인·숫자 대조는 그대로 적용된다.
 */
export const WARM_ANGLE = `소재 각도: '감동 실화(선과 악)' — 악한 사람·체제나 큰 위기에 맞서 누군가 옳은 일을 한 실제 이야기. 선과 악의 대비가 분명하고 끝에 뭉클함이 남는 사건.
  예: 박해받던 사람들을 숨겨주거나 구해낸 사람, 부당한 권력·기업의 비리를 끝내 밝혀낸 사람, 모두가 포기한 상황에서 사람을 구해낸 구조, 기록으로 남은 충견·의인 이야기.
  ★반드시 지킬 것:
  ① 위키백과에 그 사건·인물 이름으로 된 문서가 있는 실화만. 인터넷에 떠도는 익명 감동 사연·미담 글은 금지(지어낸 것이 많다 — 예: '테디 스토다드와 톰슨 선생님'은 소설로 밝혀졌다).
  ② 법적 안전(한국 법 기준 — 사실을 말해도 명예훼손이 될 수 있다):
     · 악역으로 실명을 쓸 수 있는 건 이미 사망한 역사적 인물, 정권·국가 기관(예: 나치 정권), 최종 판결이 난 사실(판결 내용 그대로, 과장 없이)뿐이다.
     · 생존 인물은 악역으로 실명을 쓰지 마라. 필요하면 '당시 책임자', '회사 측'처럼 역할로만 말하라.
     · 고인이라도 원문에 없는 행위·동기를 덧붙이지 마라(허위면 사자명예훼손).
     · 성범죄 피해자·미성년 피해자는 신원을 특정하지 마라(실명·사진 묘사·주소 금지).
     · 공식 결정 기록 없이 한국 근현대 인물에게 '친일파'·'배신자' 같은 낙인을 붙이지 마라.
     · 현직·유력 정치인과 이름이 같은 인물이 주인공인 사건은 고르지 마라(동명이인이라도 정치적 오해·댓글 분쟁 소지 — 2026-10-03 드라이런에서 독립운동가 이재명 의사가 뽑혔다).
  ③ 미화·과장 금지 — 원문에 있는 선행만 쓴다. 주인공의 선행 자체에 반론·의혹이 있거나 주인공이 유죄 판결·정치 분쟁에 얽힌 인물은 고르지 마라(예: 폴 루세사바기나 — '호텔 르완다' 실제 인물이지만 생존자 반론과 테러 혐의 유죄 판결이 있다). 원문을 읽어 이런 소재는 자동으로 걸러진다.
  ④ 공포·기괴 톤 금지. '소름' 대신 '이게 실화라고?' 하는 놀라움과 뭉클함으로. 썸네일 문구도 선과 악이 갈리는 결정적 장면으로 — '[다수가 한 일] 때\n[주인공이 한 일]' 같은 틀만 참고하고, 빈칸은 이 사건의 실제 행동(물건·장소·행위)으로 채워라. '미제'라는 말은 쓰지 마라.`;

// ★예시는 완성 문장이 아니라 빈칸 틀로 둔다. 10/3 드라이런에서 완성 문장 예시('모두가 문을
// 걸어 잠갔어요. 단 한 사람만 문을 열었죠.')를 첫 문장·썸네일에 토씨까지 그대로 베꼈다 — 매주
// 같은 문장으로 시작하면 양산형 신호다. producer.ts 가 베낀 흔적(WARM_COPY_GUARDS)도 검사한다.
const WARM_HOOK_STYLES: Array<{ weight: number; pick: string }> = [
  { weight: 3, pick: "훅 방식: '결단의 순간형' — 주인공이 위험을 무릅쓰고 결정을 내리는 바로 그 장면으로 시작. 틀: '[언제·어디서], 그는 [지시·상식과 반대되는 실제 행동]을 했어요.'" },
  { weight: 3, pick: "훅 방식: '대비형' — 악의와 선의를 한 문장씩 부딪친다. 틀: '[다수·권력이 실제로 한 일]. 그런데 [주인공]은 [실제로 한 일].'" },
  { weight: 2, pick: "훅 방식: '결말 먼저형' — 뭉클한 결말 장면을 먼저 보여주고 거슬러 올라간다. 틀: '[몇 년 뒤], [구해진 사람들·후손이 실제로 한 일].'" },
  { weight: 2, pick: "훅 방식: '기록 인용형' — 원문에 실제로 남은 편지·증언·기록 한 줄로 시작. 원문에 인용문이 없으면 이 방식 대신 대비형으로 써라." },
];

/** 감동 편이 예시를 베꼈는지 보는 구절(공백 무시) — 걸리면 재생성 */
export const WARM_COPY_GUARDS = ["문을걸어잠갔", "단한사람만문을열", "문을연사람", "모두외면할때", "모두가외면할때", "정반대로움직였", "집앞에줄을섰"];

const WARM_SIGNOFF_STYLES = [
  "마무리 멘트 방향: 여운형. 예: '이런 사람이 있었다는 걸 기억해 주세요. 좋아요로 응원해 주시고요.'",
  "마무리 멘트 방향: 시청자 경험 요청형. 예: '비슷한 실화를 아는 분은 댓글로 알려주세요. 다음에 소개할게요.'",
  "마무리 멘트 방향: 다음 편 예고형. 예: '다음에도 이런 실화 하나 가져올게요. 좋아요 눌러두면 놓치지 않아요.'",
];

/** 감동 실화 편의 지역 — 한국 문구만 미스터리용(전설·괴담·미제)과 다르다 */
const WARM_REGION_ANGLES: Array<{ weight: number; pick: string }> = [
  {
    weight: 4,
    pick: `지역: '한국' — 기록으로 남은 국내 실화를 골라라. 독립운동·6·25 전쟁·산업화 시기의 의인, 대형 재난 속 구조, 이산가족 상봉처럼 널리 알려진 공적 사건.
  ★생존 일반인 실명 금지. 정치적으로 지금도 논쟁 중인 사건, 허위 사실 유포를 법으로 처벌하는 사건(5·18 민주화운동 등)은 고르지 마라.`,
  },
  ...REGION_ANGLES.slice(1),
];

export function isWarmAngle(angle?: string): boolean {
  return !!angle && angle.includes("감동 실화");
}

/**
 * 이번 실행이 감동 실화 쇼츠 회차(목·일요일)인가.
 *
 * 한국 시간 기준이되 하루의 경계를 새벽 6시로 둔다. GitHub 예약 실행은 몇 시간씩 늦게
 * 시작하고(2026-10-03 토요일 회차: 19:00 KST 예약 → 23:31 KST 시작) 그 뒤 0~2시간 랜덤
 * 지연까지 붙어서, 일요일 회차가 월요일 새벽에 영상을 만들 수 있다. 자정 기준이면 그때
 * 미스터리 편으로 나간다.
 */
/** 감동 편 요일(0=일, 4=목). 쇼츠 게시일은 화·목·토·일 */
export const WARM_WEEKDAYS = [0, 4];

export function isWarmStoryDay(now = new Date()): boolean {
  const shifted = new Date(now.getTime() + (9 - 6) * 3600_000); // KST(+9)에서 6시간 당김
  return WARM_WEEKDAYS.includes(shifted.getUTCDay());
}

function weightedItem<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((a, i) => a + i.weight, 0);
  let r = Math.random() * total;
  for (const i of items) {
    r -= i.weight;
    if (r <= 0) return i;
  }
  return items[items.length - 1];
}

function weightedPick<T>(items: Array<{ weight: number; pick: T }>): T {
  return weightedItem(items).pick;
}

const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export interface StylePack {
  voice: VoicePick;
  theme: ReelTheme;
  hookStyle: string;
  /** 이번 회차 제목 구조 (같은 접미사 반복 방지) */
  titleStyle: string;
  /** 이번 회차 마무리 멘트 방향 (같은 사인오프 반복 방지) */
  signoffStyle: string;
  /** 이번 회차에 다룰 소재 각도 (실종 편중 방지) */
  topicAngle: string;
  /** 이번 회차에 다룰 지역 (해외 편중 방지) */
  regionAngle: string;
}

/**
 * @param opts.warm 감동 실화 편으로 만든다(쇼츠 목·일요일). FORCE_ANGLE 이 있으면 그쪽이 우선.
 */
export function pickStylePack(opts?: { warm?: boolean }): StylePack {
  // FORCE_ANGLE 로 특정 소재 각도를 지정할 수 있다 (샘플·검증용. 미지정이면 평소대로 랜덤)
  const force = process.env.FORCE_ANGLE?.trim();
  const forced = force
    ? [...TOPIC_ANGLES, { weight: 0, pick: WARM_ANGLE }].find((t) => t.pick.includes(force))
    : undefined;
  if (force && !forced) {
    console.warn(`   ⚠️ FORCE_ANGLE="${force}" 와 일치하는 소재 각도가 없어 무시합니다.`);
  }
  const warm = forced ? isWarmAngle(forced.pick) : !!opts?.warm;
  const topic = forced ?? (warm ? { weight: 0, pick: WARM_ANGLE } : weightedItem(TOPIC_ANGLES));
  if (forced) console.log(`   📌 소재 각도 강제 지정: ${forced.pick.split(" — ")[0]}`);
  else if (warm) console.log("   💛 감동 실화 편(목·일요일 회차)");
  return {
    voice: weightedPick(VOICES),
    theme: {
      colors: DEFAULT_COLORS, // index.ts 가 소재 확정 후 장르 색으로 교체
      boxStyle: weightedPick(BOX_STYLES),
      kenburns: pick(KENBURNS),
    },
    hookStyle: weightedPick(warm ? WARM_HOOK_STYLES : HOOK_STYLES),
    titleStyle: pick(TITLE_STYLES),
    signoffStyle: pick(warm ? WARM_SIGNOFF_STYLES : SIGNOFF_STYLES),
    topicAngle: topic.pick,
    regionAngle: weightedPick(warm ? WARM_REGION_ANGLES : REGION_ANGLES),
  };
}

// ── 롱폼 변주(11/8) ─────────────────────────────────────────────────────

/** 문자열 시드 → 0~1 난수열(같은 시드면 같은 선택 — 재실행해도 회차 구성이 흔들리지 않게) */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seededPick = <T>(arr: readonly T[], seed: string): T => arr[Math.floor(seededRandom(seed)() * arr.length)];

/** 사건별 지역 각도만 따로 — 몰아보기는 스타일 팩을 회차당 한 번 뽑고 지역만 사건마다 바꾼다 */
export function pickRegionAngle(): string {
  return weightedPick(REGION_ANGLES);
}

/**
 * 토요일 몰아보기 테마 — 한 회차 = 한 테마(11/8). '기록으로 남은 미스터리 N가지'식 잡탕은 회차가 갈수록
 * 시청시간이 123→0분으로 줄었고, 실종 테마 두 편만 327·256분(중앙값 72분)을 벌었다.
 */
export interface CompilationTheme {
  id: string;
  /** 제목·배지·해시태그에 쓰는 이름 */
  label: string;
  /** proposeCase 에 넘기는 소재 지시 */
  seedHint: string;
  /** 썸네일 배지(4~8자) */
  badge: string;
  /** 테마에 맞는 실제 문서 후보를 찾을 위키백과 검색어(11/9: 일반 후보 목록엔 테마 사건이 없어 3칸 실패) */
  queries: Array<{ lang: "ko" | "en"; q: string }>;
}

export const COMPILATION_THEMES: CompilationTheme[] = [
  // 12/6 사장님 결정으로 추가한 두 테마(강도·탈취, 한국 근현대 기록)
  {
    id: "great-heists",
    label: "세기의 강도 사건",
    seedHint: "테마: '세기의 강도·탈취 사건' — 은행·금고·현금 수송·보석·미술품이 털린 실제 사건(30년 이상 지난 것 우선). 수법·액수·걸린 시간과 수사 과정이 중심. 확정판결 없는 사람을 범인으로 단정하지 말고, 폭력 묘사는 줄여라.",
    badge: "강도 사건",
    queries: [{ lang: "en", q: "bank robbery heist unsolved" }, { lang: "en", q: "largest cash robbery history" }, { lang: "en", q: "art theft museum heist" }, { lang: "en", q: "jewel heist diamond robbery" }, { lang: "en", q: "armored car robbery" }, { lang: "ko", q: "현금 수송 강도 사건" }],
  },
  {
    id: "korea-modern-records",
    label: "한국 근현대의 기록",
    seedHint: "테마: '한국 근현대의 기록' — 30년 이상 지난 한국의 구조·피란·사고·재난·탐험·발견 가운데 기록이 문서로 남은 놀라운 일(예: 대규모 구조 작전, 뒤늦게 발견된 문화재). ★정치·이념·정권 평가가 엇갈리는 사건은 절대 고르지 마라. 생존 인물이 특정되는 사건, 성범죄·아동 피해 사건도 금지.",
    badge: "한국 기록",
    queries: [{ lang: "ko", q: "철수 작전 피란민 구조" }, { lang: "ko", q: "1970년대 사고 구조" }, { lang: "ko", q: "문화재 발견 경위" }, { lang: "ko", q: "침몰 사고 생존자 1960년대" }, { lang: "ko", q: "미제 사건 1980년대" }],
  },
  {
    id: "vanished-people",
    label: "사라진 사람들",
    seedHint: "테마: '사라진 사람들' — 기록으로 남은 실제 실종 사건(성인). 아동 실종·유괴는 고르지 마라.",
    badge: "사라진 사람들",
    queries: [{ lang: "ko", q: "실종 사건" }, { lang: "en", q: "missing person case unsolved disappearance" }, { lang: "en", q: "mysterious disappearance adult" }, { lang: "en", q: "disappeared without trace" }],
  },
  {
    id: "lost-at-sea-sky",
    label: "바다와 하늘에서 사라진 것들",
    seedHint: "테마: '바다·하늘에서 사라진 것들' — 실종된 배·비행기·승무원, 유령선처럼 바다나 하늘에서 행방이 끊긴 실제 기록.",
    badge: "바다의 실종",
    queries: [{ lang: "ko", q: "실종된 선박" }, { lang: "en", q: "ghost ship found abandoned" }, { lang: "en", q: "aircraft disappearance unsolved" }, { lang: "en", q: "ship disappeared without trace crew" }],
  },
  {
    id: "joseon-records",
    label: "조선의 기이한 기록",
    seedHint: "테마: '조선의 기이한 기록' — 조선왕조실록 등 조선 시대 문헌에 남은 기이한 사건·현상·인물. 정치 당파 다툼 자체는 피하라.",
    badge: "조선 기록",
    queries: [{ lang: "ko", q: "조선왕조실록 기록 괴이" }, { lang: "ko", q: "조선 시대 미스터리" }, { lang: "ko", q: "조선 시대 사건 의문" }, { lang: "ko", q: "실록 기이한 현상" }],
  },
  {
    id: "codes-artifacts",
    label: "풀리지 않은 암호와 유물",
    seedHint: "테마: '풀리지 않은 암호·유물' — 해독되지 않은 문서·암호문, 정체가 밝혀지지 않은 유물·비석·지도.",
    badge: "미해독 기록",
    queries: [{ lang: "en", q: "undeciphered manuscript" }, { lang: "en", q: "unsolved cipher" }, { lang: "en", q: "out-of-place artifact" }, { lang: "en", q: "undeciphered writing system inscription" }, { lang: "ko", q: "해독되지 않은 문자" }],
  },
  {
    id: "japan-unsolved",
    label: "일본의 미제 사건",
    seedHint: "테마: '일본의 미제 사건' — 일본에서 실제로 일어나 기록이 문서로 남은 미제·의문 사건(30년 이상 지난 것, 생존 인물이 특정되지 않는 것). 성범죄·아동 피해 사건은 고르지 마라.",
    badge: "일본 미제",
    queries: [{ lang: "ko", q: "일본 미제 사건" }, { lang: "en", q: "unsolved murder Japan" }, { lang: "en", q: "mysterious disappearance Japan" }, { lang: "en", q: "unsolved case Japan Showa era" }],
  },
  {
    id: "cryptids",
    label: "미확인 생물의 기록",
    seedHint: "테마: '미확인 생물' — 목격 기록이 문서로 남은 미확인 생물·멸종 동물 목격담과 그 검증.",
    badge: "미확인 생물",
    queries: [{ lang: "en", q: "cryptid sighting" }, { lang: "en", q: "lake monster reported sightings" }, { lang: "en", q: "extinct animal reported sightings" }, { lang: "ko", q: "미확인 생물" }],
  },
  {
    id: "miracle-survival",
    label: "기적의 생존 기록",
    seedHint: "테마: '기적의 생존' — 조난·사고·고립에서 상식 밖으로 살아남은 실제 생존 기록과 그 수수께끼.",
    badge: "생존 기록",
    queries: [{ lang: "en", q: "sole survivor plane crash" }, { lang: "en", q: "survived stranded days rescue" }, { lang: "en", q: "castaway survival" }, { lang: "ko", q: "생존자 구조 기적" }],
  },
];

/** 최근 2회 몰아보기에 쓴 테마는 건너뛰고 시드(날짜)로 고른다 */
export function pickCompilationTheme(recentThemeIds: string[], seed: string): CompilationTheme {
  const recent = new Set(recentThemeIds.slice(-2));
  const pool = COMPILATION_THEMES.filter((t) => !recent.has(t.id));
  return seededPick(pool.length ? pool : COMPILATION_THEMES, seed);
}

/**
 * 단일 사건 롱폼 제목 구조 — 예전엔 전부 '[연도]+[사물]+[질문]｜[분류]' 한 틀이었다(템플릿 대량생산 신호).
 * 쇼츠 titleStyle 처럼 회차마다 하나를 고른다.
 */
export const LONGFORM_TITLE_STYLES = [
  "제목 구조: [연도·장소] + [구체적 사물·현상] + [핵심 질문]. 예: '1872년 대서양 한가운데서 발견된 빈 배, 선원들은 어디로 갔나'. 끝에 '｜분류' 꼬리표를 붙이지 마라.",
  "제목 구조: [기록이 말하는 사실 한 문장], [그런데 남은 의문]. 예: '구명정 하나가 사라졌다, 그런데 아무도 배를 떠난 흔적이 없었다'. 끝에 '｜분류' 꼬리표를 붙이지 마라.",
  "제목 구조: [사건 고유 명칭] + [이 영상이 따져볼 쟁점]. 예: '메리 셀레스트호 사건, 세 가지 가설을 기록으로 따져보다'. 끝에 '｜분류' 꼬리표를 붙이지 마라.",
  "제목 구조: [핵심 인물·사물의 역할] + [기록과 어긋나는 점]. 예: '항해일지는 멀쩡했다 — 선장의 마지막 기록이 말해주지 않는 것'. 끝에 '｜분류' 꼬리표를 붙이지 마라.",
  "제목 구조: [숫자 하나(원문에 있는 것)] + [그 숫자가 만든 수수께끼]. 예: '열흘 치 식량과 물을 남기고 사라진 열 명'. 끝에 '｜분류' 꼬리표를 붙이지 마라.",
] as const;

export function pickLongformTitleStyle(seed: string): string {
  return seededPick(LONGFORM_TITLE_STYLES, `title-${seed}`);
}

/** 몰아보기 사건 전환 멘트(1단계) — 고정 '다음 사건입니다.' 대신 회차·사건마다 다르게 */
export const CASE_TRANSITIONS: ReadonlyArray<{ text: string; textEn: string }> = [
  { text: "이번에는 다른 기록으로 넘어가 보겠습니다.", textEn: "Now, let's turn to another record." },
  { text: "다음 이야기는 전혀 다른 곳에서 시작됩니다.", textEn: "The next story begins somewhere else entirely." },
  { text: "이제 또 하나의 기록을 펼쳐 보겠습니다.", textEn: "Let's open another record." },
  { text: "장소와 시대를 바꿔 보겠습니다.", textEn: "Let's change the place and the era." },
  { text: "여기서 또 다른 사건으로 이어가겠습니다.", textEn: "From here, we move on to another case." },
  { text: "다음 기록은 이렇게 시작합니다.", textEn: "The next record begins like this." },
];
