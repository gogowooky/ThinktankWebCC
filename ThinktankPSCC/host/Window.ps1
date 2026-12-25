# Window.ps1
# WebView2 のウィンドウを表示し、画面（React/JS）との間を JSON メッセージで橋渡しする。
# C# は一切コンパイルしない（Microsoft署名済み WebView2 と Windows 同梱 WinForms のみ使用）。
# ファイルI/OおよびJSONシリアライズは専用バックグラウンド Runspace で非同期実行し、UIスレッドをブロックしない。

Set-StrictMode -Version Latest

$script:PsccHostName = 'thinktank-pscc.example'
$script:Pscc = $null

function New-PsccWorkerRunspace([string]$hostDir, [string]$dataDir, [string]$version) {
  try {
    $rs = [runspacefactory]::CreateRunspace()
    $rs.ApartmentState = [System.Threading.ApartmentState]::MTA
    $rs.ThreadOptions = [System.Management.Automation.Runspaces.PSThreadOptions]::ReuseThread
    $rs.Open()

    $initPs = [powershell]::Create()
    $initPs.Runspace = $rs
    $escHost = $hostDir.Replace("'", "''")
    $escData = $dataDir.Replace("'", "''")
    $escVer = $version.Replace("'", "''")
    $initScript = @(
      'Set-StrictMode -Version Latest'
      '$ErrorActionPreference = ''Stop'''
      'Add-Type -AssemblyName System.Web.Extensions'
      ". '$escHost\VaultSearch.ps1'"
      ". '$escHost\VaultFiles.ps1'"
      ". '$escHost\Bridge.ps1'"
      "`$script:WorkerBridge = New-PsccBridge '$escData' '$escVer'"
      '$script:WorkerSer = [System.Web.Script.Serialization.JavaScriptSerializer]::new()'
      '$script:WorkerSer.MaxJsonLength = [int]::MaxValue'
    ) -join "`n"
    [void]$initPs.AddScript($initScript)
    [void]$initPs.Invoke()
    $hadErr = $initPs.HadErrors
    if ($hadErr) {
      try {
        $errText = ($initPs.Streams.Error | Out-String)
        [IO.File]::WriteAllText([IO.Path]::Combine($dataDir, 'worker-error.txt'), $errText, [Text.UTF8Encoding]::new($false))
      } catch { }
    }
    $initPs.Dispose()
    if ($hadErr) {
      $rs.Dispose()
      return $null
    }
    return $rs
  } catch {
    return $null
  }
}

