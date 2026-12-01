<#
  Thinktank 差分パッチの適用（インストーラを使わずに resources\app のファイルを入れ換える）
  作り方: リポジトリで `npm run patch:make`（scripts/make-patch.mjs）。手順は docs/261201/差分パッチによる更新.md

  普段は同じフォルダの apply-patch.cmd / rollback-patch.cmd をダブルクリックする。
    -InstallDir <フォルダ>  インストール先（Thinktank.exe のあるフォルダ）。省略時はレジストリと既定の場所から探す
    -Rollback               直前に控えた版へ戻す
    -Force                  同じ版・古い版でも入れ換える
    -Yes                    確認せずに進める

  Windows PowerShell 5.1 で動くように書く（?? や三項演算子は使わない）。
  zip に入れるときに make-patch.mjs が BOM を付ける（BOM が無いと 5.1 は日本語を CP932 として読み、文字が化ける）。
#>
[CmdletBinding()]
param(
  [string]$InstallDir,
  [switch]$Rollback,
  [switch]$Force,
  [switch]$Yes
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0

$BackupKeepCount = 3

function Write-Step([string]$Message) { Write-Host "● $Message" -ForegroundColor Cyan }
function Stop-WithMessage([string]$Message) {
  Write-Host ''
  Write-Host "中止しました: $Message" -ForegroundColor Red
  exit 1
}

function Read-JsonFile([string]$Path) {
  return [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
}

function Test-InstallDir([string]$Dir) {
  if (-not $Dir) { return $false }
  $pkg = Join-Path $Dir 'resources\app\package.json'
  if (-not (Test-Path -LiteralPath $pkg)) { return $false }
  try { return (Read-JsonFile $pkg).name -eq 'thinktank' } catch { return $false }
}

function Find-InstallDir {
  $keys = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  foreach ($key in $keys) {
    $items = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue |
      Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'Thinktank*' -and $_.PSObject.Properties['InstallLocation'] }
    foreach ($item in $items) {
      if (Test-InstallDir $item.InstallLocation) { return $item.InstallLocation }
    }
  }
  $defaults = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\Thinktank'),
    (Join-Path $env:ProgramFiles 'Thinktank')
  )
  foreach ($dir in $defaults) {
    if (Test-InstallDir $dir) { return $dir }
  }
  return $null
}

function Get-Major([string]$VersionOrRange) {
  $m = [regex]::Match($VersionOrRange, '\d+')
  if ($m.Success) { return [int]$m.Value }
  return -1
}

function Format-Deps($Deps) {
  if ($null -eq $Deps) { return '' }
  $pairs = @($Deps.PSObject.Properties | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Value)" })
  return ($pairs -join ', ')
}

function Assert-AppNotRunning([string]$Dir) {
  $prefix = $Dir.TrimEnd('\') + '\'
  $running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object {
    $path = $null
    try { $path = $_.Path } catch { }
    $path -and $path.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)
  })
  if ($running.Count -gt 0) {
    Stop-WithMessage 'Thinktank が起動しています。終了してから、もう一度実行してください（タスクトレイに残っていないかも確かめてください）。'
  }
}

function Confirm-Continue([string]$Question) {
  if ($Yes) { return }
  $answer = Read-Host "$Question [y/N]"
  if ($answer -notmatch '^(y|yes)$') { Stop-WithMessage '取り消しました。' }
}

