# 一键 release 构建：先构建单文件 -> 同步 assets -> Gradle assembleRelease（正式签名）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1) 构建单文件（确保产物最新）
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'build.ps1')
if ($LASTEXITCODE -ne 0) { throw 'build.ps1 failed' }

# 2) 同步单文件到安卓 assets
Copy-Item -LiteralPath (Join-Path $root '梦游者.html') -Destination (Join-Path $root 'MengApk\app\src\main\assets\index.html') -Force
Write-Host '[sync] assets/index.html <- 梦游者.html'

# 3) 环境
$env:JAVA_HOME = 'E:\develop\jdk\jdk-17'
$env:ANDROID_HOME = 'E:\develop\android-sdk'
$env:ANDROID_SDK_ROOT = 'E:\develop\android-sdk'
$env:GRADLE_USER_HOME = "$env:USERPROFILE\.gradle"
$env:TMP = 'C:\Temp\gradle-tmp'
New-Item -ItemType Directory -Force -Path $env:TMP | Out-Null

$gradle = Join-Path $env:USERPROFILE 'Android\gradle\gradle-8.5\bin\gradle.bat'
if (-not (Test-Path $gradle)) { throw "gradle not found: $gradle" }
Write-Host "[gradle] $gradle"
& $gradle -p (Join-Path $root 'MengApk') assembleRelease
if ($LASTEXITCODE -ne 0) { throw 'gradle build failed' }
Write-Host '[ok] assembleRelease done'