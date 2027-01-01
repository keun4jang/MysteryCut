# 미스터리 컷 조종판(12/16 사장님 지시: 클로드 없이 바탕 화면에서 켜고 끄고 설정하는 프로그램).
# 클로드를 쓰지 않는다. 작업 스케줄러의 'MysteryCut ...' 작업을 켜고/끄고, 게시 요일을 바꾸고, 상태를 보여 준다.
# 바탕 화면 '미스터리 컷' 바로 가기가 이 파일을 연다.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$logDir = Join-Path (Split-Path $repo -Parent) 'logs'
$statusFile = Join-Path $logDir 'last-status.txt'
$runPost = Join-Path $PSScriptRoot 'run-post.ps1'

# 켜기/끄기 대상(동기화·상태판은 늘 켜 둔다)
$T = [ordered]@{
  reel     = 'MysteryCut 쇼츠 게시'
  longform = 'MysteryCut 롱폼 게시'
  catchup  = 'MysteryCut 롱폼 보충'
  maint    = 'MysteryCut 정기 점검'
  boot     = 'MysteryCut 부팅 복구'
}
$dayNames = '일', '월', '화', '수', '목', '금', '토'
$dayEnum = 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
$font = New-Object System.Drawing.Font('맑은 고딕', 11)
$bold = New-Object System.Drawing.Font('맑은 고딕', 13, [System.Drawing.FontStyle]::Bold)

function Get-Task([string]$name) { Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue }
function Is-On([string]$name) { $t = Get-Task $name; return ($t -and $t.State -ne 'Disabled') }
function Set-On([string]$name, [bool]$on) {
  if (-not (Get-Task $name)) { return }
  if ($on) { Enable-ScheduledTask -TaskName $name | Out-Null } else { Disable-ScheduledTask -TaskName $name | Out-Null }
}
function Get-Days([string]$name) {
  $t = Get-Task $name; if (-not $t) { return 0 }
  return [int]($t.Triggers | Select-Object -First 1).DaysOfWeek
}
function Set-Days([string]$name, [int]$mask) {
  $t = Get-Task $name; if (-not $t) { return }
  $start = [datetime]::Parse(($t.Triggers | Select-Object -First 1).StartBoundary)
  $days = @(); for ($i = 0; $i -lt 7; $i++) { if ($mask -band [int][Math]::Pow(2, $i)) { $days += $dayEnum[$i] } }
  $tr = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $start.ToString('HH:mm')
  Set-ScheduledTask -TaskName $name -Trigger $tr | Out-Null
}
function Is-Posting { [bool](Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'run-post\.ps1' }) }

$form = New-Object System.Windows.Forms.Form
$form.Text = '미스터리 컷'
$form.Size = New-Object System.Drawing.Size(760, 720)
$form.StartPosition = 'CenterScreen'
$form.Font = $font
$form.FormBorderStyle = 'FixedSingle'
$form.MaximizeBox = $false

function Add-Label($text, $x, $y, $w = 700, $f = $font) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = $text; $l.Location = New-Object System.Drawing.Point($x, $y); $l.Size = New-Object System.Drawing.Size($w, 28); $l.Font = $f
  $form.Controls.Add($l); return $l
}
function Add-Button($text, $x, $y, $w, $onClick) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $text; $b.Location = New-Object System.Drawing.Point($x, $y); $b.Size = New-Object System.Drawing.Size($w, 38)
  $b.Add_Click($onClick); $form.Controls.Add($b); return $b
}

# ── 1. 전체 켜기/끄기 ──
$lblState = Add-Label '' 20 15 700 $bold
Add-Button '자동 게시 켜기' 20 50 220 {
  foreach ($n in $T.Values) { Set-On $n $true }
  Refresh-All; [System.Windows.Forms.MessageBox]::Show('자동 게시를 켰습니다. 정해 둔 요일 17~23시에 올라갑니다.', '미스터리 컷') | Out-Null
} | Out-Null
Add-Button '자동 게시 끄기' 260 50 220 {
  $r = [System.Windows.Forms.MessageBox]::Show("자동 게시를 모두 끕니다.`n(이미 만들고 있는 영상은 그대로 끝까지 올라갑니다)`n끌까요?", '미스터리 컷', 'YesNo')
  if ($r -eq 'Yes') { foreach ($n in $T.Values) { Set-On $n $false }; Refresh-All }
} | Out-Null
Add-Button '새로 고침' 500 50 220 { Refresh-All } | Out-Null

