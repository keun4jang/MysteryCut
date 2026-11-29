# 이 PC에서 도는 정기 점검(월·수·금 아침) — GitHub 의 check-youtube-auth / refresh-token / ypp-report 가 하던 일.
#   매번: 유튜브 로그인(토큰) 점검
#   월요일(또는 -Weekly): 인스타 토큰 갱신 + 수익창출 준비 리포트(data/reports/ypp-latest.md 를 GitHub 에 저장)
# 클로드 토큰은 쓰지 않는다.
param([switch]$Weekly)
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$kst = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
$log = Join-Path $logDir ("{0}-maint.log" -f $kst.ToString('yyyyMMdd-HHmm'))
$status = Join-Path $logDir 'last-status.txt'
$fails = @()
function Step([string]$name, [string]$cmd) {
  Add-Content -Path $log -Encoding UTF8 -Value "== $name"
  cmd /c "$cmd 2>&1" | ForEach-Object { $_; Add-Content -Path $log -Value $_ -Encoding UTF8 }
  if ($LASTEXITCODE -ne 0) { $script:fails += $name }
}

Set-Location $repo
$mutex = New-Object System.Threading.Mutex($false, 'Global\MysteryCutPublish')
[void]$mutex.WaitOne([TimeSpan]::FromHours(5))
try {
  git fetch -q origin 2>&1 | Out-Null
  if (-not (git status --porcelain)) { git pull -q --ff-only 2>&1 | Out-Null }

  Step '유튜브 로그인 점검' 'npx tsx scripts/checkYouTubeAuth.mts'
  if ($Weekly -or $kst.DayOfWeek -eq 'Monday') {
    Step '인스타 토큰 갱신' 'node scripts/pc/refreshIgToken.mjs'
    Step '수익창출 준비 리포트' 'npx tsx scripts/yppReport.mts'
    git add data/reports/ypp-latest.md 2>&1 | Out-Null
    git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) {
      git commit -q -m 'chore: 주간 수익창출 리포트 [skip ci]' 2>&1 | Out-Null
      git pull -q --rebase 2>&1 | Out-Null
      git push -q 2>&1 | Out-Null
      if ($LASTEXITCODE -ne 0) { $fails += '리포트 저장(푸시)' }
    }
  }
}
finally { $mutex.ReleaseMutex() }

$result = if ($fails.Count) { '실패 - ' + ($fails -join ', ') } else { '성공' }
Add-Content -Path $status -Encoding UTF8 -Value ("{0} maint {1} ({2})" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $result, (Split-Path $log -Leaf))
Write-Output "결과: $result"
if ($fails.Count) { exit 1 }
