# 부팅 복구(12/16 사장님 지시: 재부팅돼도 클로드 없이 알아서 이어 가게) — 클로드를 쓰지 않는다.
# 작업 스케줄러 'MysteryCut 부팅 복구'가 로그온 3분 뒤 부른다.
# 오늘이 게시일(작업 스케줄러에 정해 둔 요일)이고 아직 게시 시간 안인데, 그 게시가 돌고 있지 않으면 run-post 를 시작한다.
#  - 게시 도중 재부팅되면 윈도는 그 작업을 다시 돌려 주지 않는다 — 이것이 그 빈틈을 메운다.
#  - 오늘 이미 성공했거나 같은 작업이 돌고 있으면 run-post 가 알아서 빠진다(두 번 게시 안 됨).
#  - 미스터리 컷 프로그램에서 게시를 꺼 두면(작업 '사용 안 함') 아무것도 하지 않는다.
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
$log = Join-Path $logDir 'on-boot.log'
function Say([string]$m) { Add-Content -Path $log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), $m) }

$kst = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
$nowMin = $kst.Hour * 60 + $kst.Minute
# 윈도 DaysOfWeek 비트: 일=1 월=2 화=4 수=8 목=16 금=32 토=64
$bit = [int][Math]::Pow(2, [int]$kst.DayOfWeek)

$jobs = @(
  @{ Task = 'MysteryCut 쇼츠 게시'; Kind = 'reel';     Extra = '';         Limit = 22 * 60 },
  @{ Task = 'MysteryCut 롱폼 게시'; Kind = 'longform'; Extra = '';         Limit = 21 * 60 + 20 },
  @{ Task = 'MysteryCut 롱폼 보충'; Kind = 'longform'; Extra = '-CatchUp'; Limit = 21 * 60 + 20 }
)
foreach ($j in $jobs) {
  $t = Get-ScheduledTask -TaskName $j.Task -ErrorAction SilentlyContinue
  if (-not $t -or $t.State -eq 'Disabled') { continue }
  $trig = $t.Triggers | Select-Object -First 1
  if (-not $trig -or -not ($trig.DaysOfWeek -band $bit)) { continue }
  $start = [datetime]::Parse($trig.StartBoundary)
  $startMin = $start.Hour * 60 + $start.Minute
  if ($nowMin -lt $startMin -or $nowMin -gt $j.Limit) { continue }   # 아직 예약 전이면 예약이 알아서 돈다 / 너무 늦으면 23시 규칙
  $running = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.CommandLine -match 'run-post\.ps1' -and $_.CommandLine -match "-Kind $($j.Kind)" }
  if ($running) { Say "$($j.Task): 이미 돌고 있음"; continue }
  $argLine = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$(Join-Path $PSScriptRoot 'run-post.ps1')`" -Kind $($j.Kind) $($j.Extra)"
  Start-Process powershell.exe -ArgumentList $argLine -WorkingDirectory $repo -WindowStyle Hidden
  Say "$($j.Task): 재부팅으로 멈췄을 수 있어 다시 시작"
}
