@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "PROJECT=%~dp0"
if not exist "%PROJECT%package.json" (
  echo [Hibana] Khong tim thay package.json. Dat file BAT vao thu muc Hibana.
  exit /b 1
)
cd /d "%PROJECT%" || exit /b 1
set "HIBANA_URL=http://127.0.0.1:3000"
if /i "%~1"=="--check" (
  call :ready
  exit /b
)
call :ready
if not errorlevel 1 goto open
set "NODE=node.exe"
where.exe node.exe >nul 2>&1 || set "NODE=%ProgramFiles%\nodejs\node.exe"
"%NODE%" --version >nul 2>&1 || (
  echo [Hibana] Can cai Node.js 24 LTS kem npm.
  pause
  exit /b 1
)
powershell.exe -NoProfile -Command "$port = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue; if ($port) { exit 1 }; exit 0" >nul 2>&1
if errorlevel 1 (
  echo [Hibana] Cong 3000 dang duoc ung dung khac su dung.
  pause
  exit /b 1
)
if not exist "node_modules\next\dist\bin\next" (
  echo [Hibana] Dang cai dependencies theo package-lock.json...
  if exist "%ProgramFiles%\nodejs\npm.cmd" (
    call "%ProgramFiles%\nodejs\npm.cmd" ci
  ) else (
    call npm.cmd ci
  )
  if errorlevel 1 (
    echo [Hibana] Cai dependencies that bai.
    pause
    exit /b 1
  )
)
"%NODE%" "scripts\generate-commit-info.mjs"
if errorlevel 1 (
  echo [Hibana] Khong tao duoc thong tin ban build.
  pause
  exit /b 1
)
echo [Hibana] Dang khoi dong may chu tren cong 3000...
start "Hibana Server" /min "%NODE%" "node_modules\next\dist\bin\next" dev --turbopack --hostname 127.0.0.1 --port 3000
powershell.exe -NoProfile -Command "$until = (Get-Date).AddSeconds(90); do { try { $r = Invoke-RestMethod ($env:HIBANA_URL + '/api/healthcheck') -TimeoutSec 3; if ($r.status -eq 'ok') { exit 0 } } catch {} ; Start-Sleep -Milliseconds 750 } while ((Get-Date) -lt $until); exit 1"
if errorlevel 1 (
  echo [Hibana] May chu chua san sang. Mo cua so Hibana Server de xem loi.
  pause
  exit /b 1
)
:open
if exist "%PROJECT%HibanaOCR\HibanaOCR.exe" start "" "%PROJECT%HibanaOCR\HibanaOCR.exe"
start "" "%HIBANA_URL%/"
exit /b 0
:ready
powershell.exe -NoProfile -Command "try { $r = Invoke-RestMethod ($env:HIBANA_URL + '/api/healthcheck') -TimeoutSec 2; if ($r.status -eq 'ok') { exit 0 } } catch {}; exit 1" >nul 2>&1
exit /b %errorlevel%
