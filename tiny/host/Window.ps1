# Window.ps1
# WebView2 のウィンドウを出し、画面（web/ の HTML/JS）を表示して、画面との間をメッセージでつなぐ。
# WebView2 のウィンドウ表示と画面との橋渡し。C# はコンパイルしない（署名済みの WebView2/WinForms を読むだけ）。
#
# 重い処理のうち全文検索は裏の Runspace に逃がして画面を固めない（下の Start-TinySearch 以降）。
# Think 一覧の取得（キャッシュ作成の進行度つき）も裏で動かす（HostList.ps1）。
# AI CLI の実行・ログイン確認も裏の RunspacePool で動かし、出力はイベントで流す（HostCliJobs.ps1。UI スレッドは待たない）。
# 一覧や保存は単一ファイルで速いので同じ UI スレッドで処理する。遅いディスクで大きなフォルダを開くと一瞬固まることがある。

Set-StrictMode -Version Latest

# 予約済みのトップレベルドメイン .example を使い、実在のサイトと取り違えないようにする
$script:TinyHostName = 'thinktank-tiny.example'
$script:Tiny = $null

# $devUrl は開発用（npm run tiny:run）。配布フォルダの web\ の代わりに、開発サーバー（http://localhost:…/）を表示する。
# 画面を直すたびにビルドし直さずに済む（保存すると画面が差し替わる）。localhost 以外は ThinktankTiny.ps1 が受け付けない。
function Start-TinyWindow([string]$webDir, [string]$dataDir, [string]$loaderDir, [string]$version, [string]$hostDir, [string]$devUrl = '') {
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
    # 画面の出どころ（配布時は仮想ホスト、開発時は開発サーバー）。この出どころ以外へは移らず、依頼も受けない
    Origin = if ($devUrl) { ([Uri]$devUrl).GetLeftPart([UriPartial]::Authority) + '/' } else { 'https://' + $script:TinyHostName + '/' }
    StartUrl = if ($devUrl) { $devUrl } else { 'https://' + $script:TinyHostName + '/index.html' }
  }

  Initialize-TinySearch $hostDir
  Initialize-TinyCliJobs $hostDir
  Initialize-TinyListJobs $hostDir

  $form.Bounds = Get-TinyBounds $dataDir
  $form.add_Load({ Initialize-TinyWebView })
  $form.add_FormClosing({ param($s, $e) OnTinyFormClosing $s $e })
  [System.Windows.Forms.Application]::Run($form)

  Close-TinyListJobs
  Close-TinyCliJobs
  Close-TinySearch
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
  if ($script:Tiny.Origin -eq ('https://' + $hostName + '/')) {
    $core.SetVirtualHostNameToFolderMapping($hostName, $script:Tiny.WebDir, [Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind]::Deny)
  }
  $core.Settings.IsStatusBarEnabled = $false
  $core.Settings.IsZoomControlEnabled = $true
  # F5 の再読み込みで編集中の内容を失わないよう、ブラウザのショートカットは切る（Ctrl+S 等は画面側で扱う）
  $core.Settings.AreBrowserAcceleratorKeysEnabled = $false
  $core.add_WebMessageReceived({ param($s, $e) OnTinyWebMessage $s $e })
  $core.add_NewWindowRequested({ param($s, $e) $e.Handled = $true; Open-TinyExternalSafe $e.Uri })
  $core.add_NavigationStarting({
    param($s, $e)
    # 画面の中でリンクを踏んでも別サイトへ移らない（編集中の画面を失わない）
    if ($e.Uri.StartsWith($script:Tiny.Origin, [StringComparison]::OrdinalIgnoreCase)) { return }
    $e.Cancel = $true
    Open-TinyExternalSafe $e.Uri
  })
  $core.Navigate($script:Tiny.StartUrl)
}

function Open-TinyExternalSafe([string]$uri) {
  try { Open-External $uri } catch { }
}

function OnTinyWebMessage($sender, $e) {
  if (-not $e.Source.StartsWith($script:Tiny.Origin, [StringComparison]::OrdinalIgnoreCase)) { return }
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
    'searchBodies' { Start-TinySearch $idObj $argMap; return }
    # 一覧は裏で取得し、キャッシュ作成の進行度をイベントで流す（rebuild でキャッシュを作り直す）
    'listThinks' { Start-TinyListJob $idObj $argMap; return }
    # AI CLI は裏の Runspace で動かし、画面を待たせない（応答は終了時、出力はイベントで流す）
    'cliLoginCheck' { Start-TinyCliLoginCheck $idObj $argMap; return }
    'cliRun' { Start-TinyCliRun $idObj $argMap; return }
    'cliCancel' { Send-TinyReply $idObj $true (Stop-TinyCliJob (Get-ArgInt $argMap 'jobId')) $null; return }
  }

  # 読み書きは単一ファイルで速いので UI スレッドのまま処理する（重い全文検索だけ上で裏に逃がす）
  try { Send-TinyReply $idObj $true (Invoke-BridgeOp $script:Tiny.Bridge $op $argMap) $null }
  catch { Send-TinyReply $idObj $false $null $_.Exception.Message }
}

# ── 全文検索を裏の Runspace で走らせ、画面を固めないようにする ───────────────────────────
# 作法: 依頼は FIFO で1件ずつ処理し、必ず元の id に応答する（応答しないと画面側の Promise が宙吊りになる）。
# 結果と本文キャッシュは [hashtable]::Synchronized で裏スレッドと共有する。1件ずつなので同時書き込みは起きない。
# 初期化や投入で失敗したら、その場で同期検索にフォールバックする（最悪でも従来と同じ＝UI スレッドで実行）。

