# VaultSearch.ps1
# ThinktankPSCC のローカル本文検索（frontmatter を除いた小文字照合）。

Set-StrictMode -Version Latest

$script:SafeIdRe = [regex]'^[A-Za-z0-9_-]{1,200}$'

function Remove-PsccFrontmatter([string]$raw) {
  if (-not ($raw.StartsWith("---`n", [StringComparison]::Ordinal) -or $raw.StartsWith("---`r`n", [StringComparison]::Ordinal))) { return $raw }
  $pos = $raw.IndexOf("`n") + 1
  while ($pos -le $raw.Length) {
    $nextNl = $raw.IndexOf("`n", $pos)
    $lineEnd = if ($nextNl -lt 0) { $raw.Length } else { $nextNl }
    $line = $raw.Substring($pos, $lineEnd - $pos)
    if ($line.EndsWith("`r", [StringComparison]::Ordinal)) { $line = $line.Substring(0, $line.Length - 1) }
    if ($line -eq '---') { if ($nextNl -lt 0) { return '' } else { return $raw.Substring($nextNl + 1) } }
    if ($nextNl -lt 0) { break }
    $pos = $nextNl + 1
  }
  return $raw
}

function Get-PsccBodyMatches {
  param(
    [Parameter(Mandatory)][string]$ThinksDir,
    [Parameter(Mandatory)][AllowEmptyCollection()][AllowEmptyString()][string[]]$Terms
  )
  $result = @{}
  $count = [Math]::Min($Terms.Count, 32)
  if ($count -eq 0 -or -not (Test-Path -LiteralPath $ThinksDir -PathType Container)) { return $result }

  $lowered = New-Object 'string[]' $count
  for ($k = 0; $k -lt $count; $k++) { $lowered[$k] = ("$($Terms[$k])").ToLowerInvariant() }
  $nonEmpty = @($lowered | Where-Object { $_.Length -gt 0 })
  if ($nonEmpty.Count -eq 0) { return $result }

  $pattern = Join-Path $ThinksDir '*.md'
  $candidates = @(
    Select-String -Path $pattern -SimpleMatch -Pattern $nonEmpty -List -ErrorAction SilentlyContinue |
      ForEach-Object { $_.Path }
  )

  $utf8 = [Text.UTF8Encoding]::new($false)
  foreach ($path in $candidates) {
    $id = [IO.Path]::GetFileNameWithoutExtension($path)
    if (-not $script:SafeIdRe.IsMatch($id)) { continue }
    try {
      $raw = [IO.File]::ReadAllText($path, $utf8)
    } catch [IO.IOException] { continue } catch [UnauthorizedAccessException] { continue }
    $body = (Remove-PsccFrontmatter $raw).ToLowerInvariant()
    $hits = [System.Collections.Generic.List[int]]::new()
    for ($k = 0; $k -lt $count; $k++) {
      if ($lowered[$k].Length -eq 0) { continue }
      if ($body.IndexOf($lowered[$k], [StringComparison]::Ordinal) -ge 0) { $hits.Add($k) }
    }
    if ($hits.Count -gt 0) { $result[$id] = $hits.ToArray() }
  }
  return $result
}
