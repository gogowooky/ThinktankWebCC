# HostCliJobs.ps1
# AI CLI の非同期実行・ログイン確認・中断管理（RunspacePool + WinForms Timer による UI スレッド配信）。
#   cliStatus                  -> 導入状況一覧（高速・プロセス起動なし）
#   cliLoginCheck {id, force}  -> 裏で認証確認コマンドを実行して {id, login} を返す
#   cliRun {id, prompt}        -> {jobId} を即返し、出力は cliOutput、終了は cliDone イベントで配信
#   cliCancel {jobId}          -> 実行中ジョブを停止

Set-StrictMode -Version Latest

$script:PsccCliMaxRuns = 3
$script:PsccCliMaxPromptChars = 200000
$script:PsccCliRunTimeoutMs = 10 * 60 * 1000
$script:PsccCliLoginTtlSec = 60

function Initialize-PsccCliJobs([string]$hostDir, [bool]$useTimer = $true) {
  $s = @{
    Enabled = $false; Pool = $null; Timer = $null
    Jobs = @{}; NextId = 1; Login = @{}
    WorkerPath = (Join-Path $hostDir 'HostCliWorker.ps1')
  }
  $script:Pscc.Cli = $s
  try {
    $pool = [runspacefactory]::CreateRunspacePool(1, 6)
    $pool.Open()
    if ($useTimer) {
      $timer = [System.Windows.Forms.Timer]::new()
      $timer.Interval = 50
      $timer.add_Tick({ param($ts, $te) Step-PsccCliJobs })
      $s.Timer = $timer
    }
    $s.Pool = $pool
    $s.Enabled = $true
  } catch {
    $s.Enabled = $false
  }
}

