# Bridge.ps1
# 画面（WebView2 内の JS）からの依頼を処理する。依頼と応答の形は src/lite/host/hostTypes.ts と揃える。
# 画面から渡すのは ThinkID だけにし、パスは開いているフォルダからこちらで組み立てる（任意のパスへ書かせない）。
# JSON 化は呼び出し側（Window.ps1）が JavaScriptSerializer で行う。ここは .NET のオブジェクトを返すだけ。

Set-StrictMode -Version Latest

# 橋渡しの状態（開いているフォルダ・設定の置き場・版）を1つの入れ物で持つ。
function New-Bridge([string]$dataDir, [string]$version) {
  return [PSCustomObject]@{ DataDir = $dataDir; Version = $version; Vault = $null; ListCache = $null }
}

function Get-BridgeSettingsPath($b) { return [IO.Path]::Combine($b.DataDir, 'settings.json') }

# UI を使わない依頼を処理して結果（.NET オブジェクト）を返す。UI が要るもの（フォルダ選択など）は Window.ps1 が持つ。
function Invoke-BridgeOp($b, [string]$op, $a) {
  switch ($op) {
    'hello' { return Get-BridgeHello $b }
    'saveSettings' {
      [void][IO.Directory]::CreateDirectory($b.DataDir)
      [IO.File]::WriteAllText((Get-BridgeSettingsPath $b), (Get-ArgStr $a 'text'), $script:Utf8NoBom)
      return $null
    }
    'openVault' { return Open-BridgeVault $b (Get-ArgStr $a 'root') (Get-ArgBool $a 'create') }
    'listThinks' { return Get-ThinkListCached (Get-BridgeVault $b) $b.ListCache }
    'readThink' { return Read-BridgeThink $b (Get-ArgId $a) }
    'searchBodies' { return Get-ThinkBodyMatches -ThinksDir (Get-BridgeVault $b).ThinksDir -Terms (Get-ArgStrList $a 'terms') }
    'cliStatus' { return Get-TinyCliStatus }
    'writeThink' { return @{ mtimeMs = (Write-Think (Get-BridgeVault $b) (Get-ArgId $a) (Get-ArgStrOrNull $a 'md') (Get-ArgStrOrNull $a 'support')) } }
    'trashThink' { Move-ThinkToTrash (Get-BridgeVault $b) (Get-ArgId $a); return $null }
    'stashThink' { return Copy-ThinkToTrash (Get-BridgeVault $b) (Get-ArgId $a) (Get-ArgStr $a 'reason') }
    'readIndexShard' { return Read-IndexShard (Get-BridgeVault $b) (Get-ArgStr $a 'deviceId') }
    'writeIndexShard' { Write-IndexShard (Get-BridgeVault $b) (Get-ArgStr $a 'deviceId') (Get-ArgStr $a 'text'); return $null }
    'openExternal' { Open-External (Get-ArgStr $a 'target'); return $null }
    default { throw "不明な依頼です: $op" }
  }
}

function Get-BridgeHello($b) {
  $path = Get-BridgeSettingsPath $b
  return [ordered]@{
    version = $b.Version
    machineName = [Environment]::MachineName
    settingsText = if ([IO.File]::Exists($path)) { [IO.File]::ReadAllText($path, $script:Utf8NoBom) } else { $null }
    isMainAppRunning = Test-MainAppRunning
    productName = 'Thinktank Tiny'   # 画面は本体アプリの簡易版と共用。名前はここで名乗る（未設定なら画面が Thinktank Lite を既定にする）
  }
}

# 本体（Thinktank.exe）が同じフォルダを開いていると上書きし合うので、画面で注意を出すために調べる。
function Test-MainAppRunning {
  try { return @(Get-Process -Name 'Thinktank' -ErrorAction SilentlyContinue).Count -gt 0 } catch { return $false }
}

