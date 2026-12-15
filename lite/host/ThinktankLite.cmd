@echo off
rem Thinktank Lite launcher for double-click. It only starts ThinktankLite.ps1 with Windows PowerShell 5.1.
rem (Double-clicking a .ps1 file opens Notepad by default, so this file is provided for convenience.)
start "" "%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "%~dp0ThinktankLite.ps1" %*
