# 상태판(12/6 사장님 지시: 클로드 결제가 끊긴 기간에도 PC 혼자 돌아가게) — 클로드를 쓰지 않는다.
# 최근 자동 실행 결과(../logs/last-status.txt)를 읽어 바탕 화면에 쉬운 말로 적어 둔다.
#   정상이면  '미스터리컷 상태 (정상).txt'
#   문제면    '미스터리컷 확인 필요.txt'   (게시 실패, 또는 게시가 며칠째 없음)
# 작업 스케줄러 'MysteryCut 상태판'이 1시간마다 돌린다. 아무것도 고치지 않고 읽기만 한다.
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
$status = Join-Path $logDir 'last-status.txt'
$desk = [Environment]::GetFolderPath('Desktop')
$okFile = Join-Path $desk '미스터리컷 상태 (정상).txt'
$warnFile = Join-Path $desk '미스터리컷 확인 필요.txt'

$lines = @()
if (Test-Path $status) { $lines = @(Get-Content $status -Encoding UTF8 | Where-Object { $_.Trim() }) }
$now = Get-Date
$problems = @()

function LastOk([string]$kind) {
  $hit = $lines | Where-Object { $_ -match "^\d{4}-\d\d-\d\d \d\d:\d\d $kind(-single|-compilation)? 성공" } | Select-Object -Last 1
  if ($hit) { return [datetime]::ParseExact($hit.Substring(0, 16), 'yyyy-MM-dd HH:mm', $null) }
  return $null
}
$reelOk = LastOk 'reel'
$longOk = LastOk 'longform'
# 쇼츠는 화·목·토·일(최대 2일 간격), 롱폼은 수·토(최대 4일 간격) — 여유를 하루 더 둔다
# 미스터리 컷 프로그램에서 꺼 둔 게시는 '안 올라감'으로 치지 않는다(12/16)
$reelOn = (Get-ScheduledTask -TaskName 'MysteryCut 쇼츠 게시' -ErrorAction SilentlyContinue).State -notin @('Disabled', $null)
$longOn = (Get-ScheduledTask -TaskName 'MysteryCut 롱폼 게시' -ErrorAction SilentlyContinue).State -notin @('Disabled', $null)
$off = -not $reelOn -and -not $longOn
if ($reelOn -and (-not $reelOk -or ($now - $reelOk).TotalDays -gt 3.5)) { $problems += "쇼츠가 3일 넘게 올라가지 않았습니다(마지막 성공: $(if ($reelOk) { $reelOk.ToString('M월 d일 HH:mm') } else { '기록 없음' }))." }
if ($longOn -and (-not $longOk -or ($now - $longOk).TotalDays -gt 5.5)) { $problems += "롱폼이 5일 넘게 올라가지 않았습니다(마지막 성공: $(if ($longOk) { $longOk.ToString('M월 d일 HH:mm') } else { '기록 없음' }))." }
# 가장 최근 게시·점검 실행이 실패였으면 알린다(주간 요약은 클로드가 없으면 실패하는 게 정상이라 뺀다)
foreach ($kind in 'reel', 'longform', 'maint', 'cards') {
  $last = $lines | Where-Object { $_ -match "^\d{4}-\d\d-\d\d \d\d:\d\d $kind " } | Select-Object -Last 1
  if ($last -and $last -match '실패') { $problems += "가장 최근 실행이 실패했습니다: $last" }
}
if ($off) { $problems = @() }

$name = @{ reel = '쇼츠'; longform = '롱폼'; maint = '정기 점검' }
$body = @()
$body += "미스터리컷 자동 게시 상태  (확인 시각: $($now.ToString('yyyy-MM-dd HH:mm')))"
$body += ''
if ($problems.Count) {
  $body += '[확인이 필요합니다]'
  $body += $problems | ForEach-Object { " - $_" }
  $body += ''
  $body += '해 볼 것:'
  $body += ' 1. PC가 켜져 있고 인터넷이 되는지 봅니다. 게시일(쇼츠 화·목·토·일, 롱폼 수·토) 17~23시에는 PC가 켜져 있어야 합니다.'
  $body += ' 2. 하루 이틀 뒤에도 이 파일이 남아 있으면, 클로드를 켜고 "미스터리컷 시작"이라고 말합니다(새 계정이어도 됩니다).'
  $body += ' 3. 클로드를 쓸 수 없는 기간이면 그대로 두어도 됩니다. 문제가 풀리면 다음 게시일에 다시 올라갑니다.'
} elseif ($off) {
  $body += '[꺼짐] 바탕 화면 "미스터리 컷" 프로그램에서 자동 게시를 꺼 두었습니다. 다시 올리려면 그 프로그램에서 [켜기]를 누릅니다.'
} else {
  $body += '[정상] 켜 둔 게시가 예정대로 올라가고 있습니다.'
}
$body += ''
$body += '최근 실행 기록:'
$body += $lines | Select-Object -Last 12 | ForEach-Object { "  $_" }
$body += ''
$body += '참고: 게시는 이 PC의 작업 스케줄러가 하며 클로드 결제와 상관없이 계속 돕니다.'
$body += '      클로드를 쓰는 자동 작업은 없습니다(점검 요약은 12/14 사장님 지시로 끔).'
$body += '      자세한 기록: ' + $logDir

if ($problems.Count) {
  Set-Content -Path $warnFile -Value $body -Encoding UTF8
  if (Test-Path $okFile) { Remove-Item $okFile -Force -Confirm:$false }
} else {
  Set-Content -Path $okFile -Value $body -Encoding UTF8
  if (Test-Path $warnFile) { Remove-Item $warnFile -Force -Confirm:$false }
}