function Open-BridgeVault($b, [string]$root, [bool]$create) {
  if ($create) {
    $full = [IO.Path]::GetFullPath($root)
    if ([IO.Directory]::Exists($full) -and @([IO.Directory]::GetFileSystemEntries($full)).Count -gt 0) {
      throw "空のフォルダを指定してください: $full"
    }
    $v = New-LocalVault $full
  } else {
    $v = Open-Vault $root
  }
  $b.Vault = $v
  $b.ListCache = New-ThinkListCache $b.DataDir $v.Root   # 前回の一覧結果を引き継ぎ、変わったファイルだけ読み直す
  return [ordered]@{ root = $v.Root; kind = $v.Kind; thinksDir = $v.ThinksDir; hasIndex = ($null -ne $v.IndexDir) }
}

function Read-BridgeThink($b, [string]$id) {
  $v = Get-BridgeVault $b
  $r = Read-ThinkMd $v $id
  if ($null -eq $r) { return $null }
  return [ordered]@{ md = $r.md; support = (Read-ThinkSupport $v $id); mtimeMs = $r.mtimeMs }
}

function Get-BridgeVault($b) {
  if ($null -eq $b.Vault) { throw 'フォルダが開かれていません。' }
  return $b.Vault
}

# http(s)/mailto の URL と、実在するファイル・フォルダだけを開く（任意のコマンドを起動させない）。
function Open-External([string]$target) {
  $t = ("$target").Trim()
  $uri = $null
  $ok = [Uri]::TryCreate($t, [UriKind]::Absolute, [ref]$uri)
  if ($ok -and ($uri.Scheme -in @([Uri]::UriSchemeHttp, [Uri]::UriSchemeHttps, [Uri]::UriSchemeMailto))) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = $uri.AbsoluteUri; UseShellExecute = $true }) | Out-Null
    return
  }
  if ($uri -and $uri.IsFile) { $t = $uri.LocalPath }
  if ([IO.Directory]::Exists($t)) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = 'explorer.exe'; Arguments = "`"$t`""; UseShellExecute = $false }) | Out-Null
    return
  }
  if ([IO.File]::Exists($t)) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = $t; UseShellExecute = $true }) | Out-Null
    return
  }
  throw "開けません（URL でも実在するパスでもありません）: $t"
}

# ── 依頼の引数の取り出し（JavaScriptSerializer は JSON オブジェクトを Dictionary、配列を object[] にする）──
function Get-ArgStr($a, [string]$key) {
  if ($null -eq $a -or -not $a.ContainsKey($key) -or $null -eq $a[$key]) { return '' }
  return [Convert]::ToString($a[$key], [Globalization.CultureInfo]::InvariantCulture)
}
function Get-ArgStrOrNull($a, [string]$key) {
  if ($null -eq $a -or -not $a.ContainsKey($key) -or $null -eq $a[$key]) { return $null }
  return [Convert]::ToString($a[$key], [Globalization.CultureInfo]::InvariantCulture)
}
function Get-ArgInt($a, [string]$key) {
  if ($null -eq $a -or -not $a.ContainsKey($key) -or $null -eq $a[$key]) { return $null }
  try { return [int]$a[$key] } catch { return $null }
}
function Get-ArgBool($a, [string]$key) {
  return $null -ne $a -and $a.ContainsKey($key) -and ($a[$key] -is [bool]) -and $a[$key]
}
function Get-ArgStrList($a, [string]$key) {
  $list = [System.Collections.Generic.List[string]]::new()
  if ($null -eq $a -or -not $a.ContainsKey($key)) { return $list }
  $v = $a[$key]
  if (($v -is [string]) -or -not ($v -is [System.Collections.IEnumerable])) { return $list }
  foreach ($item in $v) { if ($null -ne $item) { $list.Add([Convert]::ToString($item, [Globalization.CultureInfo]::InvariantCulture)) } }
  return $list
}
function Get-ArgId($a) {
  $id = Get-ArgStr $a 'id'
  if (-not (Test-SafeId $id)) { throw "不正な thinkid です: $id" }
  return $id
}
