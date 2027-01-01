# 미스터리 컷 (MysteryCut) — 작업 안내

실제 기록된 미스터리·사건을 위키백과 등 공개 자료로 정리해 유튜브(쇼츠·롱폼)와 인스타그램에 자동 게시하는 시스템.
**2026-11-29부터 게시는 사장님 데스크톱의 작업 스케줄러가 돌린다**(사장님 지시 — GitHub Actions 예약은 꺼 둠, 클로드 토큰 안 씀).
게시일 17~23시에는 PC가 켜져 있어야 한다. 코드·게시 이력은 여전히 GitHub 에 저장한다(이력은 GitHub 가 기준).

## 사장님이 "미스터리컷 시작"이라고 하면
`mysterycut-start` 스킬(`.claude/skills/mysterycut-start/SKILL.md`)을 따른다:
PC·GitHub 저장소를 최신으로 맞추고(없으면 GitHub 에서 받아 저장) → 이어가기 메모로 지난 작업을 이어받고 → 최근 성과·개선사항을 보고한다.

## 꼭 지킬 것 (사장님 지시)
- **항상 한국어로 답한다.** 사장님은 개발자가 아니다 — 쉬운 말로, 결과부터.
- **법에 걸리지 않는 선에서만.** 5년 이내 사건·생존 인물이 특정되는 사건·성범죄 중심·아동 피해·정치 논란은 다루지 않는다.
  확정판결이 없는 사람을 '범인'이라 부르지 않는다. 원문에 없는 사실을 만들지 않는다.
- **2026-01-01 이전에 올린 옛 '새미했다' 영상은 절대 건드리지 않는다**(수정·삭제·비공개·댓글 모두 금지, `scripts/legacyGuard.mts`).
- **업로드 시각은 매번 다르게, 17:00~23:00 KST 사이.**
- **비용이 드는 것은 사장님 승인 없이 쓰지 않는다**(Gemini 무료 등급, edge-tts, Pexels, AI Horde 등 무료만).
- **비밀 키·클라이언트 JSON 파일을 절대 커밋하지 않는다.** 키는 이 PC의 `.env`(git 무시)와 GitHub 저장소 Secrets 에 있다. `.env` 는 읽지도 출력하지도 않는다(스크립트만 읽는다).
- **클로드가 자동으로 도는 작업은 Sonnet 으로**(토큰 절약). 게시·점검 스크립트 자체는 클로드를 쓰지 않는다.
- 실패는 바로 보고하고, 작업이 끝나면 이어가기 메모를 갱신한다.

## 어디에 무엇이
- 운영 브랜치: `claude/mystery-reels-automation-ymzy1t` (기본 브랜치 — 여기에 푸시하면 다음 게시부터 반영)
- 이어가기 메모(지금까지의 결정·상태): 형제 폴더 `../chat-archive/sessions/MysteryCut/<세션>/handoff.md`
  (GitHub: keun4jang/claude-chat-archive). 수익화·법무 점검 보고서도 같은 폴더.
- 쇼츠: `src/index.ts`(소재 선정·대본·게이트) → `.github/workflows/post-reel.yml` (화·목·토·일)
- 롱폼: `src/longform.ts` → `post-longform.yml` (수 = 단일 사건 심층, 토 = 테마 몰아보기)
- 화면: `src/remotion/*` (롱폼 스타일 팩 `stylePacks.ts`), 배경 사진 `src/assistants/broll.ts`, 동물 그림 `src/assistants/animalArt.ts`
- 움직이는 만화 쇼츠(1/1 사장님 결정: 모든 쇼츠를 만화로, 설계 실패한 날만 사진): `src/assistants/toon.ts`(Gemini 가 문장마다 장면 설계) → `src/lib/toonSpec.ts`(고를 수 있는 목록) → `src/remotion/Toon.tsx`(코드로 그림, 그림 AI 안 씀). 큰 장소는 `ToonHall.tsx`(실내)·`ToonCity.tsx`(광장·하늘·공항·국경), 군중·폭발·비는 `ToonFx.tsx`, 컷 크기·카메라 규칙은 `toonSpec.ts` 의 `directShots`. 한 컷 시험 `npx tsx scripts/toonLab.mts`. 미리보기 `npx tsx scripts/toonPreview.mts <폴더>`. 사진으로 돌리려면 환경변수 `TOON=0`. 만화 편은 렌더가 길다(약 15~25분).
- 유튜브 카드뉴스(1/2 사장님 지시 '항상 올라가게'): 쇼츠가 성공하면 `run-post.ps1` 이 `scripts/cardAuto.mts <로그>` 를 불러 그 대본으로 카드 7~9장을 만들고(`cardNews.mts`) 다음 날 17~23시로 유튜브 '게시물'에 예약한다(`cardPost.mts`, ego lite 브라우저 — 게시물 API 는 협력사 전용). 이 브라우저는 여러 채널이 함께 쓰므로 미스터리컷으로 바꿨다가 원래 채널로 되돌린다. 결과물 `../logs/cards/<로그 이름>/`, 상태 줄 `cards 성공/실패`. 화면 시험(게시 안 함): `npx tsx scripts/cardPost.mts <폴더> --check`. 끄기: `CARD_NEWS=0`. 카드 글을 고치려면 `cards.json` 을 고치고 `cardNews.mts` 를 다시 실행.
- 안전 게이트 회귀 검사: `npx tsx scripts/testSafetyGates.mts` (네트워크 불필요)
- 주간 리포트: `ypp-report.yml`(수익창출 조건 — 결과가 `data/reports/ypp-latest.md` 로 저장됨), `stats-report.yml`(조회·구조 점검)