function Initialize-TinySearch([string]$hostDir) {
  $s = @{
    Enabled = $false; Busy = $false
    Queue = [System.Collections.Queue]::new()
    Cache = [hashtable]::Synchronized(@{})
    Current = $null; Timer = $null; Runspace = $null
  }
  $script:Tiny.Search = $s
  # 裏スレッドで呼ぶ本体。param の位置引数は Step-TinySearch の AddArgument と対応させる。
  # here-string は encoding で壊れやすいので使わず、単一引用符の配列を改行で連結する
  $s.WorkerScript = @(
    'param($ThinksDir, $Terms, $Cache, $Slot)'
    'try { $Slot[''hits''] = Get-ThinkBodyMatchesCached -ThinksDir $ThinksDir -Terms $Terms -Cache $Cache }'
    'catch { $Slot[''error''] = $_.Exception.Message }'
  ) -join "`n"
  try {
    $rs = [runspacefactory]::CreateRunspace()
    $rs.Open()
    $boot = [powershell]::Create()
    $boot.Runspace = $rs
    # 検索関数（Get-ThinkBodyMatchesCached / Remove-Frontmatter / SafeIdRe）を裏 Runspace にも読み込む
    $safe = (Join-Path $hostDir 'VaultSearch.ps1').Replace("'", "''")
    [void]$boot.AddScript(". '$safe'")
    [void]$boot.Invoke()
    $boot.Dispose()
    $timer = [System.Windows.Forms.Timer]::new()
    $timer.Interval = 40   # 完了確認の間隔。UI スレッドで Tick するので WebView2 呼び出しが安全
    $timer.add_Tick({ param($ts, $te) Complete-TinySearch })
    $s.Runspace = $rs
    $s.Timer = $timer
    $s.Enabled = $true
  } catch {
    $s.Enabled = $false   # 同期にフォールバック
  }
}

function Start-TinySearch($id, $argMap) {
  if ($null -eq $id) { return }
  $terms = Get-ArgStrList $argMap 'terms'
  try { $thinksDir = (Get-BridgeVault $script:Tiny.Bridge).ThinksDir }
  catch { Send-TinyReply $id $false $null $_.Exception.Message; return }

  $s = $script:Tiny.Search
  if (-not $s.Enabled) {
    # 裏が使えないときは同じ UI スレッドで（キャッシュは共有するので速さは保てる）
    try { Send-TinyReply $id $true (Get-ThinkBodyMatchesCached -ThinksDir $thinksDir -Terms $terms -Cache $s.Cache) $null }
    catch { Send-TinyReply $id $false $null $_.Exception.Message }
    return
  }
  $s.Queue.Enqueue(@{ Id = $id; Terms = $terms; ThinksDir = $thinksDir })
  Step-TinySearch
}

function Step-TinySearch {
  $s = $script:Tiny.Search
  if ($s.Busy -or $s.Queue.Count -eq 0) { return }
  $job = $s.Queue.Dequeue()
  try {
    $slot = [hashtable]::Synchronized(@{})
    $ps = [powershell]::Create()
    $ps.Runspace = $s.Runspace
    [void]$ps.AddScript($s.WorkerScript).AddArgument($job.ThinksDir).AddArgument($job.Terms).AddArgument($s.Cache).AddArgument($slot)
    $handle = $ps.BeginInvoke()
    $s.Current = @{ Id = $job.Id; Ps = $ps; Handle = $handle; Slot = $slot }
    $s.Busy = $true
    $s.Timer.Start()
  } catch {
    # 投入に失敗したら同期で返し、id を宙吊りにしない
    try { Send-TinyReply $job.Id $true (Get-ThinkBodyMatchesCached -ThinksDir $job.ThinksDir -Terms $job.Terms -Cache $s.Cache) $null }
    catch { Send-TinyReply $job.Id $false $null $_.Exception.Message }
    Step-TinySearch
  }
}

function Complete-TinySearch {
  $s = $script:Tiny.Search
  $cur = $s.Current
  if ($null -eq $cur -or -not $cur.Handle.IsCompleted) { return }
  $s.Timer.Stop()
  try {
    [void]$cur.Ps.EndInvoke($cur.Handle)
    if ($cur.Slot.ContainsKey('error')) { Send-TinyReply $cur.Id $false $null $cur.Slot['error'] }
    else {
      $hits = if ($cur.Slot.ContainsKey('hits')) { $cur.Slot['hits'] } else { @{} }
      Send-TinyReply $cur.Id $true $hits $null
    }
  } catch { Send-TinyReply $cur.Id $false $null $_.Exception.Message }
  finally {
    try { $cur.Ps.Dispose() } catch { }
    $s.Current = $null
    $s.Busy = $false
  }
  Step-TinySearch   # 次の依頼へ
}

function Close-TinySearch {
  $s = $script:Tiny.Search
  if ($null -eq $s) { return }
  try { if ($s.Timer) { $s.Timer.Stop(); $s.Timer.Dispose() } } catch { }
  try { if ($s.Current -and $s.Current.Ps) { $s.Current.Ps.Dispose() } } catch { }
  try { if ($s.Runspace) { $s.Runspace.Close() } } catch { }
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

# 名前だけでなく中身（jobId や出力など）を持つイベント。UI スレッドから呼ぶこと。
function Send-TinyEventData($data) {
  if ($null -eq $script:Tiny.Core) { return }
  $script:Tiny.Core.PostWebMessageAsJson($script:Tiny.Ser.Serialize($data))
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
