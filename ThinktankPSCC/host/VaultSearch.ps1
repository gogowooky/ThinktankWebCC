# VaultSearch.ps1
# ThinktankPSCC のローカル本文検索（frontmatter を除いた高速大文字小文字無視照合）。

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
  if ($count -eq 0 -or -not [IO.Directory]::Exists($ThinksDir)) { return $result }

  $activeIdx = [System.Collections.Generic.List[int]]::new()
  $activeTerms = [System.Collections.Generic.List[string]]::new()
  for ($k = 0; $k -lt $count; $k++) {
    $t = "$($Terms[$k])"
    if ($t.Length -gt 0) {
      $activeIdx.Add($k)
      $activeTerms.Add($t)
    }
  }
  $activeCount = $activeTerms.Count
  if ($activeCount -eq 0) { return $result }

  $utf8 = [Text.UTF8Encoding]::new($false)
  $safeIdRe = $script:SafeIdRe
  $cmp = [StringComparison]::OrdinalIgnoreCase
  $dirInfo = [IO.DirectoryInfo]::new($ThinksDir)

  foreach ($fi in $dirInfo.EnumerateFiles('*.md')) {
    $name = $fi.Name
    if ($name.Length -le 3 -or -not $name.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase)) { continue }
    $id = $name.Substring(0, $name.Length - 3)
    if (-not $safeIdRe.IsMatch($id)) { continue }

    try {
      $raw = [IO.File]::ReadAllText($fi.FullName, $utf8)
    } catch [IO.IOException] { continue } catch [UnauthorizedAccessException] { continue }

    # Fast pre-filter before stripping frontmatter: skip files matching no term
    $anyHit = $false
    for ($j = 0; $j -lt $activeCount; $j++) {
      if ($raw.IndexOf($activeTerms[$j], $cmp) -ge 0) {
        $anyHit = $true
        break
      }
    }
    if (-not $anyHit) { continue }

    $body = Remove-PsccFrontmatter $raw
    $hits = [System.Collections.Generic.List[int]]::new()
    for ($j = 0; $j -lt $activeCount; $j++) {
      if ($body.IndexOf($activeTerms[$j], $cmp) -ge 0) {
        $hits.Add($activeIdx[$j])
      }
    }
    if ($hits.Count -gt 0) { $result[$id] = $hits.ToArray() }
  }
  return $result
}
