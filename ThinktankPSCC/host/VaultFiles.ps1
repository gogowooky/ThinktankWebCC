# VaultFiles.ps1
# ThinktankPSCC ローカル Vault の .md 読み書きと書き換え前版保存（C# コンパイルなし）。
# 上書きは P/Invoke を使わず .NET Framework の [IO.File]::Replace を使い、書きかけを残さない。
# 6,000件規模の Vault でも高速に一覧取得できるよう EnumerateFiles + 4KB一括読込 + ローカルメタデータキャッシュを備える。

Set-StrictMode -Version Latest

$script:SafeIdRe = [regex]'^[A-Za-z0-9_-]{1,200}$'
$script:Utf8NoBom = [Text.UTF8Encoding]::new($false)
$script:Epoch = [datetime]::new(1970, 1, 1, 0, 0, 0, [DateTimeKind]::Utc)
$script:EpochTicks = $script:Epoch.Ticks
$script:HeadLimitChars = 32 * 1024

function Test-SafeId([string]$id) {
  return $null -ne $id -and $script:SafeIdRe.IsMatch($id)
}

function ConvertTo-EpochMs([datetime]$utc) {
  return [long][Math]::Floor(($utc.ToUniversalTime().Ticks - $script:EpochTicks) / 10000.0)
}

function Open-PsccVault([string]$root) {
  if ([string]::IsNullOrEmpty($root)) { throw 'Vaultフォルダが指定されていません。' }
  $full = [IO.Path]::GetFullPath($root)
  if (-not [IO.Directory]::Exists($full)) { throw "フォルダがありません: $full" }

  $parentOfThinks = [IO.Path]::GetDirectoryName($full)
  if (([IO.Path]::GetFileName($full)).Equals('thinks', [StringComparison]::OrdinalIgnoreCase) -and $parentOfThinks -and
      ([IO.Directory]::Exists([IO.Path]::Combine($parentOfThinks, 'system')) -or [IO.Directory]::Exists([IO.Path]::Combine($parentOfThinks, 'trash')))) {
    $full = $parentOfThinks
  }

  $v = [PSCustomObject]@{ Root = $full; Kind = $null; ThinksDir = $null; TrashDir = $null; IsReadOnly = $false }
  if ([IO.Directory]::Exists([IO.Path]::Combine($full, 'thinks'))) {
    $v.Kind = 'local'; $v.ThinksDir = [IO.Path]::Combine($full, 'thinks')
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IsReadOnly = $false
  } elseif (([IO.Path]::GetFileName($full)).Equals('vault_ver2', [StringComparison]::OrdinalIgnoreCase)) {
    $parent = [IO.Path]::GetDirectoryName($full)
    $v.Kind = 'backup'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($parent, 'trash'); $v.IsReadOnly = $true
  } elseif ([IO.Directory]::Exists([IO.Path]::Combine($full, 'vault_ver2'))) {
    $v.Kind = 'backup'; $v.ThinksDir = [IO.Path]::Combine($full, 'vault_ver2')
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IsReadOnly = $true
  } elseif ([IO.Directory]::Exists([IO.Path]::Combine($full, '.thinktank'))) {
    $v.Kind = 'backup'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IsReadOnly = $true
  } else {
    $v.Kind = 'plain'; $v.ThinksDir = $full
    $v.TrashDir = [IO.Path]::Combine($full, 'trash'); $v.IsReadOnly = $false
  }
  return $v
}

function New-PsccLocalVault([string]$root) {
  $full = [IO.Path]::GetFullPath($root)
  foreach ($sub in @('thinks', 'snapshots', 'trash', 'system\index')) {
    [void][IO.Directory]::CreateDirectory([IO.Path]::Combine($full, $sub))
  }
  return Open-PsccVault $full
}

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