function Start-PsccWindow([string]$webDir, [string]$dataDir, [string]$loaderDir, [string]$version, [string]$devUrl = '', [string]$hostDir = '') {
  if ([string]::IsNullOrEmpty($hostDir)) { $hostDir = $PSScriptRoot }

  [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($loaderDir)
  [System.Windows.Forms.Application]::EnableVisualStyles()

  $ser = [System.Web.Script.Serialization.JavaScriptSerializer]::new()
  $ser.MaxJsonLength = [int]::MaxValue

  $form = [System.Windows.Forms.Form]::new()
  $form.Text = 'ThinktankPSCC'
  $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
  $form.MinimumSize = [System.Drawing.Size]::new(760, 480)

  $web = [Microsoft.Web.WebView2.WinForms.WebView2]::new()
  $web.Dock = [System.Windows.Forms.DockStyle]::Fill
  $web.DefaultBackgroundColor = [System.Drawing.ColorTranslator]::FromHtml('#1e2030')
  $cp = [Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties]::new()
  $cp.UserDataFolder = [IO.Path]::Combine($dataDir, 'WebView2')
  $web.CreationProperties = $cp
  $form.Controls.Add($web)

  $workerRs = New-PsccWorkerRunspace $hostDir $dataDir $version
  $pollTimer = [System.Windows.Forms.Timer]::new()
  $pollTimer.Interval = 15
  $pollTimer.add_Tick({ Step-PsccWorkerQueue })

  $script:Pscc = @{
    Web = $web; Core = $null; Form = $form; Bridge = (New-PsccBridge $dataDir $version)
    Ser = $ser; WebDir = $webDir; DataDir = $dataDir
    WorkerRs = $workerRs; PollTimer = $pollTimer
    AsyncQueue = [System.Collections.Generic.Queue[object]]::new()
    ActiveJob = $null; Cli = $null
    PageReady = $false; AllowClose = $false
    Origin = if ($devUrl) { ([Uri]$devUrl).GetLeftPart([UriPartial]::Authority) + '/' } else { 'https://' + $script:PsccHostName + '/' }
    StartUrl = if ($devUrl) { $devUrl } else { 'https://' + $script:PsccHostName + '/index.html' }
  }

  Initialize-PsccCliJobs $hostDir

  $form.Bounds = Get-PsccBounds $dataDir
  $form.add_Load({ Initialize-PsccWebView })
  $form.add_FormClosing({ param($s, $e) On-PsccFormClosing $s $e })
  $form.add_FormClosed({ Dispose-PsccWorker })
  [System.Windows.Forms.Application]::Run($form)
}

function Dispose-PsccWorker {
  if ($null -eq $script:Pscc) { return }
  try { Close-PsccCliJobs } catch { }
  try {
    if ($null -ne $script:Pscc.PollTimer) {
      $script:Pscc.PollTimer.Stop()
      $script:Pscc.PollTimer.Dispose()
      $script:Pscc.PollTimer = $null
    }
  } catch { }
  try {
    if ($null -ne $script:Pscc.ActiveJob -and $null -ne $script:Pscc.ActiveJob.Ps) {
      $script:Pscc.ActiveJob.Ps.Stop()
      $script:Pscc.ActiveJob.Ps.Dispose()
      $script:Pscc.ActiveJob = $null
    }
  } catch { }
  try {
    if ($null -ne $script:Pscc.WorkerRs) {
      $script:Pscc.WorkerRs.Close()
      $script:Pscc.WorkerRs.Dispose()
      $script:Pscc.WorkerRs = $null
    }
  } catch { }
}

function Start-NextPsccWorkerJob {
  if ($null -eq $script:Pscc -or $null -ne $script:Pscc.ActiveJob) { return }
  if ($script:Pscc.AsyncQueue.Count -eq 0) {
    $script:Pscc.PollTimer.Stop()
    return
  }

  $job = $script:Pscc.AsyncQueue.Dequeue()
  $ps = [powershell]::Create()
  $ps.Runspace = $script:Pscc.WorkerRs
  $workerScript = @(
    'param($id, $op, $argsMap)'
    'try {'
    '  $res = Invoke-PsccBridgeOp $script:WorkerBridge $op $argsMap'
    '  $r = [ordered]@{ id = $id; ok = $true; result = $res }'
    '  return $script:WorkerSer.Serialize($r)'
    '} catch {'
    '  $r = [ordered]@{ id = $id; ok = $false; result = $null; error = $_.Exception.Message }'
    '  return $script:WorkerSer.Serialize($r)'
    '}'
  ) -join "`n"
  [void]$ps.AddScript($workerScript)
  [void]$ps.AddArgument($job.Id)
  [void]$ps.AddArgument($job.Op)
  [void]$ps.AddArgument($job.Args)

  $handle = $ps.BeginInvoke()
  $script:Pscc.ActiveJob = @{ Id = $job.Id; Op = $job.Op; Ps = $ps; Handle = $handle }
  if (-not $script:Pscc.PollTimer.Enabled) { $script:Pscc.PollTimer.Start() }
}

function Step-PsccWorkerQueue {
  if ($null -eq $script:Pscc) { return }
  $active = $script:Pscc.ActiveJob
  if ($null -eq $active) {
    Start-NextPsccWorkerJob
    return
  }
  if (-not $active.Handle.IsCompleted) { return }

  $script:Pscc.ActiveJob = $null
  $ps = $active.Ps
  try {
    $out = $ps.EndInvoke($active.Handle)
    if ($null -ne $out -and $out.Count -gt 0 -and ($out[0] -is [string])) {
      if ($null -ne $script:Pscc.Core) {
        $script:Pscc.Core.PostWebMessageAsJson([string]$out[0])
      }
    } elseif ($ps.HadErrors -and $ps.Streams.Error.Count -gt 0) {
      Send-PsccReply $active.Id $false $null $ps.Streams.Error[0].Exception.Message
    } else {
      Send-PsccReply $active.Id $true $null $null
    }
  } catch {
    $msg = if ($_.Exception.InnerException) { $_.Exception.InnerException.Message } else { $_.Exception.Message }
    Send-PsccReply $active.Id $false $null $msg
  } finally {
    $ps.Dispose()
  }

  Start-NextPsccWorkerJob
}

function Enqueue-PsccWorkerJob($idObj, [string]$op, $argMap) {
  # Latest-wins coalescing for queued searchBodies so rapid typing never builds a backlog
  if ($op -eq 'searchBodies' -and $script:Pscc.AsyncQueue.Count -gt 0) {
    $kept = [System.Collections.Generic.Queue[object]]::new()
    while ($script:Pscc.AsyncQueue.Count -gt 0) {
      $q = $script:Pscc.AsyncQueue.Dequeue()
      if ($q.Op -eq 'searchBodies') {
        Send-PsccReply $q.Id $true @{} $null
      } else {
        $kept.Enqueue($q)
      }
    }
    $script:Pscc.AsyncQueue = $kept
  }

  $script:Pscc.AsyncQueue.Enqueue(@{ Id = $idObj; Op = $op; Args = $argMap })
  Start-NextPsccWorkerJob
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
    'hello' {
      try { Send-PsccReply $idObj $true (Invoke-PsccBridgeOp $script:Pscc.Bridge 'hello' $argMap) $null }
      catch { Send-PsccReply $idObj $false $null $_.Exception.Message }
      return
    }
    'openExternal' {
      try { Send-PsccReply $idObj $true (Invoke-PsccBridgeOp $script:Pscc.Bridge 'openExternal' $argMap) $null }
      catch { Send-PsccReply $idObj $false $null $_.Exception.Message }
      return
    }
    'cliStatus' {
      try { Send-PsccReply $idObj $true (Get-PsccCliStatus) $null }
      catch { Send-PsccReply $idObj $false $null $_.Exception.Message }
      return
    }
    'cliLoginCheck' { Start-PsccCliLoginCheck $idObj $argMap; return }
    'cliRun' { Start-PsccCliRun $idObj $argMap; return }
    'cliCancel' { Send-PsccReply $idObj $true (Stop-PsccCliJob (Get-PsccArgInt $argMap 'jobId')) $null; return }
    'closeWindow' {
      Send-PsccReply $idObj $true $null $null
      $script:Pscc.AllowClose = $true
      [void]$script:Pscc.Form.BeginInvoke([Action]{ $script:Pscc.Form.Close() })
      return
    }
  }

  if ($null -ne $script:Pscc.WorkerRs) {
    Enqueue-PsccWorkerJob $idObj $op $argMap
    return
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

function Send-PsccEventData($payload) {
  if ($null -eq $script:Pscc.Core) { return }
  $script:Pscc.Core.PostWebMessageAsJson($script:Pscc.Ser.Serialize($payload))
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
