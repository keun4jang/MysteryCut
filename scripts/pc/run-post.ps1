# 이 PC에서 쇼츠·롱폼을 만들고 게시한다(GitHub Actions 의 post-reel.yml / post-longform.yml 과 같은 일).
# 작업 스케줄러가 부른다. 손으로 시험할 때:
#   powershell -ExecutionPolicy Bypass -File scripts\pc\run-post.ps1 -Kind reel -DryRun -NoWait
#
# 비밀 키는 저장소 폴더의 .env 에서 dotenv 가 읽는다(이 스크립트는 값을 출력하지 않는다).
# 클로드 토큰은 쓰지 않는다(대본은 Gemini 무료).
param(
  [Parameter(Mandatory = $true)][ValidateSet('reel', 'longform')][string]$Kind,
  [switch]$DryRun,   # 게시 없이 영상만 만든다
  [switch]$NoWait,   # 무작위 게시 시각을 기다리지 않고 바로 실행
  # 롱폼 형식: auto(요일 기준) / single(단일 사건) / compilation(테마 몰아보기).
  # 12/10: PC가 꺼져 빠진 수요일 롱폼을 다른 날 손으로 다시 올릴 때 -Mode single 로 쓴다.
  [ValidateSet('auto', 'single', 'compilation')][string]$Mode = 'auto',
  [switch]$CatchUp   # (목요일 롱폼 보충) 어제 수요일 롱폼이 성공하지 못했을 때만 수요일 형식으로 게시(12/10: 12/9 업데이트 재시작으로 PC가 꺼져 롱폼을 놓침)
)
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8
$env:PYTHONIOENCODING = 'utf-8'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$kst = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
$tag = if ($DryRun) { "$Kind-dryrun" } else { $Kind }
if ($Kind -eq 'longform' -and $Mode -ne 'auto') { $tag = "$tag-$Mode" }
$log = Join-Path $logDir ("{0}-{1}.log" -f $kst.ToString('yyyyMMdd-HHmm'), $tag)
$status = Join-Path $logDir 'last-status.txt'
function Say([string]$m) {
  $line = "[{0}] {1}" -f (Get-Date -Format 'HH:mm:ss'), $m
  Write-Output $line
  Add-Content -Path $log -Value $line -Encoding UTF8
}
function Finish([string]$result, [int]$code) {
  Say "결과: $result"
  Add-Content -Path $status -Encoding UTF8 -Value ("{0} {1} {2} ({3})" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $tag, $result, (Split-Path $log -Leaf))
  exit $code
}

Set-Location $repo
Say "시작: $tag (저장소 $repo)"
if (-not (Test-Path (Join-Path $repo '.env'))) { Finish '실패 - .env 파일(비밀 키)이 없음' 2 }

# 목요일 보충: 어제(수)나 오늘 이미 롱폼이 성공했으면(손으로 -Mode single 로 올린 것 포함) 조용히 끝낸다(상태 기록 안 남김).
# 손으로 올리는 중일 수도 있어 게시 줄(뮤텍스)을 잡은 뒤에 한 번 더 본다.
$lfMode = $Mode
function LongformDoneRecently {
  if (-not (Test-Path $status)) { return $false }
  $k = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
  $days = ($k.AddDays(-1).ToString('yyyy-MM-dd'), $k.ToString('yyyy-MM-dd')) -join '|'
  return [bool](Select-String -Path $status -Encoding UTF8 -Pattern "^($days) \d\d:\d\d longform(-single|-compilation)? 성공" -Quiet)
}
# 예약 실행(자동)은 오늘 같은 종류가 이미 성공했으면 조용히 끝낸다 — 재부팅 뒤 '부팅 복구'·밀린 예약이 겹쳐 떠도 두 번 올라가지 않게(12/16)
function DoneToday {
  if (-not (Test-Path $status)) { return $false }
  $k = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
  return [bool](Select-String -Path $status -Encoding UTF8 -Pattern "^$($k.ToString('yyyy-MM-dd')) \d\d:\d\d $Kind(-single|-compilation)? 성공" -Quiet)
}
$auto = -not $NoWait -and -not $DryRun -and -not $CatchUp
if ($auto -and (DoneToday)) { Say "건너뜀 - 오늘 $Kind 는 이미 게시됨"; exit 0 }
if ($CatchUp) {
  $yday = $kst.AddDays(-1).ToString('yyyy-MM-dd')
  if (LongformDoneRecently) { Say "보충 불필요 - 어제·오늘 롱폼이 이미 게시됨"; exit 0 }
  Say "어제($yday) 롱폼이 게시되지 않아 오늘 보충 게시합니다"
  $cfg = Join-Path $repo 'data\longformConfig.json'
  $lfMode = 'single'
  if (Test-Path $cfg) { try { if ((Get-Content $cfg -Raw -Encoding UTF8 | ConvertFrom-Json).wedMode -eq 'compilation') { $lfMode = 'compilation' } } catch {} }
}