function Start-PsccCliJob([string]$kind, $def, $spec, $replyId) {
  $s = $script:Pscc.Cli
  $slot = [hashtable]::Synchronized(@{
    Queue = [System.Collections.Concurrent.ConcurrentQueue[object]]::new()
    Cancel = $false
  })
  $ps = [powershell]::Create()
  $ps.RunspacePool = $s.Pool
  [void]$ps.AddScript('param($WorkerPath, $Slot, $Spec) . $WorkerPath; Invoke-PsccProcessJob $Slot $Spec')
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

function Get-PsccCliRunCount {
  $n = 0
  foreach ($j in $script:Pscc.Cli.Jobs.Values) { if ($j.Kind -eq 'run') { $n++ } }
  return $n
}

function Start-PsccCliLoginCheck($id, $a) {
  $s = $script:Pscc.Cli
  $cliId = Get-PsccArgStr $a 'id'
  $def = Get-PsccCliDef $cliId
  if ($null -eq $def) { Send-PsccReply $id $false $null "不明な AI CLI です: $cliId"; return }
  $unknown = [ordered]@{ id = $cliId; login = 'unknown' }
  try {
    $cached = if ($s.Login.ContainsKey($cliId)) { $s.Login[$cliId] } else { $null }
    if (-not (Get-PsccArgBool $a 'force') -and $null -ne $cached -and ([DateTime]::UtcNow - $cached.At).TotalSeconds -lt $script:PsccCliLoginTtlSec) {
      Send-PsccReply $id $true ([ordered]@{ id = $cliId; login = $cached.Login }) $null
      return
    }
    $exe = Resolve-PsccCliExe $def.exe
    if ($null -eq $exe -or -not $s.Enabled) { Send-PsccReply $id $true $unknown $null; return }
    $spec = New-PsccProcessSpec $exe $def.probe $null (Get-PsccCliSandbox $script:Pscc.DataDir) $def.probeMs
    [void](Start-PsccCliJob 'probe' $def $spec $id)
  } catch {
    Send-PsccReply $id $true $unknown $null
  }
}

function Start-PsccCliRun($id, $a) {
  $s = $script:Pscc.Cli
  try {
    if (-not $s.Enabled) { throw 'AI CLI のバックグラウンド実行を準備できませんでした。' }
    $cliId = Get-PsccArgStr $a 'id'
    $def = Get-PsccCliDef $cliId
    if ($null -eq $def -or $null -eq $def.run) { throw "この AI CLI は単発実行に対応していません: $cliId" }
    $prompt = Get-PsccArgStr $a 'prompt'
    if ([string]::IsNullOrWhiteSpace($prompt)) { throw '送信する内容が空です。' }
    if ($prompt.Length -gt $script:PsccCliMaxPromptChars) { throw "送信する内容が長すぎます（$($script:PsccCliMaxPromptChars) 文字まで）。" }
    if ((Get-PsccCliRunCount) -ge $script:PsccCliMaxRuns) { throw "同時に実行できる AI CLI は $($script:PsccCliMaxRuns) 件までです。" }
    $exe = Resolve-PsccCliExe $def.exe
    if ($null -eq $exe) { throw "$($def.exe) が見つかりません。CLI がインストールされているか確認してください。" }
    $stdin = $prompt
    if ($def.input -eq 'agy-json') {
      $stdin = $script:Pscc.Ser.Serialize([ordered]@{ event = 'user'; message = [ordered]@{ content = $prompt } }) + "`n"
    }
    $spec = New-PsccProcessSpec $exe $def.run $stdin (Get-PsccCliSandbox $script:Pscc.DataDir) $script:PsccCliRunTimeoutMs
    $jobId = Start-PsccCliJob 'run' $def $spec $null
    Send-PsccReply $id $true ([ordered]@{ jobId = $jobId }) $null
  } catch {
    Send-PsccReply $id $false $null $_.Exception.Message
  }
}

function Stop-PsccCliJob($jobId) {
  $s = $script:Pscc.Cli
  if ($null -eq $s -or $null -eq $jobId -or -not $s.Jobs.ContainsKey($jobId)) { return $false }
  $s.Jobs[$jobId].Slot.Cancel = $true
  return $true
}

function Step-PsccCliJobs {
  $s = $script:Pscc.Cli
  if ($null -eq $s) { return }
  foreach ($jobId in @($s.Jobs.Keys)) {
    $job = $s.Jobs[$jobId]
    $outText = [Text.StringBuilder]::new()
    $errText = [Text.StringBuilder]::new()
    $done = $null
    [object]$msg = $null
    while ($job.Slot.Queue.TryDequeue([ref]$msg)) {
      if ($msg.k -eq 'out') {
        if ($msg.s -eq 'stdout') { [void]$outText.Append($msg.t).Append("`n") } else { [void]$errText.Append($msg.t).Append("`n") }
      } else { $done = $msg }
    }
    if ($job.Kind -eq 'run') {
      if ($outText.Length -gt 0) { Send-PsccEventData ([ordered]@{ event = 'cliOutput'; jobId = $jobId; stream = 'stdout'; text = $outText.ToString() }) }
      if ($errText.Length -gt 0) { Send-PsccEventData ([ordered]@{ event = 'cliOutput'; jobId = $jobId; stream = 'stderr'; text = $errText.ToString() }) }
    } else {
      [void]$job.Out.Append($outText.ToString()); [void]$job.Err.Append($errText.ToString())
    }
    if ($null -eq $done -and $job.Handle.IsCompleted) {
      $done = @{ k = 'done'; exit = $null; timedOut = $false; canceled = $false; error = 'バックグラウンドの AI CLI 処理が予期せず終了しました。' }
    }
    if ($null -ne $done) { Complete-PsccCliJob $job $done }
  }
  if ($s.Jobs.Count -eq 0 -and $null -ne $s.Timer) { $s.Timer.Stop() }
}

function Complete-PsccCliJob($job, $done) {
  $s = $script:Pscc.Cli
  try { $job.Ps.Dispose() } catch { }
  $s.Jobs.Remove($job.JobId)
  if ($job.Kind -eq 'run') {
    Send-PsccEventData ([ordered]@{
      event = 'cliDone'
      jobId = $job.JobId
      exitCode = $done.exit
      timedOut = [bool]$done.timedOut
      canceled = [bool]$done.canceled
      error = $done.error
    })
    return
  }
  $login = Get-PsccCliLoginState $job.Def.id $job.Out.ToString() $job.Err.ToString() $done.exit ([bool]$done.timedOut) $done.error
  if ($login -ne 'unknown') { $s.Login[$job.Def.id] = @{ At = [DateTime]::UtcNow; Login = $login } }
  Send-PsccReply $job.ReplyId $true ([ordered]@{ id = $job.Def.id; login = $login }) $null
}

function Close-PsccCliJobs {
  $s = $script:Pscc.Cli
  if ($null -eq $s) { return }
  try { if ($s.Timer) { $s.Timer.Stop(); $s.Timer.Dispose() } } catch { }
  try {
    foreach ($job in @($s.Jobs.Values)) { $job.Slot.Cancel = $true }
    foreach ($job in @($s.Jobs.Values)) { [void]$job.Handle.AsyncWaitHandle.WaitOne(1500) }
  } catch { }
  try { if ($s.Pool) { $s.Pool.Close(); $s.Pool.Dispose() } } catch { }
}
