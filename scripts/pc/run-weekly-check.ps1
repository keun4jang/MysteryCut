# 주간 점검 요약(월요일 아침) — 클로드 Sonnet 이 한 번만 읽고 짧게 정리한다(토큰 절약: 도구 없이 1회 응답).
# 입력: 최근 실행 결과(last-status.txt) + 수익창출 리포트(ypp-latest.md) + 실패한 실행의 로그 끝부분.
# 출력: ../logs/weekly-check.md (폴더에서 클로드를 켜면 자동으로 보여 준다). 아무것도 고치지 않는다.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$OutputEncoding = [Text.Encoding]::UTF8

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
$status = Join-Path $logDir 'last-status.txt'
$out = Join-Path $logDir 'weekly-check.md'

$parts = @()
$parts += "## 최근 PC 자동 실행 결과(last-status.txt, 최근 25줄)"
if (Test-Path $status) { $parts += Get-Content $status -Encoding UTF8 -Tail 25 } else { $parts += '(기록 없음)' }
$parts += "`n## 수익창출 준비 리포트(data/reports/ypp-latest.md)"
$parts += Get-Content (Join-Path $repo 'data\reports\ypp-latest.md') -Encoding UTF8
if (Test-Path $status) {
  $failed = Get-Content $status -Encoding UTF8 -Tail 25 | Where-Object { $_ -match '실패' } | Select-Object -Last 2
  foreach ($f in $failed) {
    if ($f -match '\(([^)]+\.log)\)') {
      $p = Join-Path $logDir $Matches[1]
      if (Test-Path $p) { $parts += "`n## 실패 로그 끝부분: $($Matches[1])"; $parts += Get-Content $p -Encoding UTF8 -Tail 40 }
    }
  }
}

$prompt = @'
너는 유튜브·인스타 자동 게시 시스템 미스터리 컷의 주간 점검 담당이다. 아래 자료만 보고(도구 사용·추측 금지, 숫자를 지어내지 말 것)
개발자가 아닌 사장님이 읽을 한국어 요약을 12줄 이내로 써라. 순서: ① 지난주 자동 실행에 실패·건너뜀이 있었는지(있으면 맨 먼저, 날짜와 함께)
② 구독자·공개 롱폼 시청시간과 지난 리포트 대비 눈에 띄는 점 ③ 잘된 영상 1개 ④ 사장님이 정하거나 확인할 것 1~3개.
자료에 없는 것은 "자료 없음"이라고 써라.
'@

Set-Location $logDir
# 지시문도 표준입력으로 넘긴다(윈도우에서 여러 줄·따옴표가 든 인자는 깨진다)
$text = $prompt + "`n`n===== 자료 =====`n" + ($parts -join "`n")
$result = $text | claude -p "표준입력 맨 위의 지시대로 자료를 요약해라." --model sonnet --max-turns 1 2>&1
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
if ($LASTEXITCODE -eq 0 -and $result) {
  Set-Content -Path $out -Encoding UTF8 -Value (@("# 주간 점검 요약 ($stamp, Sonnet)", '') + $result)
  Add-Content -Path $status -Encoding UTF8 -Value "$stamp weekly-check 성공 (weekly-check.md)"
} else {
  Add-Content -Path $status -Encoding UTF8 -Value "$stamp weekly-check 실패 - 클로드 실행 오류"
  exit 1
}
