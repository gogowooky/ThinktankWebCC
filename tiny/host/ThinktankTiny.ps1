<#
.SYNOPSIS
  Thinktank Tiny（PowerShell だけで動く簡易版）を起動する。

.DESCRIPTION
  C# を一切コンパイルしない。署名済みの WebView2 / WinForms を読み込み、host\*.ps1 を読み込んで
  WebView2 のウィンドウで web\index.html を表示する。
  自分で作る署名の無い DLL が無いので、スマート アプリ コントロール（SAC）/WDAC に止められない。
  画面（web\）と WebView2 の DLL（lib\）は tiny 専用ビルド（release-tiny\ThinktankTiny、npm run tiny:build）を使う。
  Windows PowerShell 5.1 で動かす。PowerShell 7 から起動したときは Windows PowerShell で起動し直す。
#>
[CmdletBinding()]
param(
  [switch]$Rebuild,   # 互換のため受けるが、tiny はコンパイルしないので何もしない
  # 開発用: 配布フォルダの web\ の代わりに、この開発サーバーの画面を表示する（npm run tiny:run が付ける）。localhost だけ受け付ける
  [string]$DevUrl = ''
)

# .NET 型の呼び出し（[IO.Path]::… / [Threading.Thread]::… / Add-Type / New-Object）は、この後ずっと使う。
# 制約言語モード（Smart App Control / WDAC / AppLocker）ではそれらが禁止され、try/catch に入る前に無言で落ちる。
# そこで .NET を一切呼ぶ前に、cmdlet とプロパティ参照だけで言語モードを確かめ、必ずログを残して終わる。
$dataDir = Join-Path $env:LOCALAPPDATA 'ThinktankTiny'
try { New-Item -ItemType Directory -Force -Path $dataDir | Out-Null } catch {}
$languageMode = $ExecutionContext.SessionState.LanguageMode
try {
  Set-Content -LiteralPath (Join-Path $dataDir 'boot.txt') `
    -Value ('{0} LanguageMode={1} PSEdition={2} PSVersion={3}' -f (Get-Date), $languageMode, $PSVersionTable.PSEdition, $PSVersionTable.PSVersion) `
    -Encoding UTF8
} catch {}
if ($languageMode -ne 'FullLanguage') {
  # here-string は BOM 無しなどで encoding が揺れると終端が壊れやすいので、普通の文字列配列を使う
  $msg = @(
    'Thinktank Tiny is not able to start on this PC.'
    ("PowerShell LanguageMode = {0}" -f $languageMode)
    'WebView2 display needs .NET calls (Add-Type / New-Object / [IO.Path]), which are blocked here.'
    'This is a Smart App Control / WDAC / AppLocker restriction.'
    'Options: use a code-signed build, or ask an admin to relax the language mode.'
  ) -join [Environment]::NewLine
  try { Set-Content -LiteralPath (Join-Path $dataDir 'last-error.txt') -Value $msg -Encoding UTF8 } catch {}
  return
}

$ErrorActionPreference = 'Stop'
# WebView2 SDK の版（lib\ の置き場を決めるため）
$WebView2SdkVersion = '1.0.4402.50'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path          # tiny\host
$pkgRoot = Split-Path -Parent $here                              # tiny（配布時）
$repoRoot = [IO.Path]::GetFullPath((Join-Path $here '..\..'))
# 配布時は tiny\web・tiny\lib、ソースから動かすときは tiny のビルド結果（npm run tiny:build）を使う
if (Test-Path -LiteralPath (Join-Path $pkgRoot 'web\index.html') -PathType Leaf) {
  $webDir = Join-Path $pkgRoot 'web'
  $libDir = Join-Path $pkgRoot 'lib'
} else {
  $tinyBuild = Join-Path $repoRoot 'release-tiny\ThinktankTiny'
  $webDir = Join-Path $tinyBuild 'web'
  $libDir = Join-Path $tinyBuild 'lib'
}
# $dataDir は先頭の言語モード判定で定義済み

