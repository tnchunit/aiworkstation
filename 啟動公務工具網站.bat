@echo off
chcp 65001 >nul
title 公務常用工具整合站

cd /d "%~dp0"

echo =======================================================
echo   公務常用工具整合站 (http://localhost:8090)
echo =======================================================
echo.

set "PY="
if exist "%LocalAppData%\Programs\Python\Python311\python.exe" set "PY=%LocalAppData%\Programs\Python\Python311\python.exe"
if "%PY%"=="" if exist "%LocalAppData%\Programs\Python\Python312\python.exe" set "PY=%LocalAppData%\Programs\Python\Python312\python.exe"
if "%PY%"=="" if exist "%LocalAppData%\Programs\Python\Python313\python.exe" set "PY=%LocalAppData%\Programs\Python\Python313\python.exe"
if "%PY%"=="" where python >nul 2>nul && set "PY=python"
if "%PY%"=="" set "PY=python"

powershell -NoProfile -Command "try { $c = New-Object System.Net.Sockets.TcpClient('127.0.0.1', 8090); $c.Close(); exit 0 } catch { exit 1 }"
if %errorlevel%==0 (
    echo 偵測到整合站伺服器已在執行中，直接開啟網頁...
    if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
        start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" "http://localhost:8090/"
    ) else (
        start "" "http://localhost:8090/"
    )
    timeout /t 2 >nul
    exit /b 0
)

echo 正在啟動整合站伺服器（並自動檢查 8088 公告助手）...
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" "http://localhost:8090/"
) else (
    start "" "http://localhost:8090/"
)

"%PY%" server.py

if errorlevel 1 (
    echo.
    echo [提示] 伺服器啟動異常或已關閉。
    pause
)