function Read-ThinkHeadFast([string]$path, [byte[]]$buf) {
  $fs = [IO.FileStream]::new($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $n = $fs.Read($buf, 0, $buf.Length)
  } finally {
    $fs.Dispose()
  }
  if ($n -le 0) { return '' }

  $off = 0
  if ($n -ge 3 -and $buf[0] -eq 0xEF -and $buf[1] -eq 0xBB -and $buf[2] -eq 0xBF) {
    $off = 3
  }
  if ($off -ge $n) { return '' }

  $text = $script:Utf8NoBom.GetString($buf, $off, $n - $off)
  $nl = $text.IndexOf("`n")
  if ($nl -lt 0) {
    if ($n -eq $buf.Length) { return Read-ThinkHead $path }
    return $text + "`n"
  }

  $firstLine = $text.Substring(0, $nl)
  if ($firstLine.EndsWith("`r", [StringComparison]::Ordinal)) {
    $firstLine = $firstLine.Substring(0, $firstLine.Length - 1)
  }
  if ($firstLine -ne '---') {
    return $firstLine + "`n"
  }

  # Scan for closing '---' plus one body line after it (matching Read-ThinkHead semantics)
  $pos = $nl + 1
  $closed = $false
  while ($pos -lt $text.Length) {
    $nextNl = $text.IndexOf("`n", $pos)
    if ($nextNl -lt 0) {
      if ($n -eq $buf.Length) { return Read-ThinkHead $path }
      return $text + "`n"
    }
    if ($closed) {
      return $text.Substring(0, $nextNl + 1)
    }
    $len = $nextNl - $pos
    if ($len -gt 0 -and $text[$nextNl - 1] -eq "`r") { $len-- }
    if ($len -eq 3 -and $text[$pos] -eq '-' -and $text[$pos + 1] -eq '-' -and $text[$pos + 2] -eq '-') {
      $closed = $true
    }
    $pos = $nextNl + 1
  }

  if ($n -eq $buf.Length) { return Read-ThinkHead $path }
  return $text
}

function Get-PsccVaultCachePath([string]$cacheDir, [string]$thinksDir) {
  if ([string]::IsNullOrWhiteSpace($cacheDir)) { return '' }
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $bytes = $script:Utf8NoBom.GetBytes(([IO.Path]::GetFullPath($thinksDir)).ToLowerInvariant())
    $hashBytes = $sha.ComputeHash($bytes)
    $hex = ([BitConverter]::ToString($hashBytes)).Replace('-', '').Substring(0, 16).ToLowerInvariant()
    return [IO.Path]::Combine($cacheDir, "think-index-v1-$hex.tsv")
  } finally {
    $sha.Dispose()
  }
}

