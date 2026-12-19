# HostCliWorker.ps1
# 外部 CLI を1つ起動し、出力を読み続けてキューに積む。裏の Runspace（RunspacePool）で動く。
# 画面（UI スレッド）には触らない。UI 側（HostCliJobs.ps1 の Step-TinyCliJobs）がキューを取り出して画面へ送る。
# 渡す $Slot: 同期ハッシュテーブル。Queue（ConcurrentQueue）に結果を積み、Cancel が立ったら止める。
# 積むもの: @{ k = 'out'; s = 'stdout'|'stderr'; t = 1行 } と、最後に必ず1つ @{ k = 'done'; exit; timedOut; canceled; error }。
# 子プロセスごと止める（taskkill /T）: npm の .cmd ラッパーは node を孫として起こすので、親だけ止めても残る。

Set-StrictMode -Version Latest

function Stop-TinyProcessTree($p) {
  try {
    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
      $tk = [Diagnostics.Process]::Start([Diagnostics.ProcessStartInfo]@{
        FileName = 'taskkill.exe'; Arguments = "/PID $($p.Id) /T /F"; CreateNoWindow = $true; UseShellExecute = $false })
      [void]$tk.WaitForExit(3000)
    } else {
      $p.Kill()
    }
  } catch {
    try { $p.Kill() } catch { }
  }
}

function Invoke-TinyProcessJob($Slot, $Spec) {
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

    # 標準入力は UTF-8 のバイト列で渡す（.NET Framework の StandardInput は OS の文字コード＝日本語 Windows では CP932 になる）。
    # 出力を読みながら書く（先に全部書き切ろうとすると、CLI が出力で詰まって双方待ちになる）。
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
      if ($Slot.Cancel) { $result.canceled = $true; Stop-TinyProcessTree $p; break }
      if ([DateTime]::UtcNow -gt $deadline) { $result.timedOut = $true; Stop-TinyProcessTree $p; break }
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
        try { $line = $task.Result } catch { $line = $null }   # 読み取りに失敗したら、その流れは終わりとして扱う
        if ($null -eq $line) {
          if ($which -eq 'out') { $outTask = $null } else { $errTask = $null }
          continue
        }
        $q.Enqueue(@{ k = 'out'; s = $(if ($which -eq 'out') { 'stdout' } else { 'stderr' }); t = $line })
        $total += $line.Length + 1
        if ($which -eq 'out') { $outTask = $p.StandardOutput.ReadLineAsync() } else { $errTask = $p.StandardError.ReadLineAsync() }
      }
      if ($total -gt [int]$Spec.MaxChars) {
        $result.error = '出力が大きすぎるため止めました。'
        Stop-TinyProcessTree $p
        break
      }
    }
    if (-not $p.HasExited) {
      if (-not $p.WaitForExit(5000)) { Stop-TinyProcessTree $p; [void]$p.WaitForExit(3000) }
    }
    if ($p.HasExited) { $result.exit = $p.ExitCode }
  } catch {
    $result.error = $_.Exception.Message
  } finally {
    try { if ($null -ne $p) { $p.Dispose() } } catch { }
    $q.Enqueue($result)
  }
}
