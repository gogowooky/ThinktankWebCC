# VaultFiles.ps1
# ThinkファイルFolder の .md / .support.json の読み書き。lite の LiteVaultFiles.cs と同じ置き方・退避名にする。
# C# をコンパイルしない（Add-Type -TypeDefinition を使わない）ので、上書きは MoveFileEx の代わりに
# .NET Framework の [IO.File]::Replace を使う（どちらも書きかけの .md を残さず置き換える）。

Set-StrictMode -Version Latest

$script:SafeIdRe = [regex]'^[A-Za-z0-9_-]{1,200}$'   # 本体 shared/vaultFormat.ts SAFE_ID_RE と同じ
$script:Utf8NoBom = [Text.UTF8Encoding]::new($false)
$script:Epoch = [datetime]::new(1970, 1, 1, 0, 0, 0, [DateTimeKind]::Utc)
$script:HeadLimitChars = 32 * 1024

function Test-SafeId([string]$id) { return $null -ne $id -and $script:SafeIdRe.IsMatch($id) }

function ConvertTo-EpochMs([datetime]$utc) {
  return [Math]::Floor(($utc.ToUniversalTime() - $script:Epoch).TotalMilliseconds)
}

# 本体 appMode.cjs / vaultEngine.cjs getVaultDir と同じ規則で、フォルダの種類と置き場を決める。
# 返り値は Root/Kind/ThinksDir/TrashDir/IndexDir を持つ PSCustomObject。
function Open-Vault([string]$root) {
  if ([string]::IsNullOrEmpty($root)) { throw 'フォルダが指定されていません。' }
  $full = [IO.Path]::GetFullPath($root)
  if (-not [IO.Directory]::Exists($full)) { throw "フォルダがありません: $full" }
  $parentOfThinks = [IO.Path]::GetDirectoryName($full)
  if (([IO.Path]::GetFileName($full)).Equals('thinks', [StringComparison]::OrdinalIgnoreCase) -and $parentOfThinks -and
      ([IO.Directory]::Exists([IO.Path]::Combine($parentOfThinks, 'system')) -or [IO.Directory]::Exists([IO.Path]::Combine($parentOfThinks, 'trash')))) {
    $full = $parentOfThinks
  }

  $v = [PSCustomObject]@{ Root = $full; Kind = $null; ThinksDir = $null; TrashDir = $null; IndexDir = $null }
  if ([IO.Directory]::Exists([IO.Path]::Combine($full, 'thinks'))) {
    $v.Kind = 'local'; $v.ThinksDir = [IO.Path]::Combine($full, 'thinks')
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IndexDir = [IO.Path]::Combine($full, 'system', 'index')
  } elseif (([IO.Path]::GetFileName($full)).Equals('vault_ver2', [StringComparison]::OrdinalIgnoreCase)) {
    $parent = [IO.Path]::GetDirectoryName($full)
    $v.Kind = 'backup'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($parent, 'trash'); $v.IndexDir = [IO.Path]::Combine($parent, '.thinktank', 'index')
  } elseif ([IO.Directory]::Exists([IO.Path]::Combine($full, 'vault_ver2'))) {
    $v.Kind = 'backup'; $v.ThinksDir = [IO.Path]::Combine($full, 'vault_ver2')
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IndexDir = [IO.Path]::Combine($full, '.thinktank', 'index')
  } elseif ([IO.Directory]::Exists([IO.Path]::Combine($full, '.thinktank'))) {
    $v.Kind = 'backup'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IndexDir = [IO.Path]::Combine($full, '.thinktank', 'index')
  } else {
    $v.Kind = 'plain'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IndexDir = $null
  }
  return $v
}

# 空のフォルダを、本体のローカル運用と同じ構成（appMode.cjs LOCAL_SUBDIRS）にする。
function New-LocalVault([string]$root) {
  $full = [IO.Path]::GetFullPath($root)
  foreach ($sub in @('thinks', 'snapshots', 'trash', 'system\index')) {
    [void][IO.Directory]::CreateDirectory([IO.Path]::Combine($full, $sub))
  }
  return Open-Vault $full
}

