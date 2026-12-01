@echo off
rem Thinktank patch: double-click to restore the previous version (see README.txt)
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply-patch.ps1" -Rollback %*
set "rc=%ERRORLEVEL%"
echo.
pause
exit /b %rc%
