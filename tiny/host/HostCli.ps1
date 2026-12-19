# HostCli.ps1
# 「Thinktank>AI CLI」向けの、ローカル AI CLI の定義・検出・ログイン判定・起動コマンドの組み立て。
# 呼び名・認証確認コマンド・実行引数は本体（electron/aiCli/cliDetection.cjs・cliCommand.cjs）に合わせてある。
# ここは UI スレッドで呼ぶ軽い処理だけ。実際の CLI 起動は HostCliWorker.ps1（裏の Runspace）、管理は HostCliJobs.ps1。
# 起動できるのは下の表にある CLI だけ。プロンプトは引数でなく標準入力で渡す（コマンドラインに任意文字列を載せない）。

Set-StrictMode -Version Latest

# id は画面（src/lite/components/LiteThinktankPanel/aiCliDefs.ts）と一致させる。
# run が $null の CLI は状態表示だけで、tiny からは実行しない（Gemini Notebook の nlm は Notebook ID を要するため）。
$script:TinyCliDefs = @(
  @{ id = 'antigravity'; exe = 'agy'; probe = @('models'); probeMs = 12000
     run = @('--input-format', 'stream-json', '--output-format', 'stream-json', '--sandbox'); input = 'agy-json' }
  @{ id = 'codex'; exe = 'codex'; probe = @('login', 'status'); probeMs = 8000
     run = @('exec', '--skip-git-repo-check', '--sandbox', 'read-only', '-'); input = 'text' }
  @{ id = 'claude'; exe = 'claude'; probe = @('auth', 'status'); probeMs = 8000
     run = @('-p', '--safe-mode', '--setting-sources', 'user', '--strict-mcp-config', '--output-format', 'text'); input = 'text' }
  @{ id = 'geminiNotebook'; exe = 'nlm'; probe = @('login', '--check'); probeMs = 12000
     run = $null; input = 'text' }
)

function Get-TinyCliDef([string]$id) {
  foreach ($d in $script:TinyCliDefs) { if ($d.id -eq $id) { return $d } }
  return $null
}

# PATH 上の実行ファイル（.exe を優先、次に .cmd）。無ければ標準の置き場を見る。無ければ $null。
function Resolve-TinyCliExe([string]$name) {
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
  if ($userDir) { $cands.Add((Join-Path $userDir ".local\bin\$name.exe")); $cands.Add((Join-Path $userDir ".local/bin/$name")) }
  foreach ($c in $cands) { if ([IO.File]::Exists($c)) { return $c } }
  return $null
}

# 在/不在だけを速く返す（CLI は起動しない）。ログイン状態は遅いので別依頼（cliLoginCheck）で非同期に調べる。
function Get-TinyCliStatus {
  $list = [System.Collections.Generic.List[object]]::new()
  foreach ($d in $script:TinyCliDefs) {
    $installed = $null -ne (Resolve-TinyCliExe $d.exe)
    [void]$list.Add([ordered]@{ id = $d.id; installed = $installed; runnable = ($installed -and $null -ne $d.run) })
  }
  return $list.ToArray()
}

# 認証確認コマンドの出力からログイン状態を決める（本体 authProbeLoggedIn と同じ判定）。
function Get-TinyCliLoginState([string]$id, [string]$stdout, [string]$stderr, $exitCode, [bool]$timedOut, $launchError) {
  if ($null -ne $launchError -or $timedOut -or $null -eq $exitCode) { return 'unknown' }
  if ($exitCode -ne 0) { return 'logged-out' }
  $all = "$stdout`n$stderr"
  switch ($id) {
    'claude' {
      try { if ((ConvertFrom-Json $stdout).loggedIn -eq $true) { return 'logged-in' } } catch { }
      if ($all -match '(?i)logged[ -]?in' -and $all -notmatch '(?i)not logged[ -]?in') { return 'logged-in' }
      return 'logged-out'
    }
    'codex' { if ($all -match '(?i)logged in' -and $all -notmatch '(?i)not logged in') { return 'logged-in' } else { return 'logged-out' } }
    'antigravity' { if ($all -match '(?i)not logged into Antigravity|please sign in') { return 'logged-out' } else { return 'logged-in' } }
    default { return 'logged-in' }   # nlm login --check は有効な認証のときだけ終了コード 0
  }
}

function ConvertTo-TinyArgString([string[]]$list) {
  $parts = foreach ($a in $list) {
    if ($a -match '[\s&|<>^()]' -and $a -notmatch '"') { '"' + $a + '"' } else { $a }
  }
  return ($parts -join ' ')
}

# 起動の指定。.cmd / .bat（npm のラッパー）は cmd.exe 経由で起動する。引数は表の固定値だけ（画面からの文字列は載せない）。
function New-TinyProcessSpec([string]$exe, [string[]]$argList, $stdin, [string]$cwd, [int]$timeoutMs) {
  $argText = ConvertTo-TinyArgString $argList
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

# CLI を作業フォルダの設定やファイルから切り離して動かすための、空の専用フォルダ（本体の ensureIsolatedSandboxDir 相当）。
function Get-TinyCliSandbox([string]$dataDir) {
  $dir = [IO.Path]::Combine($dataDir, 'cli-sandbox')
  [void][IO.Directory]::CreateDirectory($dir)
  return $dir
}
