# VaultFiles.ps1
# ThinktankPSCC ローカル Vault の .md 読み書きと書き換え前版保存（C# コンパイルなし）。
# 上書きは P/Invoke を使わず .NET Framework の [IO.File]::Replace を使い、書きかけを残さない。

Set-StrictMode -Version Latest

$script:SafeIdRe = [regex]'^[A-Za-z0-9_-]{1,200}$'
$script:Utf8NoBom = [Text.UTF8Encoding]::new($false)
$script:Epoch = [datetime]::new(1970, 1, 1, 0, 0, 0, [DateTimeKind]::Utc)
$script:HeadLimitChars = 32 * 1024

function Test-SafeId([string]$id) {
  return $null -ne $id -and $script:SafeIdRe.IsMatch($id)
}

function ConvertTo-EpochMs([datetime]$utc) {
  return [Math]::Floor(($utc.ToUniversalTime() - $script:Epoch).TotalMilliseconds)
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

function Get-PsccThinkList($vault) {
  if (-not [IO.Directory]::Exists($vault.ThinksDir)) { return @() }
  $files = [IO.Directory]::GetFiles($vault.ThinksDir, '*.md')
  $result = [System.Collections.ArrayList]::new()
  foreach ($path in $files) {
    $id = [IO.Path]::GetFileNameWithoutExtension($path)
    if (-not (Test-SafeId $id)) { continue }
    try {
      $fi = [IO.FileInfo]::new($path)
      [void]$result.Add([ordered]@{
        id = $id
        head = Read-ThinkHead $path
        mtimeMs = ConvertTo-EpochMs $fi.LastWriteTimeUtc
        size = $fi.Length
      })
    } catch [IO.IOException] { } catch [UnauthorizedAccessException] { }
  }
  return $result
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