# ── 게시 시각 맞추기: 17:00~23:00 KST 사이 매번 다른 시각 ──────────────────────
# 쇼츠 17:00~22:45 시작(토요일은 롱폼과 겹치지 않게 ~18:30), 롱폼 17:00~21:20(토요일 19:00~).
if (-not $NoWait -and -not $DryRun) {
  $sat = $kst.DayOfWeek -eq 'Saturday'
  if ($Kind -eq 'reel') { $lo = 17 * 60; $hi = if ($sat) { 18 * 60 + 30 } else { 22 * 60 + 45 } }
  else { $lo = if ($sat) { 19 * 60 } else { 17 * 60 }; $hi = 21 * 60 + 20 }
  $nowMin = $kst.Hour * 60 + $kst.Minute
  if ($nowMin -gt 22 * 60 + 30) { Finish '건너뜀 - 22:30 KST 가 지나 오늘은 게시하지 않음(17~23시 규칙)' 0 }
  $from = [Math]::Max($lo, $nowMin)
  $target = if ($from -ge $hi) { $nowMin } else { Get-Random -Minimum $from -Maximum ($hi + 1) }
  $wait = ($target - $nowMin) * 60
  if ($wait -gt 0) {
    Say ("목표 시작 {0:00}:{1:00} KST - {2}분 대기" -f [Math]::Floor($target / 60), ($target % 60), [Math]::Floor($wait / 60))
    Start-Sleep -Seconds $wait
  }
}

