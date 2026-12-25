# HostCli.ps1
# ThinktankPSCC 向けのローカル AI CLI 検出・ログイン判定・起動コマンド組み立て（C#無コンパイル / PS 5.1 準拠）。
# API キーは一切使わず、ローカル導入済みの許可リスト CLI のみを隔離サンドボックスで標準入力経由実行する。

Set-StrictMode -Version Latest

$script:PsccCliDefs = @(
  @{ id = 'antigravity'; exe = 'agy'; probe = @('models'); probeMs = 12000
     run = @('--input-format', 'stream-json', '--output-format', 'stream-json', '--sandbox'); input = 'agy-json' }
  @{ id = 'codex'; exe = 'codex'; probe = @('login', 'status'); probeMs = 8000
     run = @('exec', '--skip-git-repo-check', '--sandbox', 'read-only', '-'); input = 'text' }
  @{ id = 'claude'; exe = 'claude'; probe = @('auth', 'status'); probeMs = 8000
     run = @('-p', '--safe-mode', '--setting-sources', 'user', '--strict-mcp-config', '--output-format', 'text'); input = 'text' }
  @{ id = 'geminiNotebook'; exe = 'nlm'; probe = @('login', '--check'); probeMs = 12000
     run = $null; input = 'text' }
)

function Get-PsccCliDef([string]$id) {
  foreach ($d in $script:PsccCliDefs) { if ($d.id -eq $id) { return $d } }
  return $null
}

function Resolve-PsccCliExe([string]$name) {
  $found = @(Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
  $pick = $found | Where-Object { $_ -match '\.exe$' } | Select-Object -First 1
  if (-not $pick) { $pick = $found | Where-Object { $_ -match '\.(cmd|bat)$' } | Select-Object -First 1 }
  if (-not $pick -and $found.Count -gt 0) { $pick = $found[0] }
  if ($pick) { return [string]$pick }

  $userDir = $env:USERPROFILE
  if ([string]::IsNullOrWhiteSpace($userDir)) { $userDir = [Environment]::GetFolderPath('UserProfile') }
  $cands = [System.Collections.Generic.List[string]]::new()
  if ($env:APPDATA) { $cands.Add((Join-Path $env:APPDATA "npm\$name.cmd")) }
  if ($env:LOCALAPPDATA) {
    $cands.Add((Join-Path $env:LOCALAPPDATA "agy\bin\$name.exe"))
    $cands.Add((Join-Path $env:LOCALAPPDATA "Programs\OpenAI\Codex\bin\$name.exe"))
    $cands.Add((Join-Path $env:LOCALAPPDATA "Programs\$name\$name.exe"))
  }
  if ($userDir) {
    $cands.Add((Join-Path $userDir ".local\bin\$name.exe"))
    $cands.Add((Join-Path $userDir ".local/bin/$name"))
  }
  foreach ($c in $cands) { if ([IO.File]::Exists($c)) { return $c } }
  return $null
}

function Get-PsccCliStatus {
  $list = [System.Collections.Generic.List[object]]::new()
  foreach ($d in $script:PsccCliDefs) {
    $installed = $null -ne (Resolve-PsccCliExe $d.exe)
    [void]$list.Add([ordered]@{
      id = $d.id
      installed = $installed
      runnable = ($installed -and $null -ne $d.run)
    })
  }
  return ,$list.ToArray()
}

function Get-PsccCliLoginState([string]$id, [string]$stdout, [string]$stderr, $exitCode, [bool]$timedOut, $launchError) {
  if ($null -ne $launchError -or $timedOut -or $null -eq $exitCode) { return 'unknown' }
  if ($exitCode -ne 0) { return 'logged-out' }
  $all = "$stdout`n$stderr"
  switch ($id) {
    'claude' {
      try { if ((ConvertFrom-Json $stdout).loggedIn -eq $true) { return 'logged-in' } } catch { }
      if ($all -match '(?i)logged[ -]?in' -and $all -notmatch '(?i)not logged[ -]?in') { return 'logged-in' }
      return 'logged-out'
    }
    'codex' {
      if ($all -match '(?i)logged in' -and $all -notmatch '(?i)not logged in') { return 'logged-in' }
      return 'logged-out'
    }
    'antigravity' {
      if ($all -match '(?i)not logged into Antigravity|please sign in') { return 'logged-out' }
      return 'logged-in'
    }
    default { return 'logged-in' }
  }
}

function ConvertTo-PsccArgString([string[]]$list) {
  $parts = foreach ($a in $list) {
    if ($a -match '[\s&|<>^()]' -and $a -notmatch '"') { '"' + $a + '"' } else { $a }
  }
  return ($parts -join ' ')
}

function New-PsccProcessSpec([string]$exe, [string[]]$argList, $stdin, [string]$cwd, [int]$timeoutMs) {
  $argText = ConvertTo-PsccArgString $argList
  if ($exe -match '\.(cmd|bat)$') {
    $shell = if ($env:ComSpec) { $env:ComSpec } else { 'cmd.exe' }
    $file = $shell
    $cmdLine = '/d /s /c ""' + $exe + '"' + $(if ($argText) { ' ' + $argText } else { '' }) + '"'
  } else {
    $file = $exe
    $cmdLine = $argText
  }
  return @{ FileName = $file; Arguments = $cmdLine; Stdin = $stdin; Cwd = $cwd; TimeoutMs = $timeoutMs; MaxChars = 2000000 }
}

function Get-PsccCliSandbox([string]$dataDir) {
  $dir = [IO.Path]::Combine($dataDir, 'cli-sandbox')
  [void][IO.Directory]::CreateDirectory($dir)
  return $dir
}
