<#
.SYNOPSIS
  Thinktank Lite（Thinkファイルの閲覧・編集に絞った簡易版）を起動する。

.DESCRIPTION
  host\*.cs を Add-Type でコンパイルし（結果は %LOCALAPPDATA%\ThinktankLite\cache に残して次回から使う）、
  WebView2 のウィンドウで web\index.html を表示する。exe は作らない。
  Windows PowerShell 5.1 で動かす。PowerShell 7 から起動したときは Windows PowerShell で起動し直す。

.PARAMETER Rebuild
  コンパイル済みの host を捨てて、コンパイルし直す。

.PARAMETER SetupOnly
  WebView2 SDK の DLL（lib\）を用意するだけで、ウィンドウは開かない。
#>
[CmdletBinding()]
param(
  [switch]$Rebuild,
  [switch]$SetupOnly
)

$ErrorActionPreference = 'Stop'
# scripts/build-lite.mjs がこの行から版を読むので、書き方を変えない
$WebView2SdkVersion = '1.0.4402.50'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
# リポジトリ側の起動ファイルを開いた場合も、画面・ホスト・SDK は同じビルドの一式を使う。
$repoRoot = [IO.Path]::GetFullPath((Join-Path $here '..\..'))
$fromSource = (Test-Path -LiteralPath (Join-Path $here 'LiteHost.cs') -PathType Leaf) -and
  (Test-Path -LiteralPath (Join-Path $repoRoot 'scripts\build-lite.mjs') -PathType Leaf)
if ($fromSource) { $here = Join-Path $repoRoot 'release-lite\ThinktankLite' }
$hostDir = Join-Path $here 'host'
$webDir = Join-Path $here 'web'
$libDir = Join-Path $here 'lib'
$dataDir = Join-Path $env:LOCALAPPDATA 'ThinktankLite'

function Show-LiteMessage([string]$text, [string]$icon = 'Information', [string]$buttons = 'OK') {
  Add-Type -AssemblyName System.Windows.Forms
  return [System.Windows.Forms.MessageBox]::Show($text, 'Thinktank Lite', $buttons, $icon)
}

# WinForms と WebView2 は STA が要り、.NET Framework 用の DLL を読むので Windows PowerShell 5.1 で動かす
$isCore = $PSVersionTable.PSEdition -eq 'Core'
$isSta = [System.Threading.Thread]::CurrentThread.GetApartmentState() -eq [System.Threading.ApartmentState]::STA
if ($isCore -or -not $isSta) {
  $ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $argList = @('-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-File', ('"{0}"' -f $MyInvocation.MyCommand.Path))
  if ($Rebuild) { $argList += '-Rebuild' }
  if ($SetupOnly) { $argList += '-SetupOnly' }
  Start-Process -FilePath $ps -ArgumentList $argList -WindowStyle Hidden
  return
}

# 制約言語モード（会社の PC で AppLocker 等が有効なとき）では Add-Type が使えず、この方式では起動できない
if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
  Write-Host ('この PowerShell は {0} で動いているため、Thinktank Lite を起動できません（Add-Type が使えません）。' -f $ExecutionContext.SessionState.LanguageMode)
  Write-Host '管理者に確認するか、本体（Thinktank）を使ってください。'
  Read-Host 'Enter で閉じます'
  return
}

function Get-LoaderArch {
  if (-not [Environment]::Is64BitProcess) { return 'x86' }
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { return 'arm64' }
  return 'x64'
}

# NuGet の Microsoft.Web.WebView2 から、.NET Framework 用の DLL と WebView2Loader.dll だけを lib\ に取り出す
function Install-WebView2Sdk {
  $url = "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$WebView2SdkVersion"
  $work = Join-Path $env:TEMP ("ThinktankLite-webview2-" + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $work | Out-Null
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $zip = Join-Path $work 'webview2.zip'
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath (Join-Path $work 'pkg')
    $pkg = Join-Path $work 'pkg'
    New-Item -ItemType Directory -Force -Path $libDir | Out-Null
    foreach ($name in @('Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll')) {
      Copy-Item (Join-Path $pkg "lib\net462\$name") (Join-Path $libDir $name) -Force
    }
    foreach ($arch in @('x64', 'x86', 'arm64')) {
      $dest = Join-Path $libDir $arch
      New-Item -ItemType Directory -Force -Path $dest | Out-Null
      Copy-Item (Join-Path $pkg "runtimes\win-$arch\native\WebView2Loader.dll") (Join-Path $dest 'WebView2Loader.dll') -Force
    }
  } finally {
    Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue
  }
}

