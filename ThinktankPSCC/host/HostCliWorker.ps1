# HostCliWorker.ps1
# 許可リスト内のローカル AI CLI プロセスを裏の RunspacePool で非同期実行し、stdout/stderr 行をキューへ積む。
# UI スレッドへは直接触れず、終了・中断時は Windows の taskkill /T /F で子プロセスツリーごと停止する。

Set-StrictMode -Version Latest

function Stop-PsccProcessTree($p) {
  try {
    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
      $tk = [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{
        FileName = 'taskkill.exe'
        Arguments = "/PID $($p.Id) /T /F"
        CreateNoWindow = $true
        UseShellExecute = $false
      })
      [void]$tk.WaitForExit(3000)
    } else {
      $p.Kill()
    }
  } catch {
    try { $p.Kill() } catch { }
  }
}

function Invoke-PsccProcessJob($Slot, $Spec) {
  $q = $Slot.Queue
  $result = @{ k = 'done'; exit = $null; timedOut = $false; canceled = $false; error = $null }
  $p = $null
  try {
    $utf8 = [Text.UTF8Encoding]::new($false)
    $psi = [Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $Spec.FileName
    $psi.Arguments = $Spec.Arguments
    $psi.WorkingDirectory = $Spec.Cwd
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = $utf8
    $psi.StandardErrorEncoding = $utf8
    $psi.EnvironmentVariables['NO_COLOR'] = '1'
    $psi.EnvironmentVariables['CI'] = '1'
    $p = [Diagnostics.Process]::Start($psi)

    $stdinTask = $null
    if ([string]::IsNullOrEmpty($Spec.Stdin)) {
      $p.StandardInput.Close()
    } else {
      $bytes = $utf8.GetBytes($Spec.Stdin)
      $stdinTask = $p.StandardInput.BaseStream.WriteAsync($bytes, 0, $bytes.Length)
    }

    $outTask = $p.StandardOutput.ReadLineAsync()
    $errTask = $p.StandardError.ReadLineAsync()
    $deadline = [DateTime]::UtcNow.AddMilliseconds([double]$Spec.TimeoutMs)
    $total = 0
    while ($null -ne $outTask -or $null -ne $errTask) {
      if ($Slot.Cancel) { $result.canceled = $true; Stop-PsccProcessTree $p; break }
      if ([DateTime]::UtcNow -gt $deadline) { $result.timedOut = $true; Stop-PsccProcessTree $p; break }
      if ($null -ne $stdinTask -and $stdinTask.IsCompleted) {
        try { $p.StandardInput.Close() } catch { }
        $stdinTask = $null
      }
      $waits = [System.Collections.Generic.List[Threading.Tasks.Task]]::new()
      if ($null -ne $outTask) { $waits.Add($outTask) }
      if ($null -ne $errTask) { $waits.Add($errTask) }
      [void][Threading.Tasks.Task]::WaitAny($waits.ToArray(), 100)

      foreach ($which in @('out', 'err')) {
        $task = if ($which -eq 'out') { $outTask } else { $errTask }
        if ($null -eq $task -or -not $task.IsCompleted) { continue }
        $line = $null
        try { $line = $task.Result } catch { $line = $null }
        if ($null -eq $line) {
          if ($which -eq 'out') { $outTask = $null } else { $errTask = $null }
          continue
        }
        $q.Enqueue(@{ k = 'out'; s = $(if ($which -eq 'out') { 'stdout' } else { 'stderr' }); t = $line })
        $total += $line.Length + 1
        if ($which -eq 'out') { $outTask = $p.StandardOutput.ReadLineAsync() } else { $errTask = $p.StandardError.ReadLineAsync() }
      }
      if ($total -gt [int]$Spec.MaxChars) {
        $result.error = '出力が大きすぎるため停止しました。'
        Stop-PsccProcessTree $p
        break
      }
    }
    if (-not $p.HasExited) {
      if (-not $p.WaitForExit(5000)) { Stop-PsccProcessTree $p; [void]$p.WaitForExit(3000) }
    }
    if ($p.HasExited) { $result.exit = $p.ExitCode }
  } catch {
    $result.error = $_.Exception.Message
  } finally {
    try { if ($null -ne $p) { $p.Dispose() } } catch { }
    $q.Enqueue($result)
  }
}
