# HostList.ps1
# Think 一覧の取得を裏の Runspace で行い、キャッシュ作成の進行度を画面へ流す（UI スレッドは固まらない）。
# 依頼と応答・イベントの形は src/lite/host/hostTypes.ts（listThinks / ListProgress）と揃える。
#   listThinks {rebuild}  → 応答 = 一覧（ThinkFileHead の並び）。rebuild なら キャッシュを捨てて全ファイルを読み直す。
#   イベント listProgress {phase, done, total}: scanning（確認）→ reading（読む。done/total）→ saving（キャッシュ保存）
# 作法（検索・AI CLI の Runspace と同じ）: 依頼は FIFO で1件ずつ、必ず元の id に応答する。進行度と結果は同期ハッシュテーブルで共有し、
# UI スレッドのタイマーで取り出して画面へ送る（WebView2 の呼び出しは UI スレッドでしか安全でないため）。
# 裏を使えないとき（初期化失敗）は、その場で同期して返す（進行度は出ないが、一覧は出る）。

Set-StrictMode -Version Latest

function Initialize-TinyListJobs([string]$hostDir, [bool]$useTimer = $true) {
  $s = @{
    Enabled = $false; Busy = $false
    Queue = [System.Collections.Queue]::new()
    Current = $null; Timer = $null; Runspace = $null; LastSent = $null
  }
  $script:Tiny.List = $s
  # 裏スレッドで呼ぶ本体。param の位置は Step-TinyListJob の AddArgument と対応させる。
  # here-string は encoding で壊れやすいので使わず、単一引用符の配列を改行で連結する
  $s.WorkerScript = @(
    'param($Vault, $Cache, $Progress, $Rebuild)'
    'try {'
    '  if ($Rebuild) { $Cache.Entries.Clear(); $Cache.Dirty = $true }'
    '  $Progress[''result''] = Get-ThinkListCached $Vault $Cache $Progress'
    '} catch { $Progress[''error''] = $_.Exception.Message }'
  ) -join "`n"
  try {
    $rs = [runspacefactory]::CreateRunspace()
    $rs.Open()
    $boot = [powershell]::Create()
    $boot.Runspace = $rs
    # 一覧の関数（Get-ThinkListCached / Read-ThinkHead など）を裏 Runspace にも読み込む
    $files = @('VaultFiles.ps1', 'VaultListCache.ps1') | ForEach-Object { (Join-Path $hostDir $_).Replace("'", "''") }
    foreach ($f in $files) { [void]$boot.AddScript(". '$f'") }
    [void]$boot.Invoke()
    $boot.Dispose()
    if ($useTimer) {
      $timer = [System.Windows.Forms.Timer]::new()
      $timer.Interval = 80   # 進行度の取り出し間隔。UI スレッドで Tick するので WebView2 呼び出しが安全
      $timer.add_Tick({ param($ts, $te) Step-TinyListProgress })
      $s.Timer = $timer
    }
    $s.Runspace = $rs
    $s.Enabled = $true
  } catch {
    $s.Enabled = $false
  }
}

function Start-TinyListJob($id, $argMap) {
  if ($null -eq $id) { return }
  $b = $script:Tiny.Bridge
  try { $vault = Get-BridgeVault $b }
  catch { Send-TinyReply $id $false $null $_.Exception.Message; return }
  $rebuild = Get-ArgBool $argMap 'rebuild'

  $s = $script:Tiny.List
  if (-not $s.Enabled) {
    try {
      if ($rebuild) { $b.ListCache.Entries.Clear(); $b.ListCache.Dirty = $true }
      Send-TinyReply $id $true (Get-ThinkListCached $vault $b.ListCache $null) $null
    } catch { Send-TinyReply $id $false $null $_.Exception.Message }
    return
  }
  $s.Queue.Enqueue(@{ Id = $id; Vault = $vault; Cache = $b.ListCache; Rebuild = $rebuild })
  Step-TinyListJob
}

function Step-TinyListJob {
  $s = $script:Tiny.List
  if ($s.Busy -or $s.Queue.Count -eq 0) { return }
  $job = $s.Queue.Dequeue()
  try {
    $progress = [hashtable]::Synchronized(@{})
    $ps = [powershell]::Create()
    $ps.Runspace = $s.Runspace
    [void]$ps.AddScript($s.WorkerScript).AddArgument($job.Vault).AddArgument($job.Cache).AddArgument($progress).AddArgument($job.Rebuild)
    $s.Current = @{ Id = $job.Id; Vault = $job.Vault; Ps = $ps; Handle = $ps.BeginInvoke(); Progress = $progress }
    $s.Busy = $true
    $s.LastSent = $null
    if ($null -ne $s.Timer) { $s.Timer.Start() }
  } catch {
    Send-TinyReply $job.Id $false $null $_.Exception.Message   # 投入に失敗しても id を宙吊りにしない
    Step-TinyListJob
  }
}

# タイマーで UI スレッドから呼ぶ。進行度が変わっていれば画面へ送り、終わっていれば応答する。
function Step-TinyListProgress {
  $s = $script:Tiny.List
  $cur = $s.Current
  if ($null -eq $cur) { if ($null -ne $s.Timer) { $s.Timer.Stop() }; return }
  $p = if ($cur.Progress.ContainsKey('p')) { $cur.Progress['p'] } else { $null }
  if ($null -ne $p -and -not [object]::ReferenceEquals($p, $s.LastSent)) {
    $s.LastSent = $p
    Send-TinyEventData ([ordered]@{ event = 'listProgress'; phase = $p.phase; done = $p.done; total = $p.total })
  }
  if ($cur.Handle.IsCompleted) { Complete-TinyListJob }
}

function Complete-TinyListJob {
  $s = $script:Tiny.List
  $cur = $s.Current
  if ($null -ne $s.Timer) { $s.Timer.Stop() }
  try {
    [void]$cur.Ps.EndInvoke($cur.Handle)
    if ($cur.Progress.ContainsKey('error')) { Send-TinyReply $cur.Id $false $null $cur.Progress['error'] }
    elseif (-not [object]::ReferenceEquals($cur.Vault, $script:Tiny.Bridge.Vault)) {
      Send-TinyReply $cur.Id $false $null 'フォルダが切り替わったため、この一覧は使いません。'
    } else {
      $result = if ($cur.Progress.ContainsKey('result')) { $cur.Progress['result'] } else { @() }
      Send-TinyReply $cur.Id $true $result $null
    }
  } catch { Send-TinyReply $cur.Id $false $null $_.Exception.Message }
  finally {
    try { $cur.Ps.Dispose() } catch { }
    $s.Current = $null
    $s.Busy = $false
  }
  Step-TinyListJob   # 次の依頼へ
}

function Close-TinyListJobs {
  $s = $script:Tiny.List
  if ($null -eq $s) { return }
  try { if ($s.Timer) { $s.Timer.Stop(); $s.Timer.Dispose() } } catch { }
  try { if ($s.Current -and $s.Current.Ps) { $s.Current.Ps.Dispose() } } catch { }
  try { if ($s.Runspace) { $s.Runspace.Close() } } catch { }
}
