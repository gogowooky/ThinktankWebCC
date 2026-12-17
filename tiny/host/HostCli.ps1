# HostCli.ps1
# 「Thinktank>AI CLI」向けに、ローカルにインストールされた各 AI CLI の在/不在とログイン状態を調べる。
# 返す形は src/lite/host/hostTypes.ts の CliStatus（id / installed / login）と揃える。
# CLI 本体は起動しない（ログインの対話やネットワークで固まるのを避ける）。PATH 上のコマンドの有無と、
# 既知の認証ファイルの有無だけで判断する。コマンド名・認証ファイルの場所は Get-TinyCliStatus の表で直せる。
# ── 確証の薄い既定値あり（changeable）: Antigravity のコマンド名、各 CLI の認証ファイルの場所は実機で要確認 ──

Set-StrictMode -Version Latest

# PATH 上に（別名のどれかで）コマンドがあるか。CLI は起動しないので Get-Command だけで見る。
function Test-TinyCliCommand([string[]]$names) {
  foreach ($n in $names) {
    if ([string]::IsNullOrWhiteSpace($n)) { continue }
    if (Get-Command $n -ErrorAction SilentlyContinue) { return $true }
  }
  return $false
}

# 既知の認証ファイル・フォルダのどれかがあればログイン済みとみなす。
function Test-TinyCliAuth([string[]]$paths) {
  foreach ($p in $paths) {
    if ([string]::IsNullOrWhiteSpace($p)) { continue }
    $full = [Environment]::ExpandEnvironmentVariables($p)
    if ([IO.File]::Exists($full) -or [IO.Directory]::Exists($full)) { return $true }
  }
  return $false
}

function Get-TinyCliStatus {
  $userDir = $env:USERPROFILE
  if ([string]::IsNullOrWhiteSpace($userDir)) { $userDir = [Environment]::GetFolderPath('UserProfile') }

  # auth が空の CLI は、インストール済みでもログイン状態を 'unknown' のままにする（調べ方が未確定）。
  $defs = @(
    @{ id = 'antigravity'; commands = @('antigravity'); auth = @() }
    @{ id = 'codex';       commands = @('codex');       auth = @("$userDir\.codex\auth.json") }
    @{ id = 'claude';      commands = @('claude');      auth = @("$userDir\.claude\.credentials.json", "$userDir\.claude.json") }
    @{ id = 'gemini';      commands = @('gemini');      auth = @("$userDir\.gemini\oauth_creds.json", "$userDir\.gemini\google_accounts.json") }
  )

  $list = [System.Collections.Generic.List[object]]::new()
  foreach ($d in $defs) {
    $installed = Test-TinyCliCommand $d.commands
    $login = 'unknown'
    if ($installed -and @($d.auth).Count -gt 0) {
      $login = if (Test-TinyCliAuth $d.auth) { 'logged-in' } else { 'logged-out' }
    }
    [void]$list.Add([ordered]@{ id = $d.id; installed = $installed; login = $login })
  }
  return $list.ToArray()
}