function Get-PsccThinkList($vault, [string]$cacheDir = '') {
  if (-not [IO.Directory]::Exists($vault.ThinksDir)) { return ,@() }

  $utf8 = $script:Utf8NoBom
  $safeIdRe = $script:SafeIdRe
  $epochTicks = $script:EpochTicks
  $cachePath = Get-PsccVaultCachePath $cacheDir $vault.ThinksDir
  $cache = [System.Collections.Hashtable]::new([StringComparer]::Ordinal)

  if ($cachePath -and [IO.File]::Exists($cachePath)) {
    try {
      $sr = [IO.StreamReader]::new($cachePath, $utf8, $true)
      try {
        $header = $sr.ReadLine()
        if ($header -eq '#v1') {
          while ($null -ne ($line = $sr.ReadLine())) {
            $t1 = $line.IndexOf("`t")
            if ($t1 -le 0) { continue }
            $t2 = $line.IndexOf("`t", $t1 + 1)
            if ($t2 -le $t1) { continue }
            $t3 = $line.IndexOf("`t", $t2 + 1)
            if ($t3 -le $t2) { continue }
            $cid = $line.Substring(0, $t1)
            $cmtime = [long]$line.Substring($t1 + 1, $t2 - $t1 - 1)
            $csize = [long]$line.Substring($t2 + 1, $t3 - $t2 - 1)
            $cb64 = $line.Substring($t3 + 1)
            $cache[$cid] = @($cmtime, $csize, $cb64)
          }
        }
      } finally {
        $sr.Dispose()
      }
    } catch {
      $cache.Clear()
    }
  }

  $result = [System.Collections.ArrayList]::new()
  $cacheDirty = $false
  $nextLines = if ($cachePath) { [System.Text.StringBuilder]::new(65536) } else { $null }
  if ($null -ne $nextLines) { [void]$nextLines.Append("#v1`n") }
  $buf = New-Object 'byte[]' 4096
  $dirInfo = [IO.DirectoryInfo]::new($vault.ThinksDir)

  foreach ($fi in $dirInfo.EnumerateFiles('*.md')) {
    $name = $fi.Name
    if ($name.Length -le 3 -or -not $name.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase)) { continue }
    $id = $name.Substring(0, $name.Length - 3)
    if (-not $safeIdRe.IsMatch($id)) { continue }

    try {
      $mtimeMs = [long][Math]::Floor(($fi.LastWriteTimeUtc.Ticks - $epochTicks) / 10000.0)
      $size = [long]$fi.Length
      $head = $null
      $headB64 = $null

      if ($cache.Count -gt 0 -and $cache.ContainsKey($id)) {
        $cachedEntry = $cache[$id]
        if ($null -ne $cachedEntry -and $cachedEntry[0] -eq $mtimeMs -and $cachedEntry[1] -eq $size) {
          try {
            $headB64 = [string]$cachedEntry[2]
            $head = if ($headB64.Length -gt 0) { $utf8.GetString([Convert]::FromBase64String($headB64)) } else { '' }
          } catch {
            $head = $null
            $headB64 = $null
          }
        }
      }

      if ($null -eq $head) {
        $head = Read-ThinkHeadFast $fi.FullName $buf
        $cacheDirty = $true
        if ($null -ne $nextLines) {
          $headB64 = if ($head.Length -gt 0) { [Convert]::ToBase64String($utf8.GetBytes($head)) } else { '' }
        }
      }

      if ($null -ne $nextLines) {
        [void]$nextLines.Append($id).Append("`t").Append($mtimeMs).Append("`t").Append($size).Append("`t").Append($headB64).Append("`n")
      }

      [void]$result.Add(@{
        id = $id
        head = $head
        mtimeMs = $mtimeMs
        size = $size
      })
    } catch [IO.IOException] { } catch [UnauthorizedAccessException] { }
  }

  if ($cachePath -and ($cacheDirty -or $result.Count -ne $cache.Count)) {
    try {
      Write-PsccAtomicFile $cachePath $nextLines.ToString()
    } catch { }
  }

  return ,$result
}

