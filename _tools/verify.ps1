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
Write-Host 'ALL CHECKS PASSED'