# frontmatter と本文の1行目までを返す（一覧に要るのはタイトル・種別・日時だけ）。
function Read-ThinkHead([string]$path) {
  $r = [IO.StreamReader]::new($path, $script:Utf8NoBom, $true)
  try {
    $sb = [Text.StringBuilder]::new()
    $first = $r.ReadLine()
    if ($null -eq $first) { return '' }
    [void]$sb.Append($first).Append("`n")
    if ($first.TrimEnd("`r") -ne '---') { return $sb.ToString() }
    $closed = $false
    while ($null -ne ($line = $r.ReadLine())) {
      [void]$sb.Append($line).Append("`n")
      if ($closed) { break }
      if ($line.TrimEnd("`r") -eq '---') { $closed = $true }
      if ($sb.Length -gt $script:HeadLimitChars) { break }
    }
    return $sb.ToString()
  } finally { $r.Dispose() }
}

# 一覧。各 .md のタイトル行までと更新時刻・サイズ・support の有無を返す（ThinkFileHead の並び）。
function Get-ThinkList($vault) {
  $files = [IO.Directory]::GetFiles($vault.ThinksDir, '*.md')
  $supports = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($s in [IO.Directory]::GetFiles($vault.ThinksDir, '*.support.json')) {
    $name = [IO.Path]::GetFileName($s)
    [void]$supports.Add($name.Substring(0, $name.Length - '.support.json'.Length))
  }
  $result = [System.Collections.ArrayList]::new()
  foreach ($path in $files) {
    $id = [IO.Path]::GetFileNameWithoutExtension($path)
    if (-not (Test-SafeId $id)) { continue }   # 同期ソフトの衝突コピーや ThinkID でない名前は出さない
    try {
      $fi = [IO.FileInfo]::new($path)
      [void]$result.Add([ordered]@{
        id = $id
        head = Read-ThinkHead $path
        mtimeMs = ConvertTo-EpochMs $fi.LastWriteTimeUtc
        size = $fi.Length
        hasSupport = $supports.Contains($id)
      })
    } catch [IO.IOException] { } catch [UnauthorizedAccessException] { }
  }
  return $result
}

function Get-MdPath($vault, [string]$id) {
  if (-not (Test-SafeId $id)) { throw "不正な thinkid です: $id" }
  return [IO.Path]::Combine($vault.ThinksDir, "$id.md")
}
function Get-SupportPath($vault, [string]$id) {
  if (-not (Test-SafeId $id)) { throw "不正な thinkid です: $id" }
  return [IO.Path]::Combine($vault.ThinksDir, "$id.support.json")
}

# md / support が null のときはそのファイルに触れない（折り畳みだけの保存で .md の更新時刻を変えない）。
function Write-Think($vault, [string]$id, $md, $support) {
  Assert-Writable $vault
  [void][IO.Directory]::CreateDirectory($vault.ThinksDir)
  if ($null -ne $md) { Write-AtomicFile (Get-MdPath $vault $id) $md }
  if ($null -ne $support) { Write-AtomicFile (Get-SupportPath $vault $id) $support }
  return ConvertTo-EpochMs ([IO.File]::GetLastWriteTimeUtc((Get-MdPath $vault $id)))
}

function Read-ThinkMd($vault, [string]$id) {
  $path = Get-MdPath $vault $id
  if (-not [IO.File]::Exists($path)) { return $null }
  return [PSCustomObject]@{
    md = [IO.File]::ReadAllText($path, $script:Utf8NoBom)
    mtimeMs = ConvertTo-EpochMs ([IO.File]::GetLastWriteTimeUtc($path))
  }
}
function Read-ThinkSupport($vault, [string]$id) {
  $path = Get-SupportPath $vault $id
  if ([IO.File]::Exists($path)) { return [IO.File]::ReadAllText($path, $script:Utf8NoBom) } else { return $null }
}

