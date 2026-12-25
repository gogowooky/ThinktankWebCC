<#
.SYNOPSIS
  ThinktankPSCC 段階1試作（PowerShell + WebView2 最小アプリ）を起動する。

.DESCRIPTION
  自分でコンパイルした C#/DLL を持ち込まず（SAC/WDAC 回避）、
  Microsoft 署名済みの WebView2 SDK と Windows 同梱 WinForms のみを読み込んで
  WebView2 ウィンドウに React 画面を表示する。外部接続なしで単体完結する。
#>
[CmdletBinding()]
param(
  [string]$DevUrl = ''
)

# 制約言語モード（SAC/WDAC/AppLocker）検出（.NET 呼び出し前にログを残す）
$dataDir = Join-Path $env:LOCALAPPDATA 'ThinktankPSCC'
try { New-Item -ItemType Directory -Force -Path $dataDir | Out-Null } catch {}
$languageMode = $ExecutionContext.SessionState.LanguageMode
try {
  Set-Content -LiteralPath (Join-Path $dataDir 'boot.txt') `
    -Value ('{0} LanguageMode={1} PSEdition={2} PSVersion={3}' -f (Get-Date), $languageMode, $PSVersionTable.PSEdition, $PSVersionTable.PSVersion) `
    -Encoding UTF8
} catch {}
if ($languageMode -ne 'FullLanguage') {
  $msg = @(
    'ThinktankPSCC cannot start because PowerShell LanguageMode is restricted.'
    ("LanguageMode = {0}" -f $languageMode)
    'WebView2 requires FullLanguage (.NET calls).'
  ) -join [Environment]::NewLine
  try { Set-Content -LiteralPath (Join-Path $dataDir 'last-error.txt') -Value $msg -Encoding UTF8 } catch {}
  return
}

$ErrorActionPreference = 'Stop'
$WebView2SdkVersion = '1.0.4402.50'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$pkgRoot = Split-Path -Parent $here
if (Test-Path -LiteralPath (Join-Path $pkgRoot 'web\index.html') -PathType Leaf) {
  $webDir = Join-Path $pkgRoot 'web'
  $libDir = Join-Path $pkgRoot 'lib'
} else {
  $webDir = Join-Path $pkgRoot 'dist\web'
  $libDir = Join-Path $pkgRoot 'release\ThinktankPSCC\lib'
}

function Show-PsccMessage([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
  Add-Type -AssemblyName System.Windows.Forms
  return [System.Windows.Forms.MessageBox]::Show($text, 'ThinktankPSCC', $buttons, $icon)
}

# WinForms + WebView2(.NET Framework) は Windows PowerShell 5.1 + STA で動かす
$isCore = $PSVersionTable.PSEdition -eq 'Core'
$isSta = [System.Threading.Thread]::CurrentThread.GetApartmentState() -eq [System.Threading.ApartmentState]::STA
if ($isCore -or -not $isSta) {
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $argList = @('-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-File', ('"{0}"' -f $MyInvocation.MyCommand.Path))
  if ($DevUrl) { $argList += @('-DevUrl', $DevUrl) }
  Start-Process -FilePath $ps -ArgumentList $argList -WindowStyle Hidden
  return
}

function Get-PsccLoaderArch {
  if (-not [Environment]::Is64BitProcess) { return 'x86' }
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { return 'arm64' }
  return 'x64'
}

function Copy-PsccLib([string]$from, [string]$to) {
  $root = (Get-Item -LiteralPath $from).FullName.TrimEnd('\')
  foreach ($src in @(Get-ChildItem -LiteralPath $root -Recurse -File -Filter '*.dll')) {
    $dest = Join-Path $to $src.FullName.Substring($root.Length + 1)
    if (Test-Path -LiteralPath $dest -PathType Leaf) {
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $dest).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $src.FullName).Hash) { continue }
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
    [IO.File]::WriteAllBytes($dest, [IO.File]::ReadAllBytes($src.FullName))
  }
}

try {
  if ($DevUrl -and $DevUrl -notmatch '^http://(localhost|127\.0\.0\.1)(:\d+)?(/\S*)?$') {
    throw "-DevUrl は http://localhost:ポート/ または http://127.0.0.1:ポート/ のみ許可されます: $DevUrl"
  }
  if (-not $DevUrl -and -not (Test-Path -LiteralPath (Join-Path $webDir 'index.html') -PathType Leaf)) {
    throw "画面ファイルがありません: $webDir\index.html。ThinktankPSCC で npm run build を実行してください。"
  }
  $coreDll = Join-Path $libDir 'Microsoft.Web.WebView2.Core.dll'
  if (-not (Test-Path $coreDll)) {
    throw "WebView2 SDK の DLL がありません: $libDir。ThinktankPSCC で npm run build:pscc を実行してください。"
  }

  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $localLib = Join-Path $dataDir ('lib\' + $WebView2SdkVersion)
  Copy-PsccLib $libDir $localLib
  Get-ChildItem -LiteralPath $localLib -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
  $coreDll = Join-Path $localLib 'Microsoft.Web.WebView2.Core.dll'
  $winDll = Join-Path $localLib 'Microsoft.Web.WebView2.WinForms.dll'
  $loaderDir = Join-Path $localLib (Get-PsccLoaderArch)

  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  Add-Type -AssemblyName System.Web.Extensions
  Add-Type -Path $coreDll
  Add-Type -Path $winDll

  . (Join-Path $here 'VaultSearch.ps1')
  . (Join-Path $here 'VaultFiles.ps1')
  . (Join-Path $here 'Bridge.ps1')
  . (Join-Path $here 'HostCli.ps1')
  . (Join-Path $here 'HostCliJobs.ps1')
  . (Join-Path $here 'Window.ps1')

  $versionFile = Join-Path $pkgRoot 'version.txt'
  $version = if (Test-Path $versionFile) { (Get-Content -LiteralPath $versionFile -Raw).Trim() } else { 'pscc-stage1' }
  Start-PsccWindow $webDir $dataDir $loaderDir $version $DevUrl $here
} catch {
  $detail = $_ | Out-String
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  Set-Content -LiteralPath (Join-Path $dataDir 'last-error.txt') -Value $detail -Encoding UTF8
  Show-PsccMessage ("起動できませんでした。`r`n`r`n" + $_.Exception.Message + "`r`n`r`n詳細: " + (Join-Path $dataDir 'last-error.txt')) 'Error' | Out-Null
}
