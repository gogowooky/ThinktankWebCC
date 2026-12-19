# HostCliJobs.ps1
# AI CLI との非同期な連携の受け口（アプリ本体の UI スレッドとは別の Runspace で CLI を動かす）。
# 依頼と応答・イベントの形は src/lite/host/hostTypes.ts（CliStatus / CliJobEvent）と揃える。
#   cliLoginCheck {id, force}  → 応答 {id, login}（確認コマンドを裏で走らせ、終わってから返す）
#   cliRun {id, prompt}        → 応答 {jobId} をすぐ返し、出力は cliOutput、終了は cliDone のイベントで流す
#   cliCancel {jobId}          → 実行中のジョブを止める（終了は cliDone で知らせる）
# 作法（検索の Runspace と同じ）: 結果は同期ハッシュテーブルのキュー越しに受け、UI スレッドのタイマーで取り出して画面へ送る
#（WebView2 の呼び出しは UI スレッドでしか安全でないため）。依頼には必ず応答する（応答しないと画面の Promise が宙吊りになる）。
# 同時に動かせるのは RunspacePool の上限（6）まで。実行(cliRun)は同時 3 件まで。

Set-StrictMode -Version Latest

$script:TinyCliMaxRuns = 3
$script:TinyCliMaxPromptChars = 200000
$script:TinyCliRunTimeoutMs = 10 * 60 * 1000
$script:TinyCliLoginTtlSec = 60

function Initialize-TinyCliJobs([string]$hostDir, [bool]$useTimer = $true) {
  $s = @{
    Enabled = $false; Pool = $null; Timer = $null
    Jobs = @{}; NextId = 1; Login = @{}
    WorkerPath = (Join-Path $hostDir 'HostCliWorker.ps1')
  }
  $script:Tiny.Cli = $s
  try {
    $pool = [runspacefactory]::CreateRunspacePool(1, 6)
    $pool.Open()
    if ($useTimer) {
      $timer = [System.Windows.Forms.Timer]::new()
      $timer.Interval = 50   # UI スレッドで Tick するので WebView2 呼び出しが安全
      $timer.add_Tick({ param($ts, $te) Step-TinyCliJobs })
      $s.Timer = $timer
    }
    $s.Pool = $pool
    $s.Enabled = $true
  } catch {
    $s.Enabled = $false
  }
}

function Start-TinyCliJob([string]$kind, $def, $spec, $replyId) {
  $s = $script:Tiny.Cli
  $slot = [hashtable]::Synchronized(@{ Queue = [System.Collections.Concurrent.ConcurrentQueue[object]]::new(); Cancel = $false })
  $ps = [powershell]::Create()
  $ps.RunspacePool = $s.Pool
  [void]$ps.AddScript('param($WorkerPath, $Slot, $Spec) . $WorkerPath; Invoke-TinyProcessJob $Slot $Spec')
  [void]$ps.AddArgument($s.WorkerPath).AddArgument($slot).AddArgument($spec)
  $jobId = $s.NextId
  $s.NextId = $jobId + 1
  $s.Jobs[$jobId] = @{
    JobId = $jobId; Kind = $kind; Def = $def; ReplyId = $replyId; Ps = $ps; Slot = $slot
    Out = [Text.StringBuilder]::new(); Err = [Text.StringBuilder]::new(); Handle = $ps.BeginInvoke()
  }
  if ($null -ne $s.Timer) { $s.Timer.Start() }
  return $jobId
}

function Get-TinyCliRunCount {
  $n = 0
  foreach ($j in $script:Tiny.Cli.Jobs.Values) { if ($j.Kind -eq 'run') { $n++ } }
  return $n
}

# 状態確認（ログイン済みか）。確認コマンドは数秒かかることがあるので、裏で走らせて終わってから応答する。
function Start-TinyCliLoginCheck($id, $a) {
  $s = $script:Tiny.Cli
  $cliId = Get-ArgStr $a 'id'
  $def = Get-TinyCliDef $cliId
  if ($null -eq $def) { Send-TinyReply $id $false $null "不明な AI CLI です: $cliId"; return }
  $unknown = [ordered]@{ id = $cliId; login = 'unknown' }
  try {
    $cached = if ($s.Login.ContainsKey($cliId)) { $s.Login[$cliId] } else { $null }
    if (-not (Get-ArgBool $a 'force') -and $null -ne $cached -and ([DateTime]::UtcNow - $cached.At).TotalSeconds -lt $script:TinyCliLoginTtlSec) {
      Send-TinyReply $id $true ([ordered]@{ id = $cliId; login = $cached.Login }) $null
      return
    }
    $exe = Resolve-TinyCliExe $def.exe
    if ($null -eq $exe -or -not $s.Enabled) { Send-TinyReply $id $true $unknown $null; return }
    $spec = New-TinyProcessSpec $exe $def.probe $null (Get-TinyCliSandbox $script:Tiny.DataDir) $def.probeMs
    [void](Start-TinyCliJob 'probe' $def $spec $id)
  } catch {
    Send-TinyReply $id $true $unknown $null   # 確認できなくても画面は止めない（不明として返す）
  }
}

