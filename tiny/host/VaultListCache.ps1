# VaultListCache.ps1
# Think 一覧（各 .md の先頭部分・更新時刻・サイズ）のキャッシュと差分更新。
# 数千件の一覧が遅いのは、毎回 全ファイルを開いて先頭を読むため（ウイルス対策・同期フォルダでは特に）。
# そこで「パス＋更新時刻＋サイズ」が前回と同じファイルは開かず、前回の先頭部分を使い回す。
# 前回の結果はユーザーのデータフォルダに保存し、次の起動でも使う（起動直後の一覧取得が主な効き先）。
# 列挙は DirectoryInfo.EnumerateFiles を使う: 更新時刻とサイズが列挙の結果に付いてくるので、1件ずつ stat や open をしない。
# 保存形式は C# の JSON 部品に頼らない行テキスト（先頭部分に改行があるので base64）。Windows PowerShell 5.1 / 7 のどちらでも読める。
# changeable: 更新時刻とサイズが同じまま中身だけ変わったファイルは検出できない（全文検索の本文キャッシュと同じ割り切り）。

Set-StrictMode -Version Latest

$script:ListCacheMagic = 'TTLC1'

function Get-ThinkListCacheFile([string]$dataDir, [string]$root) {
  $sha = [Security.Cryptography.SHA1]::Create()
  try {
    $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant()))
  } finally { $sha.Dispose() }
  $hex = ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant().Substring(0, 16)
  return [IO.Path]::Combine($dataDir, 'listcache', "$hex.txt")
}

# 前回の結果を読む。壊れていたり版が違ったりしたら空から始める（読み直すだけで害はない）。
function New-ThinkListCache([string]$dataDir, [string]$root) {
  $cache = @{ File = (Get-ThinkListCacheFile $dataDir $root); Entries = @{}; Dirty = $false }
  try {
    if (-not [IO.File]::Exists($cache.File)) { return $cache }
    $lines = [IO.File]::ReadAllLines($cache.File, $script:Utf8NoBom)
    if ($lines.Length -eq 0 -or $lines[0] -ne "$($script:ListCacheMagic)`t$($script:HeadLimitChars)") { return $cache }
    for ($i = 1; $i -lt $lines.Length; $i++) {
      $f = $lines[$i].Split("`t")
      if ($f.Length -ne 5) { continue }
      $head = $script:Utf8NoBom.GetString([Convert]::FromBase64String($f[4]))
      $cache.Entries[$f[0]] = @{
        Key = $f[1]
        Item = [ordered]@{ id = $f[0]; head = $head; mtimeMs = [double]$f[2]; size = [long]$f[3]; hasSupport = $false }
      }
    }
  } catch {
    $cache.Entries = @{}
  }
  return $cache
}

function Save-ThinkListCache($cache) {
  try {
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($cache.File))
    $sb = [Text.StringBuilder]::new()
    [void]$sb.Append($script:ListCacheMagic).Append("`t").Append($script:HeadLimitChars).Append("`n")
    foreach ($id in $cache.Entries.Keys) {
      $e = $cache.Entries[$id]
      $b64 = [Convert]::ToBase64String($script:Utf8NoBom.GetBytes($e.Item.head))
      [void]$sb.Append($id).Append("`t").Append($e.Key).Append("`t").Append($e.Item.mtimeMs.ToString([Globalization.CultureInfo]::InvariantCulture)).Append("`t").Append($e.Item.size).Append("`t").Append($b64).Append("`n")
    }
    Write-AtomicFile $cache.File $sb.ToString()
    $cache.Dirty = $false
  } catch {
    # 保存できなくても一覧は返す（次回また読み直すだけ）
  }
}

# 一覧（ThinkFileHead の並び）。変わったファイルだけ開き、消えたものはキャッシュから外す。
function Get-ThinkListCached($vault, $cache) {
  $dir = [IO.DirectoryInfo]::new($vault.ThinksDir)
  $supports = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($s in $dir.EnumerateFiles('*.support.json')) {
    $name = $s.Name
    [void]$supports.Add($name.Substring(0, $name.Length - '.support.json'.Length))
  }

  $entries = $cache.Entries
  $seen = [System.Collections.Generic.HashSet[string]]::new()
  $result = [System.Collections.ArrayList]::new()
  foreach ($fi in $dir.EnumerateFiles('*.md')) {
    $name = $fi.Name
    if (-not $name.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase)) { continue }
    $id = $name.Substring(0, $name.Length - 3)
    if (-not (Test-SafeId $id)) { continue }   # 同期ソフトの衝突コピーや ThinkID でない名前は出さない
    $utc = $fi.LastWriteTimeUtc
    $key = "$($utc.Ticks):$($fi.Length)"
    $e = if ($entries.ContainsKey($id)) { $entries[$id] } else { $null }
    if ($null -eq $e -or $e.Key -ne $key) {
      try {
        $item = [ordered]@{ id = $id; head = (Read-ThinkHead $fi.FullName); mtimeMs = (ConvertTo-EpochMs $utc); size = $fi.Length; hasSupport = $false }
      } catch [IO.IOException] { continue } catch [UnauthorizedAccessException] { continue }
      $e = @{ Key = $key; Item = $item }
      $entries[$id] = $e
      $cache.Dirty = $true
    }
    [void]$seen.Add($id)
    $e.Item['hasSupport'] = $supports.Contains($id)
    [void]$result.Add($e.Item)
  }

  foreach ($id in @($entries.Keys)) {
    if (-not $seen.Contains($id)) { $entries.Remove($id); $cache.Dirty = $true }
  }
  if ($cache.Dirty) { Save-ThinkListCache $cache }
  return $result
}
