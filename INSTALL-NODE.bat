@echo off
title Install Node.js for Sound Logo
cd /d "%~dp0"

echo ============================================
echo   Install Node.js (required for links)
echo ============================================
echo.

if exist "%ProgramFiles%\nodejs\node.exe" (
  echo Node.js is already installed.
  echo You can run START-WEB.bat now.
  echo.
  pause
  exit /b 0
)

echo This installs Node.js so you get:
echo   http://127.0.0.1:3001  on PC
echo   and a phone link from START-WEB.bat
echo.
echo Trying automatic install with winget...
echo.

where winget >nul 2>&1
if errorlevel 1 (
  echo winget not available.
  goto manual
)

winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 goto manual

echo.
echo Install finished. CLOSE this window.
echo Open a NEW window and double-click START-WEB.bat
echo.
pause
exit /b 0

:manual
echo.
echo Automatic install failed. Do this manually:
echo   1. Open https://nodejs.org in Chrome
echo   2. Download LTS - install - Finish
echo   3. Restart PC
echo   4. Run START-WEB.bat
echo.
start https://nodejs.org
pause