# .NET Framework は、ネットワーク上（Google ドライブなどの仮想ドライブを含む）や、ダウンロードした zip から
# 展開した（Zone.Identifier の付いた）DLL を読まない（0x80131515）。中身だけを手元の新しいファイルへ書き写すと、
# 置き場所にも印にも左右されずに読める
function Copy-LiteLib([string]$from, [string]$to) {
  $root = (Get-Item -LiteralPath $from).FullName.TrimEnd('\')
  foreach ($src in @(Get-ChildItem -LiteralPath $root -Recurse -File -Filter '*.dll')) {
    $dest = Join-Path $to $src.FullName.Substring($root.Length + 1)
    if (Test-Path -LiteralPath $dest -PathType Leaf) {
      $same = (Get-FileHash -Algorithm SHA256 -LiteralPath $dest).Hash -eq (Get-FileHash -Algorithm SHA256 -LiteralPath $src.FullName).Hash
      if ($same) { continue }
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
    [IO.File]::WriteAllBytes($dest, [IO.File]::ReadAllBytes($src.FullName))
  }
}

function Get-SourceHash([string[]]$paths) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $parts = foreach ($p in $paths) { (Get-FileHash -Algorithm SHA256 -LiteralPath $p).Hash }
    $text = ($parts -join '|') + '|' + $WebView2SdkVersion + '|' + $PSVersionTable.CLRVersion
    $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($text))
    return ([BitConverter]::ToString($bytes) -replace '-', '').Substring(0, 16)
  } finally {
    $sha.Dispose()
  }
}

try {
  if (-not $SetupOnly -and -not (Test-Path -LiteralPath (Join-Path $webDir 'index.html') -PathType Leaf)) {
    if ($fromSource) { throw "Lite の画面が未ビルドです。$repoRoot で npm run lite:build を実行してください。" }
    throw "画面のファイルがありません: $webDir\index.html。配布フォルダを web フォルダごとコピーしてください。"
  }
  $coreDll = Join-Path $libDir 'Microsoft.Web.WebView2.Core.dll'
  $winDll = Join-Path $libDir 'Microsoft.Web.WebView2.WinForms.dll'
  $loaderDir = Join-Path $libDir (Get-LoaderArch)
  if (-not ((Test-Path $coreDll) -and (Test-Path $winDll) -and (Test-Path (Join-Path $loaderDir 'WebView2Loader.dll')))) {
    $answer = Show-LiteMessage ("WebView2 SDK の DLL（lib\）がありません。`r`nNuGet（www.nuget.org）から Microsoft.Web.WebView2 $WebView2SdkVersion を取得しますか？") 'Question' 'YesNo'
    if ($answer -ne 'Yes') { return }
    Install-WebView2Sdk
  }
  if ($SetupOnly) {
    Show-LiteMessage "WebView2 SDK の DLL を用意しました: $libDir" | Out-Null
    return
  }

  New-Item -ItemType Directory -Force -Path (Join-Path $dataDir 'cache') | Out-Null
  $localLib = Join-Path $dataDir ('lib\' + $WebView2SdkVersion)
  Copy-LiteLib $libDir $localLib
  $coreDll = Join-Path $localLib 'Microsoft.Web.WebView2.Core.dll'
  $winDll = Join-Path $localLib 'Microsoft.Web.WebView2.WinForms.dll'
  $loaderDir = Join-Path $localLib (Get-LoaderArch)
  Add-Type -Path $coreDll
  Add-Type -Path $winDll

  # 新しい版を古いフォルダへ上書きしたときや、クラウドドライブの同期待ちのとき、host\ が古いまま残ることがある。
  # そのままコンパイルすると、必要な型の無い DLL ができて分かりにくい所で失敗するので、先に確かめる
  $requiredSources = @('LiteBodySearch.cs', 'LiteBoot.cs', 'LiteBridge.cs', 'LiteHost.cs', 'LiteVaultFiles.cs')
  $missing = @($requiredSources | Where-Object { -not (Test-Path (Join-Path $hostDir $_)) })
  if ($missing.Count -gt 0) {
    throw ("host フォルダに {0} がありません（{1}）。`r`n古いフォルダを消してから zip を展開し直してください。" -f ($missing -join ', '), $hostDir)
  }

  $sources = @(Get-ChildItem -LiteralPath $hostDir -Filter '*.cs' | Sort-Object Name | ForEach-Object { $_.FullName })
  $cacheDll = Join-Path $dataDir ('cache\LiteHost-{0}.dll' -f (Get-SourceHash $sources))
  if ($Rebuild -and (Test-Path $cacheDll)) { Remove-Item -Force $cacheDll }
  if (-not (Test-Path $cacheDll)) {
    $refs = @('System.Core', 'System.Drawing', 'System.Windows.Forms', 'System.Web.Extensions', $coreDll, $winDll)
    Add-Type -Path $sources -ReferencedAssemblies $refs -OutputAssembly $cacheDll -OutputType Library -IgnoreWarnings
  }
  # スマート アプリ コントロールや WDAC は、署名の無い DLL をファイルから読むのを止める（0x800711C7）。
  # バイト列で読めばファイルの読み込みにならないので、自分でコンパイルした DLL でも動く
  $liteAsm = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($cacheDll))

  $versionFile = Join-Path $here 'version.txt'
  $version = if (Test-Path $versionFile) { (Get-Content -LiteralPath $versionFile -Raw).Trim() } else { 'dev' }
  $bootType = $liteAsm.GetType('ThinktankLite.LiteBoot', $true)
  $bootType::Run($webDir, $dataDir, $loaderDir, $version, $localLib)
} catch {
  $detail = $_ | Out-String
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  Set-Content -LiteralPath (Join-Path $dataDir 'last-error.txt') -Value $detail -Encoding UTF8
  Show-LiteMessage ("起動できませんでした。`r`n`r`n" + $_.Exception.Message + "`r`n`r`n詳細: " + (Join-Path $dataDir 'last-error.txt')) 'Error' | Out-Null
}
