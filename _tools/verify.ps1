# 一键验证：构建单文件 + 无头 Chrome 回归（唤醒->做梦->再梦替换）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '== 1) 构建单文件 =='
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'build.ps1')
if ($LASTEXITCODE -ne 0) { throw 'build failed' }

$chrome = 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) { $chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe' }
if (-not (Test-Path $chrome)) { throw 'chrome not found' }

Write-Host '== 2) 无头回归 =='
# 每次用全新 profile，避免上一次运行留下的 localStorage 污染测试
$profileDir = Join-Path $env:TEMP 'meng-verify-profile'
if (Test-Path -LiteralPath $profileDir) { Remove-Item -LiteralPath $profileDir -Recurse -Force }

$html = [IO.File]::ReadAllText((Join-Path $root '梦游者.html'), [Text.Encoding]::UTF8)
$inject = [IO.File]::ReadAllText((Join-Path $root '_tools\verify-inject.js'), [Text.Encoding]::UTF8)
$testHtml = $html.Replace('</body>', $inject + '</body>')
$testFile = Join-Path $env:TEMP 'meng-verify-test.html'
[IO.File]::WriteAllText($testFile, $testHtml, (New-Object System.Text.UTF8Encoding($false)))
$domFile = Join-Path $env:TEMP 'meng-verify-dom.html'
$url = 'file:///' + ($testFile -replace '\\', '/')
$args = @("--headless=old","--disable-gpu","--no-sandbox","--user-data-dir=$env:TEMP\meng-verify-profile","--hide-scrollbars","--window-size=430,900","--virtual-time-budget=50000","--dump-dom",$url)
$p = Start-Process -FilePath $chrome -ArgumentList $args -Wait -NoNewWindow -RedirectStandardOutput $domFile -RedirectStandardError (Join-Path $env:TEMP 'meng-verify-err.txt')
$dom = [IO.File]::ReadAllText($domFile, [Text.Encoding]::UTF8)

$w = [regex]::Match($dom, '<div id="snap-wake">(.*?)</div>').Groups[1].Value
Write-Host ("  wake  : " + $w)
if ($w -notmatch 'wake children=0') { throw 'veil should not auto-dream' }
$s1 = [regex]::Match($dom, '<div id="snap-after-first">(.*?)</div>').Groups[1].Value
$s2 = [regex]::Match($dom, '<div id="snap-after-second">(.*?)</div>').Groups[1].Value
Write-Host ("  first : " + $s1)
Write-Host ("  second: " + $s2)
if ($s1 -notmatch 'children=(\d+)') { throw 'snap after-first missing' }
if ($s2 -notmatch 'children=(\d+)') { throw 'snap after-second missing' }

$m = [regex]::Match($dom, '<div id="dream" class="dream">(.*?)</div>\s*<div class="empty-hint"', [Text.RegularExpressions.RegexOptions]::Singleline)
if (-not $m.Success) { throw 'dream block not found' }
$block = $m.Groups[1].Value
$seps = ([regex]::Matches($block, 'class="sep')).Count
if ($seps -ne 0) { throw ('unexpected sep count ' + $seps) }
$ps = [regex]::Matches($block, '<p[^>]*>(.*?)</p>')
if ($ps.Count -lt 5) { throw 'too few dream lines' }
foreach ($p in $ps) {
  $text = [regex]::Replace($p.Groups[1].Value, '<[^>]+>', '')
  if ($text.Length -lt 5) { throw 'line shorter than 5 chars' }
  if ($text -match '[，。！？；：、,.!?;:()]') { throw 'punctuation found' }
}
$i1 = [regex]::Match($dom, '<div id="snap-info">(.*?)</div>').Groups[1].Value
$i2 = [regex]::Match($dom, '<div id="snap-info2">(.*?)</div>').Groups[1].Value
$i3 = [regex]::Match($dom, '<div id="snap-info3">(.*?)</div>').Groups[1].Value
$i4 = [regex]::Match($dom, '<div id="snap-info4">(.*?)</div>').Groups[1].Value
Write-Host ("  info  : " + $i1)
Write-Host ("  info2 : " + $i2)
Write-Host ("  info3 : " + $i3)
Write-Host ("  info4 : " + $i4)
if ($i1 -notmatch 'sliders=19') { throw 'slider count != 19' }
if ($i1 -notmatch 'infobtns=19') { throw 'info button count != 19' }
if ($i1 -notmatch 'resets=26') { throw 'reset button count != 26' }
if ($i1 -notmatch 'cats=7') { throw 'category count != 7' }
if ($i1 -notmatch 'catson=7') { throw 'category default not all on' }
if ($i1 -notmatch 'order=1') { throw 'order slider value wrong' }
if ($i1 -notmatch 'speed=700') { throw 'speed slider value wrong' }
if ($i1 -notmatch 'maxWords=20') { throw 'maxWords default wrong' }
if ($i1 -notmatch 'strangeness=40') { throw 'strangeness default wrong' }
if ($i1 -notmatch 'stanza=0') { throw 'stanza default wrong' }
if ($i1 -notmatch 'ambient=50') { throw 'ambient default wrong' }
if ($i2 -notmatch 'open=True') { throw 'info sheet did not open' }
if ($i2 -notmatch 'title=') { throw 'info title missing' }
if ($i2 -notmatch 'desc=[1-9]') { throw 'info desc empty' }
if ($i2 -notmatch 'ex=[1-9]') { throw 'info example empty' }
if ($i3 -notmatch 'closed=True') { throw 'info sheet did not close' }
if ($i4 -notmatch 'catson=6') { throw 'category toggle did not switch' }
$i5 = [regex]::Match($dom, '<div id="snap-info5">(.*?)</div>').Groups[1].Value
Write-Host ("  info5 : " + $i5)
if ($i5 -notmatch 'length=130') { throw 'reset-to-default failed' }
Write-Host 'ALL CHECKS PASSED'