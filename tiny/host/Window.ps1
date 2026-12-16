# Window.ps1
# WebView2 のウィンドウを出し、画面（web/ の HTML/JS）を表示して、画面との間をメッセージでつなぐ。
# lite の LiteHost.cs を PowerShell に移したもの。C# はコンパイルしない（署名済みの WebView2/WinForms を読むだけ）。
#
# 注意: lite の C# はファイル読み書きを別スレッドに逃がして画面を固めないが、ここでは同じ UI スレッドで処理する。
# 遅いディスク（Google ドライブ等）で大きなフォルダを開くと、一覧や検索の間に一瞬固まることがある（既知の違い）。

Set-StrictMode -Version Latest

# 予約済みのトップレベルドメイン .example を使い、実在のサイトと取り違えないようにする
$script:TinyHostName = 'thinktank-tiny.example'
$script:Tiny = $null

function Start-TinyWindow([string]$webDir, [string]$dataDir, [string]$loaderDir, [string]$version) {
  [Microsoft.Web.WebView2.Core.CoreWebView2Environment]::SetLoaderDllFolderPath($loaderDir)
  [System.Windows.Forms.Application]::EnableVisualStyles()

  $ser = [System.Web.Script.Serialization.JavaScriptSerializer]::new()
  $ser.MaxJsonLength = [int]::MaxValue   # 既定の約2MBでは大きな Think や数千件の一覧を送れない

  $form = [System.Windows.Forms.Form]::new()
  $form.Text = 'Thinktank Tiny'
  $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
  $form.MinimumSize = [System.Drawing.Size]::new(640, 400)

  $web = [Microsoft.Web.WebView2.WinForms.WebView2]::new()
  $web.Dock = [System.Windows.Forms.DockStyle]::Fill
  $web.DefaultBackgroundColor = [System.Drawing.ColorTranslator]::FromHtml('#1e2030')
  $cp = [Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties]::new()
  # 配布フォルダが読み取り専用でも使えるよう、プロファイルはユーザー別に置く
  $cp.UserDataFolder = [IO.Path]::Combine($dataDir, 'WebView2')
  $web.CreationProperties = $cp
  $form.Controls.Add($web)

  $script:Tiny = @{
    Web = $web; Core = $null; Form = $form; Bridge = (New-Bridge $dataDir $version)
    Ser = $ser; WebDir = $webDir; DataDir = $dataDir
    PageReady = $false; AllowClose = $false
  }

  $form.Bounds = Get-TinyBounds $dataDir
  $form.add_Load({ Initialize-TinyWebView })
  $form.add_FormClosing({ param($s, $e) OnTinyFormClosing $s $e })
  [System.Windows.Forms.Application]::Run($form)
}

function Initialize-TinyWebView {
  $web = $script:Tiny.Web
  $web.add_CoreWebView2InitializationCompleted({ param($s, $e) OnTinyCoreReady $s $e })
  # 失敗時も含め、完了は上のイベントで受ける
  [void]$web.EnsureCoreWebView2Async($null)
}

