@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -NoExit -File "%~dp0host\ThinktankPSCC.ps1" %*
