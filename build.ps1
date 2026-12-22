# 梦游者 单文件构建脚本
# 用法：powershell -File build.ps1  （输出 梦游者.html 到项目根目录）
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

# 1) 语料（按门类分组：键 = 文件名，供 App 内"语料门类"开关使用）
$baseFiles = Get-ChildItem (Join-Path $root '语料\基础\*.txt') | Sort-Object Name | Where-Object {
  $n = $_.BaseName
  $n -notlike '*.cleaned' -and $n -notlike '*原始备份*' -and $n -notlike '*清洗报告*'
}
$map = @{}
$baseTexts = @()
foreach ($f in $baseFiles) {
  $txt = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
  $map[$f.BaseName] = $txt
  $baseTexts += $txt
}
$mapJson = $map | ConvertTo-Json -Compress
$baseText = $baseTexts -join "`n"

# 2) 源码
$css = [IO.File]::ReadAllText((Join-Path $root 'src\css\style.css'), [Text.Encoding]::UTF8)

# 2.4) 版本号以 bridge.js 为准（HTML 里不要硬编码）
$appVersion = [regex]::Match([IO.File]::ReadAllText((Join-Path $root 'src\js\bridge.js'), [Text.Encoding]::UTF8), "const APP_VERSION = '([^']+)'").Groups[1].Value
if (-not $appVersion) { throw 'APP_VERSION not found in bridge.js' }
$html = [IO.File]::ReadAllText((Join-Path $root 'src\index.html'), [Text.Encoding]::UTF8).Replace('__APP_VERSION__', $appVersion)
$jsParts = @(
  [IO.File]::ReadAllText((Join-Path $root 'src\js\corpus.js'), [Text.Encoding]::UTF8),
  [IO.File]::ReadAllText((Join-Path $root 'src\js\engine.js'), [Text.Encoding]::UTF8),
  [IO.File]::ReadAllText((Join-Path $root 'src\js\bridge.js'), [Text.Encoding]::UTF8),
  [IO.File]::ReadAllText((Join-Path $root 'src\js\app.js'), [Text.Encoding]::UTF8)
)
$js = $jsParts -join "`n"
# 2.5) 角色 k 的初始个人语料（语料/个人/*.txt，git 忽略；无文件则为空）
$kSeed = ''
$kPersonalDir = Join-Path $root '语料\个人'
if (Test-Path $kPersonalDir) {
  $kParts = @()
  Get-ChildItem (Join-Path $kPersonalDir '*.txt') | Sort-Object Name | ForEach-Object {
    $kParts += [IO.File]::ReadAllText($_.FullName, [Text.Encoding]::UTF8)
  }
  $kSeed = $kParts -join "`n"
}
$kSeedJson = $kSeed | ConvertTo-Json -Compress

$js = $js.Replace('__BASE_CORPUS_MAP__', $mapJson).Replace('"__PERSONAL_SEED__"', '""').Replace('"__K_PERSONAL_SEED__"', $kSeedJson)

# 3) 语法检查
$tmpJs = Join-Path $env:TEMP ("mengyouzhe_" + [guid]::NewGuid().ToString('N') + ".js")
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($tmpJs, $js, $utf8)
node --check $tmpJs
if ($LASTEXITCODE -ne 0) { Remove-Item $tmpJs -Force; throw "JS 语法检查失败" }
Remove-Item $tmpJs -Force

# 4) 合成单文件
$html = $html.Replace('<!--__CSS__-->', '<style>' + $css + '</style>').Replace('<!--__JS__-->', '<script>' + $js + '</script>')
$out = Join-Path $root '梦游者.html'
[IO.File]::WriteAllText($out, $html, $utf8)

# 5) 报告
$hash = (Get-FileHash $out -Algorithm SHA256).Hash
Write-Host ("构建完成: " + $out)
Write-Host ("大小: " + (Get-Item $out).Length + " 字节")
Write-Host ("SHA256: " + $hash)
Write-Host ("基础语料: " + $baseText.Length + " 字符")
Write-Host ("k 个人语料种子: " + $kSeed.Length + " 字符")
Write-Host ("版本: v" + $appVersion)