function Start-TinyCliRun($id, $a) {
  $s = $script:Tiny.Cli
  try {
    if (-not $s.Enabled) { throw 'バックグラウンド実行を準備できませんでした。' }
    $cliId = Get-ArgStr $a 'id'
    $def = Get-TinyCliDef $cliId
    if ($null -eq $def -or $null -eq $def.run) { throw "この AI CLI は tiny から実行できません: $cliId" }
    $prompt = Get-ArgStr $a 'prompt'
    if ([string]::IsNullOrWhiteSpace($prompt)) { throw '送る内容が空です。' }
    if ($prompt.Length -gt $script:TinyCliMaxPromptChars) { throw "送る内容が長すぎます（$($script:TinyCliMaxPromptChars) 文字まで）。" }
    if ((Get-TinyCliRunCount) -ge $script:TinyCliMaxRuns) { throw "同時に実行できるのは $($script:TinyCliMaxRuns) 件までです。" }
    $exe = Resolve-TinyCliExe $def.exe
    if ($null -eq $exe) { throw "$($def.exe) が見つかりません。" }
    $stdin = $prompt
    if ($def.input -eq 'agy-json') {
      $stdin = $script:Tiny.Ser.Serialize([ordered]@{ event = 'user'; message = [ordered]@{ content = $prompt } }) + "`n"
    }
    $spec = New-TinyProcessSpec $exe $def.run $stdin (Get-TinyCliSandbox $script:Tiny.DataDir) $script:TinyCliRunTimeoutMs
    $jobId = Start-TinyCliJob 'run' $def $spec $null
    Send-TinyReply $id $true ([ordered]@{ jobId = $jobId }) $null
  } catch {
    Send-TinyReply $id $false $null $_.Exception.Message
  }
}

function Stop-TinyCliJob($jobId) {
  $s = $script:Tiny.Cli
  if ($null -eq $s -or $null -eq $jobId -or -not $s.Jobs.ContainsKey($jobId)) { return $false }
  $s.Jobs[$jobId].Slot.Cancel = $true
  return $true
}

# タイマーで UI スレッドから呼ぶ。各ジョブのキューを取り出し、出力は画面へ送り、終わったものは後始末する。
function Step-TinyCliJobs {
  $s = $script:Tiny.Cli
  foreach ($jobId in @($s.Jobs.Keys)) {
    $job = $s.Jobs[$jobId]
    $outText = [Text.StringBuilder]::new()
    $errText = [Text.StringBuilder]::new()
    $done = $null
    $msg = $null
    while ($job.Slot.Queue.TryDequeue([ref]$msg)) {
      if ($msg.k -eq 'out') {
        if ($msg.s -eq 'stdout') { [void]$outText.Append($msg.t).Append("`n") } else { [void]$errText.Append($msg.t).Append("`n") }
      } else { $done = $msg }
    }
    if ($job.Kind -eq 'run') {
      if ($outText.Length -gt 0) { Send-TinyEventData ([ordered]@{ event = 'cliOutput'; jobId = $jobId; stream = 'stdout'; text = $outText.ToString() }) }
      if ($errText.Length -gt 0) { Send-TinyEventData ([ordered]@{ event = 'cliOutput'; jobId = $jobId; stream = 'stderr'; text = $errText.ToString() }) }
    } else {
      [void]$job.Out.Append($outText.ToString()); [void]$job.Err.Append($errText.ToString())
    }
    if ($null -eq $done -and $job.Handle.IsCompleted) {
      # ワーカーは必ず done を積むはずだが、積めずに終わったときも宙吊りにしない
      $done = @{ k = 'done'; exit = $null; timedOut = $false; canceled = $false; error = 'バックグラウンドの処理が予期せず終了しました。' }
    }
    if ($null -ne $done) { Complete-TinyCliJob $job $done }
  }
  if ($s.Jobs.Count -eq 0 -and $null -ne $s.Timer) { $s.Timer.Stop() }
}

function Complete-TinyCliJob($job, $done) {
  $s = $script:Tiny.Cli
  try { $job.Ps.Dispose() } catch { }
  $s.Jobs.Remove($job.JobId)
  if ($job.Kind -eq 'run') {
    Send-TinyEventData ([ordered]@{
      event = 'cliDone'; jobId = $job.JobId; exitCode = $done.exit
      timedOut = [bool]$done.timedOut; canceled = [bool]$done.canceled; error = $done.error })
    return
  }
  $login = Get-TinyCliLoginState $job.Def.id $job.Out.ToString() $job.Err.ToString() $done.exit ([bool]$done.timedOut) $done.error
  if ($login -ne 'unknown') { $s.Login[$job.Def.id] = @{ At = [DateTime]::UtcNow; Login = $login } }
  Send-TinyReply $job.ReplyId $true ([ordered]@{ id = $job.Def.id; login = $login }) $null
}

# 閉じるとき。動いている CLI は止める（孫プロセスごと）。
function Close-TinyCliJobs {
  $s = $script:Tiny.Cli
  if ($null -eq $s) { return }
  try { if ($s.Timer) { $s.Timer.Stop(); $s.Timer.Dispose() } } catch { }
  try {
    foreach ($job in @($s.Jobs.Values)) { $job.Slot.Cancel = $true }
    foreach ($job in @($s.Jobs.Values)) { [void]$job.Handle.AsyncWaitHandle.WaitOne(1500) }
  } catch { }
  try { if ($s.Pool) { $s.Pool.Close() } } catch { }
}