## 확인 명령
```
npm ci
npm run typecheck
npx tsx scripts/testSafetyGates.mts
```
## PC 자동화 (scripts/pc, 작업 스케줄러 `MysteryCut ...`)
- `MysteryCut 쇼츠 게시` 화·목·토·일 16:50, `MysteryCut 롱폼 게시` 수·토 16:52 → `run-post.ps1 -Kind reel|longform`(17~23시 무작위 시각까지 기다렸다 게시, 22:30 이후면 건너뜀)
- `MysteryCut 정기 점검` 월·수·금 09:41 → `run-maint.ps1`(유튜브 로그인 점검, 월요일엔 인스타 토큰 갱신 + 주간 리포트)
- `MysteryCut 주간 점검 요약(Sonnet)` **사용 안 함**(12/14 사장님 지시: 토큰 절약 — 다시 켜기 전 사장님 승인 필요) → `run-weekly-check.ps1`(읽기만, 결과 `../logs/weekly-check.md`)
- `MysteryCut 상태판` 1시간마다 → `status-board.ps1`(클로드 안 씀, 읽기만): 바탕 화면에 `미스터리컷 상태 (정상).txt` 또는 `미스터리컷 확인 필요.txt`(게시 실패·쇼츠 3일/롱폼 5일 넘게 없음)를 적어 둔다.
- **클로드 결제가 끊긴 기간(12/6 사장님 지시)**: 게시·정기 점검은 클로드 없이 계속 돈다(PC 자동 로그인·절전 없음 확인). 멈추는 것은 주간 점검 요약(Sonnet)과 클로드가 손으로 하던 일(쇼츠 '관련 동영상' 지정, 시험 판정, 개선)뿐. 새 계정으로 돌아오면 이 PC에서 로그인 후 "미스터리컷 시작" — 전역 지침·메모리·훅은 PC에 있어 계정과 무관하다. 그때 밀린 일: 바탕 화면 상태 파일과 `last-status.txt` 로 빈 기간 점검, 그동안 올라간 수요일 롱폼의 시드 쇼츠에 관련 동영상 지정.
- `MysteryCut 롱폼 보충` 목 16:53 → `run-post.ps1 -Kind longform -CatchUp`(수요일 롱폼이 빠졌을 때만). `MysteryCut 부팅 복구` 로그온 3분 뒤 → `on-boot.ps1`(게시 시간 중 재부팅되면 오늘 게시를 다시 시작; 예약 실행은 오늘 같은 종류가 이미 성공했으면 알아서 빠짐).
- **바탕 화면 '미스터리 컷' 프로그램**(12/16 사장님 지시, `scripts/pc/control-panel.ps1`, 클로드 안 씀): 자동 게시 켜기/끄기, 쇼츠·롱폼 따로 켜기와 요일 설정(작업 스케줄러 트리거를 바꿈), 지금 올리기(17~22시만), 기록 보기. 사장님이 여기서 바꾼 요일·켜짐 상태가 기준이다 — 클로드가 마음대로 되돌리지 않는다.
- 결과 한 줄 기록: `../logs/last-status.txt`, 실행별 로그: `../logs/*.log`
- 시험 제작(게시 안 함): `powershell -ExecutionPolicy Bypass -File scripts/pc/run-post.ps1 -Kind reel -DryRun -NoWait`
- GitHub 로 되돌리려면: 작업 스케줄러 3개를 '사용 안 함'으로 바꾸고 `gh workflow enable post-reel.yml post-longform.yml ypp-report.yml check-youtube-auth.yml refresh-token.yml health-check.yml`. **둘 다 켜 두면 같은 날 두 번 게시된다.**
- 수동 워크플로(set-title, set-thumbnail, stats-report 등)와 `dry_run` 은 GitHub Actions 에서 그대로 쓸 수 있다.
