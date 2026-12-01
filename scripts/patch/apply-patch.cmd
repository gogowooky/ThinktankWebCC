@echo off
rem Thinktank patch: double-click to apply (see README.txt)
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply-patch.ps1" %*
set "rc=%ERRORLEVEL%"
echo.
pause
exit /b %rc%
