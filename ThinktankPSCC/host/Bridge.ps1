# Bridge.ps1
# WebView2（React画面）からの依頼を処理する。
# 画面からは ThinkID とスコープ名のみを受け取り、任意のファイルパス読み書きは許可しない。

Set-StrictMode -Version Latest

function New-PsccBridge([string]$dataDir, [string]$version) {
  return [PSCustomObject]@{ DataDir = $dataDir; CacheDir = [IO.Path]::Combine($dataDir, 'cache'); Version = $version; Vault = $null }
}

function Get-PsccStatusFilePath($b, [string]$scope) {
  switch ($scope) {
    'app' { return [IO.Path]::Combine($b.DataDir, 'status-app.json') }
    'pc'  { return [IO.Path]::Combine($b.DataDir, 'status-pc.json') }
    'vault' {
      $v = Get-PsccBridgeVault $b
      return [IO.Path]::Combine($v.Root, '.thinktank-pscc', 'status-vault.json')
    }
    default { throw "不明なStatusスコープです: $scope" }
  }
}

function Invoke-PsccBridgeOp($b, [string]$op, $a) {
  switch ($op) {
    'hello' {
      return [ordered]@{
        version = $b.Version
        machineName = [Environment]::MachineName
        productName = 'ThinktankPSCC'
        dataDir = $b.DataDir
      }
    }
    'loadPersistedStatus' {
      $scope = Get-PsccArgStr $a 'scope'
      if ($scope -eq 'vault' -and $null -eq $b.Vault) { return $null }
      $path = Get-PsccStatusFilePath $b $scope
      if ([IO.File]::Exists($path)) {
        return [IO.File]::ReadAllText($path, $script:Utf8NoBom)
      }
      return $null
    }
    'savePersistedStatus' {
      $scope = Get-PsccArgStr $a 'scope'
      $text = Get-PsccArgStr $a 'text'
      if ($scope -eq 'vault' -and $null -eq $b.Vault) { return $null }
      if ($scope -eq 'vault' -and $b.Vault.IsReadOnly) { return $null }
      $path = Get-PsccStatusFilePath $b $scope
      Write-PsccAtomicFile $path $text
      return $null
    }
    'openVault' {
      $root = Get-PsccArgStr $a 'root'
      $create = Get-PsccArgBool $a 'create'
      if ($create) {
        $v = New-PsccLocalVault $root
      } else {
        $v = Open-PsccVault $root
      }
      $b.Vault = $v
      return [ordered]@{
        root = $v.Root
        kind = $v.Kind
        thinksDir = $v.ThinksDir
        isReadOnly = $v.IsReadOnly
      }
    }
    'listThinks' {
      return ,(Get-PsccThinkList (Get-PsccBridgeVault $b) $b.CacheDir)
    }
    'readThink' {
      return Read-PsccThinkMd (Get-PsccBridgeVault $b) (Get-PsccArgId $a)
    }
    'readThinks' {
      return Read-PsccThinksBatch (Get-PsccBridgeVault $b) (Get-PsccArgStrList $a 'ids')
    }
    'writeThink' {
      $v = Get-PsccBridgeVault $b
      $id = Get-PsccArgId $a
      $md = Get-PsccArgStr $a 'md'
      $backup = if ($null -ne $a -and $a.ContainsKey('backupBeforeOverwrite')) { [bool]$a['backupBeforeOverwrite'] } else { $true }
      return Write-PsccThink $v $id $md $backup
    }
    'stashThink' {
      return Copy-PsccThinkToTrash (Get-PsccBridgeVault $b) (Get-PsccArgId $a) (Get-PsccArgStr $a 'reason')
    }
    'searchBodies' {
      return Get-PsccBodyMatches -ThinksDir (Get-PsccBridgeVault $b).ThinksDir -Terms (Get-PsccArgStrList $a 'terms')
    }
    'listHtmlFiles' {
      return ,(Get-PsccHtmlList (Get-PsccBridgeVault $b))
    }
    'readHtmlFile' {
      return Read-PsccHtmlFile (Get-PsccBridgeVault $b) (Get-PsccArgStr $a 'path')
    }
    'openExternal' {
      Open-PsccExternal (Get-PsccArgStr $a 'target')
      return $null
    }
    default { throw "不明な依頼です: $op" }
  }
}

function Get-PsccBridgeVault($b) {
  if ($null -eq $b.Vault) { throw 'Vaultフォルダが開かれていません。' }
  return $b.Vault
}

function Open-PsccExternal([string]$target) {
  $t = ("$target").Trim()
  [Uri]$uri = $null
  $ok = [Uri]::TryCreate($t, [UriKind]::Absolute, [ref]$uri)
  if ($ok -and ($uri.Scheme -in @([Uri]::UriSchemeHttp, [Uri]::UriSchemeHttps))) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = $uri.AbsoluteUri; UseShellExecute = $true }) | Out-Null
    return
  }
  if ([IO.Directory]::Exists($t)) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = 'explorer.exe'; Arguments = "`"$t`""; UseShellExecute = $false }) | Out-Null
    return
  }
  if ([IO.File]::Exists($t)) {
    [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{ FileName = $t; UseShellExecute = $true }) | Out-Null
    return
  }
  throw "開けません: $t"
}

function Get-PsccArgStr($a, [string]$key) {
  if ($null -eq $a -or -not $a.ContainsKey($key) -or $null -eq $a[$key]) { return '' }
  return [Convert]::ToString($a[$key], [Globalization.CultureInfo]::InvariantCulture)
}
function Get-PsccArgBool($a, [string]$key) {
  return $null -ne $a -and $a.ContainsKey($key) -and ($a[$key] -is [bool]) -and $a[$key]
}
function Get-PsccArgInt($a, [string]$key) {
  if ($null -eq $a -or -not $a.ContainsKey($key) -or $null -eq $a[$key]) { return $null }
  try { return [int]$a[$key] } catch { return $null }
}
function Get-PsccArgStrList($a, [string]$key) {
  $list = [System.Collections.Generic.List[string]]::new()
  if ($null -eq $a -or -not $a.ContainsKey($key)) { return $list }
  $v = $a[$key]
  if (($v -is [string]) -or -not ($v -is [System.Collections.IEnumerable])) { return $list }
  foreach ($item in $v) { if ($null -ne $item) { $list.Add([Convert]::ToString($item, [Globalization.CultureInfo]::InvariantCulture)) } }
  return $list
}
function Get-PsccArgId($a) {
  $id = Get-PsccArgStr $a 'id'
  if (-not (Test-SafeId $id)) { throw "不正な thinkid です: $id" }
  return $id
}