# ── 2. 쇼츠·롱폼 따로 켜기 + 요일 ──
Add-Label '게시 설정 (체크하고 [설정 저장]을 누르세요)' 20 105 700 $bold | Out-Null
$chkReel = New-Object System.Windows.Forms.CheckBox; $chkReel.Text = '쇼츠 올리기'; $chkReel.Location = New-Object System.Drawing.Point(20, 140); $chkReel.Size = New-Object System.Drawing.Size(150, 28); $form.Controls.Add($chkReel)
$chkLong = New-Object System.Windows.Forms.CheckBox; $chkLong.Text = '롱폼 올리기'; $chkLong.Location = New-Object System.Drawing.Point(20, 180); $chkLong.Size = New-Object System.Drawing.Size(150, 28); $form.Controls.Add($chkLong)
$reelDays = @(); $longDays = @()
for ($i = 0; $i -lt 7; $i++) {
  $c = New-Object System.Windows.Forms.CheckBox; $c.Text = $dayNames[$i]; $c.Location = New-Object System.Drawing.Point((180 + $i * 60), 140); $c.Size = New-Object System.Drawing.Size(55, 28); $form.Controls.Add($c); $reelDays += $c
  $d = New-Object System.Windows.Forms.CheckBox; $d.Text = $dayNames[$i]; $d.Location = New-Object System.Drawing.Point((180 + $i * 60), 180); $d.Size = New-Object System.Drawing.Size(55, 28); $form.Controls.Add($d); $longDays += $d
}
Add-Label '※ 롱폼은 수요일 = 한 사건 깊게, 다른 요일 = 몰아보기 (수요일이 빠지면 목요일 보충)' 20 215 720 | Out-Null
Add-Button '설정 저장' 20 250 220 {
  $m1 = 0; $m2 = 0
  for ($i = 0; $i -lt 7; $i++) { if ($reelDays[$i].Checked) { $m1 += [int][Math]::Pow(2, $i) }; if ($longDays[$i].Checked) { $m2 += [int][Math]::Pow(2, $i) } }
  if (($chkReel.Checked -and $m1 -eq 0) -or ($chkLong.Checked -and $m2 -eq 0)) { [System.Windows.Forms.MessageBox]::Show('올리기를 켠 쪽은 요일을 하루 이상 골라 주세요.', '미스터리 컷') | Out-Null; return }
  if ($m1) { Set-Days $T.reel $m1 }
  if ($m2) { Set-Days $T.longform $m2 }
  Set-On $T.reel $chkReel.Checked
  Set-On $T.longform $chkLong.Checked
  Set-On $T.catchup ($chkLong.Checked -and ($m2 -band 8))   # 수요일 롱폼이 있을 때만 목요일 보충
  $any = $chkReel.Checked -or $chkLong.Checked
  Set-On $T.maint $any; Set-On $T.boot $any
  Refresh-All; [System.Windows.Forms.MessageBox]::Show('저장했습니다.', '미스터리 컷') | Out-Null
} | Out-Null

