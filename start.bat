@echo off
title Dota 2D Wars server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it free from https://nodejs.org and run this again.
) else (
  node server.js
)
echo.
echo  The server has stopped.
pause