function Show-TinyMessage([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
  Add-Type -AssemblyName System.Windows.Forms
  return [System.Windows.Forms.MessageBox]::Show($text, 'Thinktank Tiny', $buttons, $icon)
}

# WinForms と WebView2 は STA が要り、.NET Framework 用の DLL を読むので Windows PowerShell 5.1 で動かす
$isCore = $PSVersionTable.PSEdition -eq 'Core'
$isSta = [System.Threading.Thread]::CurrentThread.GetApartmentState() -eq [System.Threading.ApartmentState]::STA
if ($isCore -or -not $isSta) {
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $argList = @('-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-File', ('"{0}"' -f $MyInvocation.MyCommand.Path))
  if ($DevUrl) { $argList += @('-DevUrl', $DevUrl) }
  Start-Process -FilePath $ps -ArgumentList $argList -WindowStyle Hidden
  return
}

function Get-TinyLoaderArch {
  if (-not [Environment]::Is64BitProcess) { return 'x86' }
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { return 'arm64' }
  return 'x64'
}

# .NET Framework は仮想ドライブ・ネットワーク上や、ダウンロードした zip から展開した DLL を読まない（0x80131515）。
# 中身だけを手元の新しいファイルへ書き写すと、置き場所にも印（MOTW）にも左右されずに読める。
function Copy-TinyLib([string]$from, [string]$to) {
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
    throw "-DevUrl は http://localhost:ポート/ の形だけ使えます: $DevUrl"
  }
  if (-not $DevUrl -and -not (Test-Path -LiteralPath (Join-Path $webDir 'index.html') -PathType Leaf)) {
    throw "画面のファイルがありません: $webDir\index.html。$repoRoot で npm run tiny:build を実行してください。"
  }
  $coreDll = Join-Path $libDir 'Microsoft.Web.WebView2.Core.dll'
  if (-not (Test-Path $coreDll)) { throw "WebView2 SDK の DLL がありません: $libDir。npm run tiny:build を一度実行してください。" }

  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $localLib = Join-Path $dataDir ('lib\' + $WebView2SdkVersion)
  Copy-TinyLib $libDir $localLib
  # バイト書き写しで MOTW は付かないが、将来コピー方式に変えても安全なよう念のため印を外す
  Get-ChildItem -LiteralPath $localLib -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
  $coreDll = Join-Path $localLib 'Microsoft.Web.WebView2.Core.dll'
  $winDll = Join-Path $localLib 'Microsoft.Web.WebView2.WinForms.dll'
  $loaderDir = Join-Path $localLib (Get-TinyLoaderArch)

  # ここで読むのは署名済みの DLL だけ（自分で DLL は作らない → SAC に止められない）
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  Add-Type -AssemblyName System.Web.Extensions
  Add-Type -Path $coreDll
  Add-Type -Path $winDll

  . (Join-Path $here 'VaultSearch.ps1')
  . (Join-Path $here 'VaultFiles.ps1')
  . (Join-Path $here 'VaultListCache.ps1')
  . (Join-Path $here 'HostCli.ps1')
  . (Join-Path $here 'HostCliJobs.ps1')
  . (Join-Path $here 'HostList.ps1')
  . (Join-Path $here 'Bridge.ps1')
  . (Join-Path $here 'Window.ps1')

  $versionFile = Join-Path $pkgRoot 'version.txt'
  $version = if (Test-Path $versionFile) { (Get-Content -LiteralPath $versionFile -Raw).Trim() } else { 'tiny-dev' }
  Start-TinyWindow $webDir $dataDir $loaderDir $version $here $DevUrl
} catch {
  $detail = $_ | Out-String
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  Set-Content -LiteralPath (Join-Path $dataDir 'last-error.txt') -Value $detail -Encoding UTF8
  Show-TinyMessage ("起動できませんでした。`r`n`r`n" + $_.Exception.Message + "`r`n`r`n詳細: " + (Join-Path $dataDir 'last-error.txt')) 'Error' | Out-Null
}
