@echo off
title SOUND TO LOGO SHAPE GENERATOR
cd /d "%~dp0"

echo ============================================
echo   SOUND TO LOGO SHAPE GENERATOR
echo ============================================
echo.

set "NODE_EXE="
set "NPM_CMD="

if exist "%ProgramFiles%\nodejs\node.exe" (
  set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
  set "NPM_CMD=%ProgramFiles%\nodejs\npm.cmd"
)
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
  set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
  set "NPM_CMD=%ProgramFiles(x86)%\nodejs\npm.cmd"
)

if not defined NODE_EXE (
  echo [ERROR] Node.js is NOT installed.
  echo.
  echo Without Node.js there is NO http://127.0.0.1:3001 link yet.
  echo.
  echo FIX - double-click this file in the same folder:
  echo   INSTALL-NODE.bat
  echo.
  echo Or manual: https://nodejs.org - install LTS - restart PC
  echo Then run START-WEB.bat again.
  echo.
  echo Offline demo only (no upload):
  echo   frontend\rontend\DEMO-OFFLINE.html
  echo.
  pause
  exit /b 1
)

echo Node OK: %NODE_EXE%
echo.

if not exist "%~dp0server.js" (
  echo [ERROR] server.js not found in:
  echo %~dp0
  pause
  exit /b 1
)

if not exist "%~dp0node_modules\localtunnel" (
  echo One-time setup: installing tunnel package...
  echo Please wait...
  call "%NPM_CMD%" install --prefix "%~dp0" --omit=dev
  if errorlevel 1 (
    echo.
    echo [WARN] Could not install tunnel. Local WiFi link will still work.
    echo.
  )
)

echo Starting server...
echo.
echo   - Link appears below in 5 seconds
echo   - Also saved in OPEN-THIS-URL.txt
echo   - Keep this window OPEN
echo.
echo Press Ctrl+C to stop.
echo.

"%NODE_EXE%" "%~dp0run-launcher.js" --web

echo.
echo Server stopped.
pause
