@echo off
chcp 65001 >nul
title GAME NGHE THUAT DAN DAY - TIKTOK LIVE
cd /d "%~dp0"

echo ==============================================================
echo   KHOI DONG APP GAME NGHE THUAT DAN DAY (CHAY LOCAL TREN MAY)
echo ==============================================================
echo.

if not exist "node_modules" (
  echo [1/2] Dang cai dat thu vien lan dau...
  call npm install
)

set "APP_BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "APP_BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined APP_BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "APP_BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined APP_BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "APP_BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined APP_BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "APP_BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"

echo [2/2] Dang mo App Game (9:16) va Bang Dieu Khien doc lap...

if defined APP_BROWSER (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process -FilePath '%APP_BROWSER%' -ArgumentList '--app=http://localhost:3000','--window-size=470,836'; Start-Process -FilePath '%APP_BROWSER%' -ArgumentList '--app=http://localhost:3000/control.html','--window-size=1160,780'"
) else (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://localhost:3000/control.html'"
)

node server.js
pause