# 本体の deleteRecord と同じく、消さずに trash/<id>.deleted-<日時>.md へ移す。
function Move-ThinkToTrash($vault, [string]$id) {
  Assert-Writable $vault
  [void][IO.Directory]::CreateDirectory($vault.TrashDir)
  $md = Get-MdPath $vault $id
  $sup = Get-SupportPath $vault $id
  if ([IO.File]::Exists($md)) { [IO.File]::Move($md, (Get-TrashPath $vault $id 'deleted' '.md')) }
  if ([IO.File]::Exists($sup)) { [IO.File]::Move($sup, (Get-TrashPath $vault $id 'deleted' '.support.json')) }
}

# 上書きされる側の版を trash/<id>.<理由>-<日時>.md に写して残す（本体の stashCurrentVersion と同じ）。
function Copy-ThinkToTrash($vault, [string]$id, [string]$reason) {
  Assert-Writable $vault
  $md = Get-MdPath $vault $id
  if (-not [IO.File]::Exists($md)) { return $false }
  [void][IO.Directory]::CreateDirectory($vault.TrashDir)
  [IO.File]::Copy($md, (Get-TrashPath $vault $id $reason '.md'))
  $sup = Get-SupportPath $vault $id
  if ([IO.File]::Exists($sup)) { [IO.File]::Copy($sup, (Get-TrashPath $vault $id $reason '.support.json')) }
  return $true
}

function Read-IndexShard($vault, [string]$deviceId) {
  $path = Get-ShardPath $vault $deviceId
  if ($path -and [IO.File]::Exists($path)) { return [IO.File]::ReadAllText($path, $script:Utf8NoBom) } else { return $null }
}
# 本体が「別の端末の更新」として一覧へ取り込めるよう、索引シャードを書く。
function Write-IndexShard($vault, [string]$deviceId, [string]$text) {
  Assert-Writable $vault
  $path = Get-ShardPath $vault $deviceId
  if ($null -eq $path) { return }
  [void][IO.Directory]::CreateDirectory($vault.IndexDir)
  Write-AtomicFile $path $text
}

function Assert-Writable($vault) {
  if ($vault.Kind -eq 'backup') { throw 'Markdownバックアップは閲覧専用です。' }
}
function Get-ShardPath($vault, [string]$deviceId) {
  if ($null -eq $vault.IndexDir -or -not (Test-SafeId $deviceId)) { return $null }
  return [IO.Path]::Combine($vault.IndexDir, "shard-$deviceId.json")
}
function Get-TrashPath($vault, [string]$id, [string]$reason, [string]$ext) {
  $stamp = [datetime]::UtcNow.ToString("yyyy-MM-dd'T'HH-mm-ss-fff'Z'")   # 本体 helpers.cjs fileTimestamp と同じ
  $safeReason = if (Test-SafeId $reason) { $reason } else { 'tiny' }
  $baseName = [IO.Path]::Combine($vault.TrashDir, "$id.$safeReason-$stamp")
  $candidate = "$baseName$ext"
  for ($n = 1; [IO.File]::Exists($candidate); $n++) { $candidate = "$baseName-$n$ext" }
  return $candidate
}

# 一時ファイルに書いてから置き換える（書きかけの .md を残さない）。
# .NET Framework の File.Move は上書きできないので、既存があれば File.Replace（原子的置換）、無ければ Move。
function Write-AtomicFile([string]$target, [string]$content) {
  $dir = [IO.Path]::GetDirectoryName($target)
  $tmp = [IO.Path]::Combine($dir, '.' + [IO.Path]::GetFileName($target) + '.' + $PID + '.' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.tmp')
  [IO.File]::WriteAllText($tmp, $content, $script:Utf8NoBom)
  try {
    if (-not [IO.File]::Exists($target)) {
      [IO.File]::Move($tmp, $target)
    } else {
      # .NET Framework の File.Move は上書きできないので File.Replace（原子的置換）を使う。
      # 置換に失敗する環境では、元を消してから移す（原子的ではないが、tmp は必ず完成済み）。
      try { [IO.File]::Replace($tmp, $target, $null) }
      catch { [IO.File]::Delete($target); [IO.File]::Move($tmp, $target) }
    }
  } catch {
    try { [IO.File]::Delete($tmp) } catch [IO.IOException] { }
    throw [IO.IOException]::new("保存できませんでした: $target`n$($_.Exception.Message)")
  }
}