# ── 쇼츠·롱폼이 동시에 돌지 않게 한 줄로 세운다(중복 게시·이력 충돌 방지) ──────────
$mutex = New-Object System.Threading.Mutex($false, 'Global\MysteryCutPublish')
if (-not $mutex.WaitOne([TimeSpan]::FromHours(5))) { Finish '실패 - 다른 게시 작업이 5시간 넘게 끝나지 않음' 3 }
try {
  if ($CatchUp -and (LongformDoneRecently)) { Say "보충 불필요 - 기다리는 동안 롱폼이 게시됨"; exit 0 }
  if ($auto -and (DoneToday)) { Say "건너뜀 - 기다리는 동안 오늘 $Kind 가 게시됨"; exit 0 }
  # 앞 게시 작업을 기다리느라 늦어졌으면 23시를 넘겨 올라가지 않게 건너뛴다(12/12: 롱폼이 앞 작업 뒤에 21:46 시작해 23:20 게시)
  if (-not $NoWait -and -not $DryRun) {
    $k2 = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
    $limit = if ($Kind -eq 'longform') { 21 * 60 + 20 } else { 22 * 60 }
    if ($k2.Hour * 60 + $k2.Minute -gt $limit) { Finish ("건너뜀 - 앞 게시 작업을 기다리다 {0:HH:mm} 이 되어 23시 안에 못 끝냄" -f $k2) 0 }
  }
  # GitHub 의 코드·게시 이력을 먼저 받는다(이력은 GitHub 가 기준)
  git fetch -q origin 2>&1 | Out-Null
  if (-not (git status --porcelain)) { git pull -q --ff-only 2>&1 | Out-Null } else { Say '주의: 저장하지 않은 변경이 있어 pull 을 건너뜀' }
  if (-not (Test-Path (Join-Path $repo 'node_modules'))) { Say 'npm ci...'; npm ci 2>&1 | Out-Null }

  # 워크플로가 주던 값들(비밀 아님)
  $env:GITHUB_REPOSITORY = 'keun4jang/MysteryCut'
  $env:GITHUB_TOKEN = (gh auth token 2>$null)   # 인스타 업로드용 임시 공개 호스팅(GitHub 릴리스)
  if (-not $env:YT_PRIVACY) { $env:YT_PRIVACY = 'public' }
  # 12/4 판정: 동물 그림 시험 종료(끔) — 동물 그림 쇼츠 11편 조회 중앙값 311회 vs 직전 사진 쇼츠 18편 855회. 다시 켜려면 아래 줄의 주석(#)을 지운다
  # if ($Kind -eq 'reel') { $env:ANIMAL_ART = '1' }

  $extra = @()
  if ($DryRun) { $extra += '--no-publish' }
  # 업로드를 시작하기 전에 멈췄으면 이유와 상관없이 다른 사건으로 다시(12/8 사실 검증 탈락, 1/2 시험 '3회 재생성' 탈락 때 그날 쇼츠가 빠짐).
  # 로그에 업로드 시작 줄이 있으면 두 번 게시될 수 있어 절대 다시 돌리지 않는다.
  if ($Kind -eq 'reel') {
    $npmCmd = "npm run pipeline -- $($extra -join ' ') --seed= 2>&1"; $uploadMark = '⑥ 인스타그램 업로드'; $maxTry = 3; $lastRetry = 22 * 60
    if ($kst.DayOfWeek -eq 'Saturday') { $lastRetry = 20 * 60 + 20 }   # 토요일은 뒤에 롱폼이 기다린다
  } else {
    $npmCmd = "npm run longform -- $($extra -join ' ') --seed= --mode=$lfMode --seed-video-id= 2>&1"; $uploadMark = '유튜브 업로드...'; $maxTry = 2; $lastRetry = 21 * 60 + 20
  }
  for ($try = 1; $try -le $maxTry; $try++) {
    Say "$Kind 제작 시작 ($try 회차)"
    $out = New-Object System.Collections.Generic.List[string]
    cmd /c $npmCmd | ForEach-Object { $_; $out.Add([string]$_); Add-Content -Path $log -Value $_ -Encoding UTF8 }
    $code = $LASTEXITCODE
    if ($code -eq 0) { break }
    $uploadStarted = ($out -join "`n").Contains($uploadMark)
    $nowK = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
    if ($uploadStarted -or $try -eq $maxTry -or ($nowK.Hour * 60 + $nowK.Minute) -gt $lastRetry) { break }
    Say '업로드 전에 멈춤 - 다른 사건으로 다시 시도'
  }

  if (-not $DryRun) {
    # 게시 이력·썸네일을 GitHub 에 저장(실패해도 게시는 이미 끝난 뒤일 수 있으므로 항상 시도)
    $branch = (git branch --show-current)
    $msg = if ($Kind -eq 'reel') { 'chore: 게시 이력·썸네일·API 버전 정보 업데이트 [skip ci]' } else { 'chore: 롱폼 게시 이력 업데이트 [skip ci]' }
    npx tsx scripts/commitPostHistory.mts $branch $msg 2>&1 | ForEach-Object { $_; Add-Content -Path $log -Value $_ -Encoding UTF8 }
  }
  # 올린 쇼츠로 카드뉴스를 만들어 내일 저녁 유튜브 '게시물'로 예약(1/2 사장님 지시). 실패해도 쇼츠 결과에는 영향이 없다. 끄려면 환경변수 CARD_NEWS=0
  if ($Kind -eq 'reel' -and -not $DryRun -and $code -eq 0 -and $env:CARD_NEWS -ne '0') {
    Say '카드뉴스 만들기·예약 시작'
    cmd /c "npx tsx scripts/cardAuto.mts ""$log"" 2>&1" | ForEach-Object { $_; Add-Content -Path $log -Value $_ -Encoding UTF8 }
    $cardResult = if ($LASTEXITCODE -eq 0) { '성공' } else { '실패' }
    Add-Content -Path $status -Encoding UTF8 -Value ("{0} cards {1} ({2})" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $cardResult, (Split-Path $log -Leaf))
  }
  if ($code -eq 0) { Finish '성공' 0 } else { Finish "실패 - 종료 코드 $code (로그 확인)" $code }
}
finally { $mutex.ReleaseMutex() }
