# Window.ps1
# WebView2 のウィンドウを表示し、画面（React/JS）との間を JSON メッセージで橋渡しする。
# C# は一切コンパイルしない（Microsoft署名済み WebView2 と Windows 同梱 WinForms のみ使用）。

Set-StrictMode -Version Latest

$script:PsccHostName = 'thinktank-pscc.example'
$script:Pscc = $null

function Start-PsccWindow([string]$webDir, [string]$dataDir, [string]$loaderDir, [string]$version, [string]$devUrl = '') {
  [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($loaderDir)
  [System.Windows.Forms.Application]::EnableVisualStyles()

  $ser = [System.Web.Script.Serialization.JavaScriptSerializer]::new()
  $ser.MaxJsonLength = [int]::MaxValue

  $form = [System.Windows.Forms.Form]::new()
  $form.Text = 'ThinktankPSCC (Stage 1)'
  $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
  $form.MinimumSize = [System.Drawing.Size]::new(760, 480)

  $web = [Microsoft.Web.WebView2.WinForms.WebView2]::new()
  $web.Dock = [System.Windows.Forms.DockStyle]::Fill
  $web.DefaultBackgroundColor = [System.Drawing.ColorTranslator]::FromHtml('#181a24')
  $cp = [Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties]::new()
  $cp.UserDataFolder = [IO.Path]::Combine($dataDir, 'WebView2')
  $web.CreationProperties = $cp
  $form.Controls.Add($web)

  $script:Pscc = @{
    Web = $web; Core = $null; Form = $form; Bridge = (New-PsccBridge $dataDir $version)
    Ser = $ser; WebDir = $webDir; DataDir = $dataDir
    PageReady = $false; AllowClose = $false
    Origin = if ($devUrl) { ([Uri]$devUrl).GetLeftPart([UriPartial]::Authority) + '/' } else { 'https://' + $script:PsccHostName + '/' }
    StartUrl = if ($devUrl) { $devUrl } else { 'https://' + $script:PsccHostName + '/index.html' }
  }

  $form.Bounds = Get-PsccBounds $dataDir
  $form.add_Load({ Initialize-PsccWebView })
  $form.add_FormClosing({ param($s, $e) On-PsccFormClosing $s $e })
  [System.Windows.Forms.Application]::Run($form)
}

function Initialize-PsccWebView {
  $web = $script:Pscc.Web
  $web.add_CoreWebView2InitializationCompleted({ param($s, $e) On-PsccCoreReady $s $e })
  [void]$web.EnsureCoreWebView2Async($null)
}

function On-PsccCoreReady($sender, $e) {
  if (-not $e.IsSuccess) {
    [System.Windows.Forms.MessageBox]::Show($script:Pscc.Form,
      "WebView2 ランタイムを起動できませんでした。`r`nMicrosoft Edge WebView2 Runtime が入っているか確認してください。`r`n`r`n" + $e.InitializationException.Message,
      'ThinktankPSCC', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
    $script:Pscc.AllowClose = $true
    $script:Pscc.Form.Close()
    return
  }
  $core = $script:Pscc.Web.CoreWebView2
  $script:Pscc.Core = $core
  $hostName = $script:PsccHostName
  if ($script:Pscc.Origin -eq ('https://' + $hostName + '/')) {
    $core.SetVirtualHostNameToFolderMapping($hostName, $script:Pscc.WebDir, [Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind]::Deny)
  }
  $core.Settings.IsStatusBarEnabled = $false
  $core.Settings.IsZoomControlEnabled = $true
  $core.Settings.AreBrowserAcceleratorKeysEnabled = $false
  $core.add_WebMessageReceived({ param($s, $e) On-PsccWebMessage $s $e })
  $core.add_NewWindowRequested({ param($s, $e) $e.Handled = $true; try { Open-PsccExternal $e.Uri } catch {} })
  $core.add_NavigationStarting({
    param($s, $e)
    if ($e.Uri.StartsWith($script:Pscc.Origin, [StringComparison]::OrdinalIgnoreCase)) { return }
    $e.Cancel = $true
    try { Open-PsccExternal $e.Uri } catch {}
  })
  $core.Navigate($script:Pscc.StartUrl)
}

function On-PsccWebMessage($sender, $e) {
  if (-not $e.Source.StartsWith($script:Pscc.Origin, [StringComparison]::OrdinalIgnoreCase)) { return }
  try { $msg = $script:Pscc.Ser.DeserializeObject($e.WebMessageAsJson) } catch { return }
  if ($null -eq $msg) { return }

  $op = Get-PsccArgStr $msg 'op'
  $idObj = if ($msg.ContainsKey('id')) { $msg['id'] } else { $null }
  $argMap = if ($msg.ContainsKey('args')) { $msg['args'] -as [System.Collections.IDictionary] } else { $null }

  switch ($op) {
    'ready' { $script:Pscc.PageReady = $true; Send-PsccReply $idObj $true $null $null; return }
    'setTitle' { $script:Pscc.Form.Text = (Get-PsccArgStr $argMap 'title'); Send-PsccReply $idObj $true $null $null; return }
    'pickFolder' { Send-PsccReply $idObj $true (Select-PsccFolder (Get-PsccArgStr $argMap 'initial')) $null; return }
    'closeWindow' {
      Send-PsccReply $idObj $true $null $null
      $script:Pscc.AllowClose = $true
      [void]$script:Pscc.Form.BeginInvoke([Action]{ $script:Pscc.Form.Close() })
      return
    }
  }

  try { Send-PsccReply $idObj $true (Invoke-PsccBridgeOp $script:Pscc.Bridge $op $argMap) $null }
  catch { Send-PsccReply $idObj $false $null $_.Exception.Message }
}

function Select-PsccFolder([string]$initial) {
  $dlg = [System.Windows.Forms.FolderBrowserDialog]::new()
  try {
    $dlg.Description = 'ThinktankPSCC のローカル Vault フォルダを選んでください'
    $dlg.ShowNewFolderButton = $true
    if (-not [string]::IsNullOrEmpty($initial) -and [IO.Directory]::Exists($initial)) { $dlg.SelectedPath = $initial }
    if ($dlg.ShowDialog($script:Pscc.Form) -eq [System.Windows.Forms.DialogResult]::OK) { return $dlg.SelectedPath } else { return $null }
  } finally { $dlg.Dispose() }
}

function Send-PsccReply($id, [bool]$ok, $result, $err) {
  if ($null -eq $id -or $null -eq $script:Pscc.Core) { return }
  $r = [ordered]@{ id = $id; ok = $ok; result = $result }
  if ($null -ne $err) { $r['error'] = $err }
  $script:Pscc.Core.PostWebMessageAsJson($script:Pscc.Ser.Serialize($r))
}

function Send-PsccEvent([string]$name) {
  if ($null -eq $script:Pscc.Core) { return }
  $script:Pscc.Core.PostWebMessageAsJson($script:Pscc.Ser.Serialize([ordered]@{ event = $name }))
}

function On-PsccFormClosing($sender, $e) {
  if (-not $script:Pscc.AllowClose -and $script:Pscc.PageReady) {
    $e.Cancel = $true
    Send-PsccEvent 'beforeClose'
    return
  }
  Save-PsccBounds $script:Pscc.DataDir
}

function Get-PsccBoundsPath([string]$dataDir) { return [IO.Path]::Combine($dataDir, 'window.txt') }

function Get-PsccBounds([string]$dataDir) {
  $fallback = [System.Drawing.Rectangle]::new(80, 60, 1280, 820)
  $path = Get-PsccBoundsPath $dataDir
  try {
    if (-not [IO.File]::Exists($path)) { return $fallback }
    $p = ([IO.File]::ReadAllText($path)).Trim().Split(',')
    $r = [System.Drawing.Rectangle]::new([int]$p[0], [int]$p[1], [int]$p[2], [int]$p[3])
    if ($p.Length -gt 4 -and $p[4] -eq 'max') { $script:Pscc.Form.WindowState = [System.Windows.Forms.FormWindowState]::Maximized }
    foreach ($s in [System.Windows.Forms.Screen]::AllScreens) { if ($s.WorkingArea.IntersectsWith($r)) { return $r } }
  } catch { }
  return $fallback
}

function Save-PsccBounds([string]$dataDir) {
  try {
    $f = $script:Pscc.Form
    $r = if ($f.WindowState -eq [System.Windows.Forms.FormWindowState]::Normal) { $f.Bounds } else { $f.RestoreBounds }
    [void][IO.Directory]::CreateDirectory($dataDir)
    $suffix = if ($f.WindowState -eq [System.Windows.Forms.FormWindowState]::Maximized) { ',max' } else { '' }
    [IO.File]::WriteAllText((Get-PsccBoundsPath $dataDir), "$($r.X),$($r.Y),$($r.Width),$($r.Height)$suffix")
  } catch { }
}
