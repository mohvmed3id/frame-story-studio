@echo off
title FRAME - Story Studio Server
cd /d "%~dp0"
set "PATH=C:\Users\mohamed\.local\nodejs;%PATH%"

echo ================================================
echo   FRAME - Cinematic Story Studio for Letterboxd
echo ================================================
echo.
echo   Local URL:  http://localhost:4000
echo   Keep this window open while using FRAME.
echo   Press Ctrl+C or close this window to stop.
echo.

start "" http://localhost:4000
node dist-server\index.js
pause
