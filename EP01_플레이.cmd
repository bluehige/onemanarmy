@echo off
setlocal
cd /d "%~dp0"
set "ILIN_PORT=42801"
powershell.exe -NoProfile -Command "try { $r=Invoke-WebRequest 'http://127.0.0.1:%ILIN_PORT%/' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } } catch {} exit 1"
if not errorlevel 1 (
  start "" "http://127.0.0.1:%ILIN_PORT%/?ep=ep01"
  exit /b 0
)
call npm.cmd run dev -- --port %ILIN_PORT% --strictPort --open "/?ep=ep01"
if errorlevel 1 pause