function Get-MdPath($vault, [string]$id) {
  if (-not (Test-SafeId $id)) { throw "不正な thinkid です: $id" }
  $candidate = [IO.Path]::GetFullPath([IO.Path]::Combine($vault.ThinksDir, "$id.md"))
  $baseFull = [IO.Path]::GetFullPath($vault.ThinksDir).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  if (-not $candidate.StartsWith($baseFull, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Vault外のパスは操作できません: $id"
  }
  return $candidate
}

function Assert-PsccWritable($vault) {
  if ($vault.IsReadOnly) { throw 'このVaultは閲覧専用です。' }
}

function Read-PsccThinkMd($vault, [string]$id) {
  $path = Get-MdPath $vault $id
  if (-not [IO.File]::Exists($path)) { return $null }
  return [ordered]@{
    md = [IO.File]::ReadAllText($path, $script:Utf8NoBom)
    mtimeMs = ConvertTo-EpochMs ([IO.File]::GetLastWriteTimeUtc($path))
  }
}

function Read-PsccThinksBatch($vault, $ids) {
  $out = @{}
  if ($null -eq $ids) { return $out }
  $utf8 = $script:Utf8NoBom
  $safeIdRe = $script:SafeIdRe
  $epochTicks = $script:EpochTicks
  $baseFull = [IO.Path]::GetFullPath($vault.ThinksDir).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  foreach ($rawId in $ids) {
    $id = [string]$rawId
    if (-not $safeIdRe.IsMatch($id)) { continue }
    $candidate = [IO.Path]::GetFullPath([IO.Path]::Combine($vault.ThinksDir, "$id.md"))
    if (-not $candidate.StartsWith($baseFull, [StringComparison]::OrdinalIgnoreCase)) { continue }
    if (-not [IO.File]::Exists($candidate)) { continue }
    try {
      $out[$id] = @{
        md = [IO.File]::ReadAllText($candidate, $utf8)
        mtimeMs = [long][Math]::Floor(([IO.File]::GetLastWriteTimeUtc($candidate).Ticks - $epochTicks) / 10000.0)
      }
    } catch [IO.IOException] { } catch [UnauthorizedAccessException] { }
  }
  return $out
}

function Get-TrashPath($vault, [string]$id, [string]$reason, [string]$ext) {
  $stamp = [datetime]::UtcNow.ToString("yyyy-MM-dd'T'HH-mm-ss-fff'Z'")
  $safeReason = if (Test-SafeId $reason) { $reason } else { 'before-update' }
  $baseName = [IO.Path]::Combine($vault.TrashDir, "$id.$safeReason-$stamp")
  $candidate = "$baseName$ext"
  for ($n = 1; [IO.File]::Exists($candidate); $n++) { $candidate = "$baseName-$n$ext" }
  return $candidate
}

function Copy-PsccThinkToTrash($vault, [string]$id, [string]$reason) {
  Assert-PsccWritable $vault
  $md = Get-MdPath $vault $id
  if (-not [IO.File]::Exists($md)) { return $null }
  [void][IO.Directory]::CreateDirectory($vault.TrashDir)
  $dest = Get-TrashPath $vault $id $reason '.md'
  [IO.File]::Copy($md, $dest)
  return [IO.Path]::GetFileName($dest)
}

function Write-PsccAtomicFile([string]$target, [string]$content) {
  $dir = [IO.Path]::GetDirectoryName($target)
  [void][IO.Directory]::CreateDirectory($dir)
  $tmp = [IO.Path]::Combine($dir, '.' + [IO.Path]::GetFileName($target) + '.' + $PID + '.' + [Guid]::NewGuid().ToString('N').Substring(0, 8) + '.tmp')
  [IO.File]::WriteAllText($tmp, $content, $script:Utf8NoBom)
  try {
    if (-not [IO.File]::Exists($target)) {
      [IO.File]::Move($tmp, $target)
    } else {
      try { [IO.File]::Replace($tmp, $target, $null) }
      catch { [IO.File]::Delete($target); [IO.File]::Move($tmp, $target) }
    }
  } catch {
    try { [IO.File]::Delete($tmp) } catch [IO.IOException] { }
    throw [IO.IOException]::new("保存できませんでした: $target`n$($_.Exception.Message)")
  }
}

function Write-PsccThink($vault, [string]$id, [string]$md, [bool]$backupBeforeOverwrite = $true) {
  Assert-PsccWritable $vault
  $path = Get-MdPath $vault $id
  $backupFile = $null
  if ($backupBeforeOverwrite -and [IO.File]::Exists($path)) {
    $backupFile = Copy-PsccThinkToTrash $vault $id 'ui-before-save'
  }
  Write-PsccAtomicFile $path $md
  return [ordered]@{
    mtimeMs = ConvertTo-EpochMs ([IO.File]::GetLastWriteTimeUtc($path))
    backupFile = $backupFile
  }
}

function Test-SafeHtmlRelPath([string]$relPath) {
  if ([string]::IsNullOrWhiteSpace($relPath)) { return $false }
  $norm = $relPath.Trim().Replace('\', '/')
  if ($norm.StartsWith('./')) { $norm = $norm.Substring(2) }
  if ($norm.Contains([char]0) -or $norm.StartsWith('/') -or $norm -match '^[A-Za-z]:' -or $norm -match '^[A-Za-z][A-Za-z0-9+.-]*://') {
    return $false
  }
  $parts = $norm.Split('/', [StringSplitOptions]::RemoveEmptyEntries)
  if ($parts.Length -eq 0) { return $false }
  foreach ($p in $parts) {
    if ($p -eq '..' -or $p -eq '.') { return $false }
  }
  return ($norm -match '\.html?$')
}

function Get-HtmlPath($vault, [string]$relPath) {
  if (-not (Test-SafeHtmlRelPath $relPath)) {
    throw "Vault外のHTMLパスまたは非対応拡張子は拒否されました: $relPath"
  }
  $norm = $relPath.Trim().Replace('\', '/')
  if ($norm.StartsWith('./')) { $norm = $norm.Substring(2) }
  $fullBase = [IO.Path]::GetFullPath($vault.Root).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  $candidate = [IO.Path]::GetFullPath([IO.Path]::Combine($vault.Root, $norm.Replace('/', [IO.Path]::DirectorySeparatorChar)))
  if (-not $candidate.StartsWith($fullBase, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Vault外のHTMLパスは操作できません: $relPath"
  }
  if ([IO.File]::Exists($candidate)) {
    $attrs = [IO.File]::GetAttributes($candidate)
    if (($attrs -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
      throw "シンボリックリンク経由のHTML読み込みは拒否されました: $relPath"
    }
  }
  return @{ FullPath = $candidate; RelPath = $norm }
}

function Get-PsccHtmlList($vault) {
  if (-not [IO.Directory]::Exists($vault.Root)) { return ,@() }
  $fullBase = [IO.Path]::GetFullPath($vault.Root).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
  $result = [System.Collections.ArrayList]::new()
  # Skip Think .md directories (thinks/vault_ver2) and internal/backup dirs to avoid scanning thousands of .md files
  $skipSet = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($s in @('thinks', 'vault_ver2', 'trash', '.thinktank', '.thinktank-pscc', 'snapshots', 'system', 'node_modules', '.git')) {
    [void]$skipSet.Add($s)
  }
  $epochTicks = $script:EpochTicks
  $queue = [System.Collections.Generic.Queue[string]]::new()
  $queue.Enqueue($vault.Root)
  while ($queue.Count -gt 0) {
    $dir = $queue.Dequeue()
    try {
      $diRoot = [IO.DirectoryInfo]::new($dir)
      foreach ($sub in $diRoot.EnumerateDirectories()) {
        if ($skipSet.Contains($sub.Name)) { continue }
        if (($sub.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
        $queue.Enqueue($sub.FullName)
      }
      foreach ($fi in $diRoot.EnumerateFiles()) {
        $ext = $fi.Extension
        if (-not ($ext.Equals('.html', [StringComparison]::OrdinalIgnoreCase) -or $ext.Equals('.htm', [StringComparison]::OrdinalIgnoreCase))) { continue }
        if (($fi.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { continue }
        $full = [IO.Path]::GetFullPath($fi.FullName)
        if (-not $full.StartsWith($fullBase, [StringComparison]::OrdinalIgnoreCase)) { continue }
        $rel = $full.Substring($fullBase.Length).Replace('\', '/')
        if (-not (Test-SafeHtmlRelPath $rel)) { continue }
        [void]$result.Add(@{
          path = $rel
          name = $fi.Name
          size = [long]$fi.Length
          mtimeMs = [long][Math]::Floor(($fi.LastWriteTimeUtc.Ticks - $epochTicks) / 10000.0)
        })
      }
    } catch [IO.IOException] { } catch [UnauthorizedAccessException] { }
  }
  return ,$result
}

function Read-PsccHtmlFile($vault, [string]$relPath) {
  $resolved = Get-HtmlPath $vault $relPath
  if (-not [IO.File]::Exists($resolved.FullPath)) { return $null }
  return [ordered]@{
    path = $resolved.RelPath
    html = [IO.File]::ReadAllText($resolved.FullPath, $script:Utf8NoBom)
    mtimeMs = ConvertTo-EpochMs ([IO.File]::GetLastWriteTimeUtc($resolved.FullPath))
  }
}