# 入れ換えの本体。$Items を AppDir から BackupDir へ移し、SourceDir から置く。失敗したら元に戻す
function Invoke-Swap([string]$AppDir, [string]$SourceDir, [string]$BackupDir, [string[]]$Items, [string[]]$KeepFiles) {
  New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
  $moved = New-Object System.Collections.Generic.List[string]
  $placed = New-Object System.Collections.Generic.List[string]
  try {
    foreach ($item in $Items) {
      $current = Join-Path $AppDir $item
      if (Test-Path -LiteralPath $current) {
        Move-Item -LiteralPath $current -Destination (Join-Path $BackupDir $item)
        $moved.Add($item)
      }
    }
    foreach ($item in $Items) {
      $src = Join-Path $SourceDir $item
      if (Test-Path -LiteralPath $src) {
        Copy-Item -LiteralPath $src -Destination (Join-Path $AppDir $item) -Recurse -Force
        $placed.Add($item)
      }
    }
    foreach ($keep in $KeepFiles) {
      $rel = $keep -replace '/', '\'
      $saved = Join-Path $BackupDir $rel
      $target = Join-Path $AppDir $rel
      if ((Test-Path -LiteralPath $saved) -and -not (Test-Path -LiteralPath $target)) {
        New-Item -ItemType Directory -Path (Split-Path -Parent $target) -Force | Out-Null
        Copy-Item -LiteralPath $saved -Destination $target
      }
    }
  } catch {
    Write-Host "入れ換えに失敗したので、元に戻します: $($_.Exception.Message)" -ForegroundColor Yellow
    foreach ($item in $placed) {
      Remove-Item -LiteralPath (Join-Path $AppDir $item) -Recurse -Force -ErrorAction SilentlyContinue
    }
    foreach ($item in $moved) {
      Move-Item -LiteralPath (Join-Path $BackupDir $item) -Destination (Join-Path $AppDir $item)
    }
    Remove-Item -LiteralPath $BackupDir -Recurse -Force -ErrorAction SilentlyContinue
    throw
  }
}

function Remove-OldBackups([string]$BackupRoot) {
  $dirs = @(Get-ChildItem -LiteralPath $BackupRoot -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notlike '_*' } | Sort-Object Name -Descending)
  if ($dirs.Count -gt $BackupKeepCount) {
    $dirs | Select-Object -Skip $BackupKeepCount | ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force }
  }
}

# ── インストール先 ──────────────────────────────────────────────
if ($InstallDir) {
  if (-not (Test-InstallDir $InstallDir)) { Stop-WithMessage "Thinktank のインストール先ではありません: $InstallDir" }
} else {
  $InstallDir = Find-InstallDir
  if (-not $InstallDir) {
    Stop-WithMessage 'Thinktank のインストール先が見つかりません。-InstallDir "<Thinktank.exe のあるフォルダ>" を付けて実行してください。'
  }
}
$InstallDir = (Resolve-Path -LiteralPath $InstallDir).ProviderPath
$AppDir = Join-Path $InstallDir 'resources\app'
$BackupRoot = Join-Path $InstallDir 'resources\patch-backup'
$installed = Read-JsonFile (Join-Path $AppDir 'package.json')
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'

Write-Host ''
Write-Host "インストール先: $InstallDir"
Write-Host "いまの版:       v$($installed.version)"

Assert-AppNotRunning $InstallDir

# ── 元に戻す ────────────────────────────────────────────────────
if ($Rollback) {
  $latest = Get-ChildItem -LiteralPath $BackupRoot -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notlike '_*' } | Sort-Object Name -Descending | Select-Object -First 1
  if (-not $latest) { Stop-WithMessage '戻せる控えがありません。' }
  $infoPath = Join-Path $latest.FullName 'backup-info.json'
  if (-not (Test-Path -LiteralPath $infoPath)) { Stop-WithMessage "控えの情報がありません: $infoPath" }
  $info = Read-JsonFile $infoPath
  Write-Host "戻す先の版:     v$($info.fromVersion)（$($info.createdAt) に v$($info.toVersion) へ上げたときの控え）"
  Confirm-Continue "v$($installed.version) から v$($info.fromVersion) へ戻しますか？"

  Write-Step '控えから戻しています'
  $discard = Join-Path $BackupRoot "_rollback-$stamp"
  Invoke-Swap -AppDir $AppDir -SourceDir $latest.FullName -BackupDir $discard -Items @($info.items) -KeepFiles @($info.keep)
  Remove-Item -LiteralPath $discard -Recurse -Force
  Remove-Item -LiteralPath $latest.FullName -Recurse -Force
  Write-Host ''
  Write-Host "v$($info.fromVersion) に戻しました。Thinktank を起動してください。" -ForegroundColor Green
  exit 0
}

# ── パッチの確認 ────────────────────────────────────────────────
$PatchDir = $PSScriptRoot
$manifestPath = Join-Path $PatchDir 'patch-manifest.json'
$PayloadDir = Join-Path $PatchDir 'payload'
if (-not (Test-Path -LiteralPath $manifestPath) -or -not (Test-Path -LiteralPath $PayloadDir)) {
  Stop-WithMessage 'patch-manifest.json と payload フォルダが見つかりません。zip を展開したフォルダの中で実行してください（zip の中から直接は実行できません）。'
}
$manifest = Read-JsonFile $manifestPath
if ($manifest.format -ne 1 -or $manifest.app -ne 'thinktank') { Stop-WithMessage 'Thinktank のパッチではありません。' }
Write-Host "パッチの版:     v$($manifest.version)（$($manifest.commitId) $($manifest.commitMessage)）"