# ── 3. 지금 바로 ──
Add-Label '지금 바로 (17:00~22:00 사이에만)' 20 305 700 $bold | Out-Null
function Start-Now([string]$kind, [string]$what) {
  $k = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'Korea Standard Time')
  $m = $k.Hour * 60 + $k.Minute
  if ($m -lt 17 * 60 -or $m -gt 22 * 60) { [System.Windows.Forms.MessageBox]::Show('업로드는 17:00~23:00 사이에만 합니다. 17:00~22:00 사이에 눌러 주세요.', '미스터리 컷') | Out-Null; return }
  if (Is-Posting) { [System.Windows.Forms.MessageBox]::Show('지금 다른 영상을 만들고 있습니다. 끝난 뒤에 눌러 주세요.', '미스터리 컷') | Out-Null; return }
  $r = [System.Windows.Forms.MessageBox]::Show("$what 1편을 지금 만들어 유튜브·인스타에 올립니다(30분~1시간).`n올릴까요?", '미스터리 컷', 'YesNo')
  if ($r -ne 'Yes') { return }
  Start-Process powershell.exe -ArgumentList "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$runPost`" -Kind $kind -NoWait" -WorkingDirectory $repo -WindowStyle Hidden
  [System.Windows.Forms.MessageBox]::Show('시작했습니다. 결과는 아래 "최근 기록"에 나옵니다.', '미스터리 컷') | Out-Null
}
Add-Button '쇼츠 지금 올리기' 20 340 220 { Start-Now 'reel' '쇼츠' } | Out-Null
Add-Button '롱폼 지금 올리기' 260 340 220 { Start-Now 'longform' '롱폼' } | Out-Null
Add-Button '기록 폴더 열기' 500 340 220 { Start-Process explorer.exe $logDir } | Out-Null
Add-Button '유튜브 스튜디오 열기' 500 385 220 { Start-Process 'https://studio.youtube.com' } | Out-Null

# ── 4. 상태 ──
$lblNext = Add-Label '' 20 390 470
$lblNext.Size = New-Object System.Drawing.Size(470, 60)
Add-Label '최근 기록' 20 455 700 $bold | Out-Null
$box = New-Object System.Windows.Forms.TextBox
$box.Multiline = $true; $box.ReadOnly = $true; $box.ScrollBars = 'Vertical'
$box.Location = New-Object System.Drawing.Point(20, 490); $box.Size = New-Object System.Drawing.Size(700, 170)
$box.Font = New-Object System.Drawing.Font('맑은 고딕', 10)
$form.Controls.Add($box)

function Refresh-All {
  $rOn = Is-On $T.reel; $lOn = Is-On $T.longform
  $posting = Is-Posting
  $lblState.Text = if (-not $rOn -and -not $lOn) { '● 자동 게시: 꺼짐' } else { '● 자동 게시: 켜짐' + $(if ($posting) { '  (지금 영상 만드는 중)' } else { '' }) }
  $lblState.ForeColor = if (-not $rOn -and -not $lOn) { [System.Drawing.Color]::Gray } else { [System.Drawing.Color]::Green }
  $chkReel.Checked = $rOn; $chkLong.Checked = $lOn
  $m1 = Get-Days $T.reel; $m2 = Get-Days $T.longform
  for ($i = 0; $i -lt 7; $i++) { $p = [int][Math]::Pow(2, $i); $reelDays[$i].Checked = [bool]($m1 -band $p); $longDays[$i].Checked = [bool]($m2 -band $p) }
  $next = @()
  foreach ($pair in @(@($T.reel, '쇼츠'), @($T.longform, '롱폼'))) {
    $t = Get-Task $pair[0]
    if ($t -and $t.State -ne 'Disabled') { $n = ($t | Get-ScheduledTaskInfo).NextRunTime; if ($n) { $next += "다음 $($pair[1]): $($n.ToString('M월 d일(ddd)')) 17~23시 사이" } }
  }
  $lblNext.Text = if ($next) { $next -join "`r`n" } else { '예정된 게시 없음' }
  $lines = @(); if (Test-Path $statusFile) { $lines = @(Get-Content $statusFile -Encoding UTF8 -Tail 15) }
  [array]::Reverse($lines)
  $box.Text = ($lines | ForEach-Object { $_ -replace ' \(\S+\.(log|md)\)$', '' -replace ' reel ', ' 쇼츠 ' -replace ' longform(-\w+)? ', ' 롱폼 ' -replace ' maint ', ' 정기점검 ' -replace ' cards ', ' 카드뉴스 ' -replace ' weekly-check ', ' 점검요약 ' }) -join "`r`n"
}

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 60000
$timer.Add_Tick({ Refresh-All })
$timer.Start()
$form.Add_Shown({ Refresh-All })
[void]$form.ShowDialog()