function OnTinyCoreReady($sender, $e) {
  if (-not $e.IsSuccess) {
    [System.Windows.Forms.MessageBox]::Show($script:Tiny.Form,
      "WebView2 ランタイムを起動できませんでした。`r`nMicrosoft Edge WebView2 Runtime が入っているか確認してください。`r`n`r`n" + $e.InitializationException.Message,
      'Thinktank Tiny', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null
    $script:Tiny.AllowClose = $true
    $script:Tiny.Form.Close()
    return
  }
  $core = $script:Tiny.Web.CoreWebView2
  $script:Tiny.Core = $core
  $hostName = $script:TinyHostName
  $core.SetVirtualHostNameToFolderMapping($hostName, $script:Tiny.WebDir, [Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind]::Deny)
  $core.Settings.IsStatusBarEnabled = $false
  $core.Settings.IsZoomControlEnabled = $true
  # F5 の再読み込みで編集中の内容を失わないよう、ブラウザのショートカットは切る（Ctrl+S 等は画面側で扱う）
  $core.Settings.AreBrowserAcceleratorKeysEnabled = $false
  $core.add_WebMessageReceived({ param($s, $e) OnTinyWebMessage $s $e })
  $core.add_NewWindowRequested({ param($s, $e) $e.Handled = $true; Open-TinyExternalSafe $e.Uri })
  $core.add_NavigationStarting({
    param($s, $e)
    # 画面の中でリンクを踏んでも別サイトへ移らない（編集中の画面を失わない）
    if ($e.Uri.StartsWith('https://' + $script:TinyHostName + '/', [StringComparison]::OrdinalIgnoreCase)) { return }
    $e.Cancel = $true
    Open-TinyExternalSafe $e.Uri
  })
  $core.Navigate('https://' + $script:TinyHostName + '/index.html')
}

function Open-TinyExternalSafe([string]$uri) {
  try { Open-External $uri } catch { }
}

function OnTinyWebMessage($sender, $e) {
  if (-not $e.Source.Equals('https://' + $script:TinyHostName + '/index.html', [StringComparison]::OrdinalIgnoreCase)) { return }
  try { $msg = $script:Tiny.Ser.DeserializeObject($e.WebMessageAsJson) } catch { return }
  if ($null -eq $msg) { return }

  $op = Get-ArgStr $msg 'op'
  $idObj = if ($msg.ContainsKey('id')) { $msg['id'] } else { $null }
  $argMap = if ($msg.ContainsKey('args')) { $msg['args'] -as [System.Collections.IDictionary] } else { $null }

  # UI を使う依頼と、画面の状態を知らせるだけのものはここで済ませる
  switch ($op) {
    'ready' { $script:Tiny.PageReady = $true; Send-TinyReply $idObj $true $null $null; return }
    'setTitle' { $script:Tiny.Form.Text = (Get-ArgStr $argMap 'title'); Send-TinyReply $idObj $true $null $null; return }
    'pickFolder' { Send-TinyReply $idObj $true (Select-TinyFolder (Get-ArgStr $argMap 'initial')) $null; return }
    'droppedFiles' { Send-TinyReply $idObj $true (Get-TinyDroppedPaths $e) $null; return }
    'closeWindow' {
      Send-TinyReply $idObj $true $null $null
      $script:Tiny.AllowClose = $true
      [void]$script:Tiny.Form.BeginInvoke([Action]{ $script:Tiny.Form.Close() })
      return
    }
  }

  # ファイルの読み書きは同じ UI スレッドで処理する（別スレッド化は今後の課題）
  try { Send-TinyReply $idObj $true (Invoke-BridgeOp $script:Tiny.Bridge $op $argMap) $null }
  catch { Send-TinyReply $idObj $false $null $_.Exception.Message }
}

# Explorer から落としたファイルのフルパス（ブラウザの File からは取れないので WebView2 の追加オブジェクトで受ける）
function Get-TinyDroppedPaths($e) {
  $paths = [System.Collections.Generic.List[string]]::new()
  $objects = $e.AdditionalObjects
  if ($null -eq $objects) { return $paths }
  foreach ($o in $objects) {
    $f = $o -as [Microsoft.Web.WebView2.Core.CoreWebView2File]
    if ($f -and -not [string]::IsNullOrEmpty($f.Path)) { $paths.Add($f.Path) }
  }
  return $paths
}

function Select-TinyFolder([string]$initial) {
  $dlg = [System.Windows.Forms.FolderBrowserDialog]::new()
  try {
    $dlg.Description = 'ThinkファイルFolder（thinks フォルダの親）を選んでください'
    $dlg.ShowNewFolderButton = $true
    if (-not [string]::IsNullOrEmpty($initial) -and [IO.Directory]::Exists($initial)) { $dlg.SelectedPath = $initial }
    if ($dlg.ShowDialog($script:Tiny.Form) -eq [System.Windows.Forms.DialogResult]::OK) { return $dlg.SelectedPath } else { return $null }
  } finally { $dlg.Dispose() }
}

function Send-TinyReply($id, [bool]$ok, $result, $err) {
  if ($null -eq $id -or $null -eq $script:Tiny.Core) { return }
  $r = [ordered]@{ id = $id; ok = $ok; result = $result }
  if ($null -ne $err) { $r['error'] = $err }
  $script:Tiny.Core.PostWebMessageAsJson($script:Tiny.Ser.Serialize($r))
}

function Send-TinyEvent([string]$name) {
  if ($null -eq $script:Tiny.Core) { return }
  $script:Tiny.Core.PostWebMessageAsJson($script:Tiny.Ser.Serialize([ordered]@{ event = $name }))
}

# 遅いディスクへの書き込み中も、画面から保存完了の知らせが来るまで閉じない。
function OnTinyFormClosing($sender, $e) {
  if (-not $script:Tiny.AllowClose -and $script:Tiny.PageReady) {
    $e.Cancel = $true
    Send-TinyEvent 'beforeClose'
    return
  }
  Save-TinyBounds $script:Tiny.DataDir
}

function Get-TinyBoundsPath([string]$dataDir) { return [IO.Path]::Combine($dataDir, 'window.txt') }

function Get-TinyBounds([string]$dataDir) {
  $fallback = [System.Drawing.Rectangle]::new(80, 60, 1280, 820)
  $path = Get-TinyBoundsPath $dataDir
  try {
    if (-not [IO.File]::Exists($path)) { return $fallback }
    $p = ([IO.File]::ReadAllText($path)).Trim().Split(',')
    $r = [System.Drawing.Rectangle]::new([int]$p[0], [int]$p[1], [int]$p[2], [int]$p[3])
    if ($p.Length -gt 4 -and $p[4] -eq 'max') { $script:Tiny.Form.WindowState = [System.Windows.Forms.FormWindowState]::Maximized }
    # 外したモニターの位置に出て見えなくならないよう、どこかの画面に掛かっているときだけ使う
    foreach ($s in [System.Windows.Forms.Screen]::AllScreens) { if ($s.WorkingArea.IntersectsWith($r)) { return $r } }
  } catch { }
  return $fallback
}

function Save-TinyBounds([string]$dataDir) {
  try {
    $f = $script:Tiny.Form
    $r = if ($f.WindowState -eq [System.Windows.Forms.FormWindowState]::Normal) { $f.Bounds } else { $f.RestoreBounds }
    [void][IO.Directory]::CreateDirectory($dataDir)
    $suffix = if ($f.WindowState -eq [System.Windows.Forms.FormWindowState]::Maximized) { ',max' } else { '' }
    [IO.File]::WriteAllText((Get-TinyBoundsPath $dataDir), "$($r.X),$($r.Y),$($r.Width),$($r.Height)$suffix")
  } catch { }
}
