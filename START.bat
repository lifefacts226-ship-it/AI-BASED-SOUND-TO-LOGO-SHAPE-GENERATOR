@echo off
title SOUND TO LOGO SHAPE GENERATOR
cd /d "%~dp0"

echo ============================================
echo   SOUND TO LOGO SHAPE GENERATOR
echo ============================================
echo.
echo For phone on ANY WiFi use START-WEB.bat instead.
echo.

set "NODE_EXE="

if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"

if not defined NODE_EXE (
  echo [ERROR] Node.js is NOT installed.
  echo Install from: https://nodejs.org
  echo Then run this file again.
  echo.
  pause
  exit /b 1
)

echo Node OK: %NODE_EXE%
echo.
echo Keep this window OPEN.
echo Your link prints below and in OPEN-THIS-URL.txt
echo.
echo Press Ctrl+C to stop.
echo.

"%NODE_EXE%" "%~dp0run-launcher.js"

echo.
echo Server stopped.
pause