$installedDeps = ''
if ($installed.PSObject.Properties['dependencies']) { $installedDeps = Format-Deps $installed.dependencies }
$patchDeps = Format-Deps $manifest.dependencies
if ($installedDeps -ne $patchDeps) {
  Stop-WithMessage "dependencies が違います（いま: $installedDeps / パッチ: $patchDeps）。node_modules を入れ換える必要があるので、インストーラで更新してください。"
}

$installedElectron = ''
if ($installed.PSObject.Properties['devDependencies'] -and $installed.devDependencies.PSObject.Properties['electron']) {
  $installedElectron = $installed.devDependencies.electron
}
$versionFile = Join-Path $InstallDir 'version'
if (Test-Path -LiteralPath $versionFile) { $installedElectron = (Get-Content -LiteralPath $versionFile -TotalCount 1).Trim() }
$patchElectron = $manifest.electronRange
if ($manifest.electronVersion) { $patchElectron = $manifest.electronVersion }
$electronUnknown = (Get-Major $installedElectron) -lt 0
if ($electronUnknown) {
  Write-Host "注意: インストール済みの Electron の版を確かめられません（パッチ: $patchElectron）。" -ForegroundColor Yellow
  Write-Host '      最後にインストーラで入れた版から Electron を上げていなければ、続けて構いません。' -ForegroundColor Yellow
} elseif ((Get-Major $installedElectron) -ne (Get-Major $patchElectron)) {
  Stop-WithMessage "Electron の版が違います（いま: $installedElectron / パッチ: $patchElectron）。Electron 本体は入れ換えられないので、インストーラで更新してください。"
}

$cmp = ([version]$manifest.version).CompareTo([version]$installed.version)
if ($cmp -lt 0 -and -not $Force) {
  Stop-WithMessage "パッチの版（v$($manifest.version)）がいまの版より古いです。戻すときは rollback-patch.cmd を使ってください（それでも入れるなら -Force）。"
}
if ($cmp -eq 0 -and -not $Force) {
  Stop-WithMessage "いまの版と同じです（v$($manifest.version)）。入れ直すなら -Force を付けてください。"
}

foreach ($item in @($manifest.payload)) {
  if (-not (Test-Path -LiteralPath (Join-Path $PayloadDir $item))) { Stop-WithMessage "パッチに $item が入っていません。zip を展開し直してください。" }
}

Write-Host ''
Confirm-Continue "v$($installed.version) を v$($manifest.version) に入れ換えますか？"

# ── 入れ換え ────────────────────────────────────────────────────
$backupDir = Join-Path $BackupRoot "$stamp-v$($installed.version)"
Write-Step "いまのファイルを控えています: $backupDir"
Write-Step 'パッチのファイルを置いています'
Invoke-Swap -AppDir $AppDir -SourceDir $PayloadDir -BackupDir $backupDir -Items @($manifest.payload) -KeepFiles @($manifest.keep)

$info = [ordered]@{
  fromVersion = $installed.version
  toVersion   = $manifest.version
  createdAt   = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
  items       = @($manifest.payload)
  keep        = @($manifest.keep)
}
[System.IO.File]::WriteAllText((Join-Path $backupDir 'backup-info.json'), ($info | ConvertTo-Json), (New-Object System.Text.UTF8Encoding($false)))
Remove-OldBackups $BackupRoot

$after = Read-JsonFile (Join-Path $AppDir 'package.json')
if ($after.version -ne $manifest.version) { Stop-WithMessage "入れ換えたあとの版が v$($after.version) です。rollback-patch.cmd で戻してください。" }

Write-Host ''
Write-Host "v$($manifest.version) に更新しました。Thinktank を起動して、画面下の版表示を確かめてください。" -ForegroundColor Green
Write-Host '「アプリと機能」に出る版はインストール時のままです（動作には関係ありません）。'
Write-Host "元に戻すときは rollback-patch.cmd を実行してください（控えは新しい $BackupKeepCount 回分を残します）。"
exit 0
