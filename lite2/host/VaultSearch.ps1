# VaultSearch.ps1
# lite2（PowerShell だけで動く版）の全文検索。lite の LiteBodySearch.cs と同じ結果を返す。
# 本文（frontmatter を除く）に各語があるかだけを調べ、ThinkID → 本文にあった語の番号（0 始まり）を返す。
# タイトル・タグ・種別の照合は画面側（src/lite/models/liteSearch.ts）が行う。
#
# 工夫: 本文を1件ずつ読むと数千件で遅いので、まず Select-String（.NET で実装された速いコマンドレット）で
# 「どれかの語をどこかに含むファイル」だけに絞り、その少数だけを読んで本文を精査する（二段構え）。

Set-StrictMode -Version Latest

# lite の LiteVaultFiles.IsSafeId（^[A-Za-z0-9_-]{1,200}$）と同じ。
$script:SafeIdRe = [regex]'^[A-Za-z0-9_-]{1,200}$'

# lite の LiteBodySearch.StripFrontmatter と同じ規則で frontmatter を除いた本文を返す。
function Remove-Frontmatter([string]$raw) {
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
  # 閉じの --- が無いものは本体と同じく全体を本文として扱う
  return $raw
}

# 本文にどれかの語がある Think について、ThinkID → 本文にあった語の番号（terms の添字、0 始まり）を返す。
# 返り値は [hashtable]（キー: ThinkID、値: [int[]]）。
function Get-ThinkBodyMatches {
  param(
    [Parameter(Mandatory)][string]$ThinksDir,
    [Parameter(Mandatory)][AllowEmptyCollection()][AllowEmptyString()][string[]]$Terms
  )
  $result = @{}
  $count = [Math]::Min($Terms.Count, 32)   # lite の MaxTerms と同じ
  if ($count -eq 0 -or -not (Test-Path -LiteralPath $ThinksDir -PathType Container)) { return $result }

  $lowered = New-Object 'string[]' $count
  for ($k = 0; $k -lt $count; $k++) { $lowered[$k] = ("$($Terms[$k])").ToLowerInvariant() }
  # 空語を除いた、実際に探す語（Select-String へ渡す）
  $nonEmpty = @($lowered | Where-Object { $_.Length -gt 0 })
  if ($nonEmpty.Count -eq 0) { return $result }

  # 第1段: Select-String でどれかの語を含むファイルだけに絞る（frontmatter の誤当たりは次段で除く）。
  # -SimpleMatch で語を正規表現でなく文字どおり、-List でファイルごとに1件、大文字小文字は既定で無視。
  $pattern = Join-Path $ThinksDir '*.md'
  $candidates = @(
    Select-String -Path $pattern -SimpleMatch -Pattern $nonEmpty -List -ErrorAction SilentlyContinue |
      ForEach-Object { $_.Path }
  )

  # 第2段: 候補だけを読み、frontmatter を除いた本文で各語を厳密に照合（lite と同じ Ordinal・小文字化）。
  foreach ($path in $candidates) {
    $id = [IO.Path]::GetFileNameWithoutExtension($path)
    if (-not $script:SafeIdRe.IsMatch($id)) { continue }
    try {
      $raw = [IO.File]::ReadAllText($path, [Text.UTF8Encoding]::new($false))
    } catch [IO.IOException] { continue } catch [UnauthorizedAccessException] { continue }
    $body = (Remove-Frontmatter $raw).ToLowerInvariant()
    $hits = [System.Collections.Generic.List[int]]::new()
    for ($k = 0; $k -lt $count; $k++) {
      if ($lowered[$k].Length -eq 0) { continue }
      if ($body.IndexOf($lowered[$k], [StringComparison]::Ordinal) -ge 0) { $hits.Add($k) }
    }
    if ($hits.Count -gt 0) { $result[$id] = $hits.ToArray() }
  }
  return $result
}
