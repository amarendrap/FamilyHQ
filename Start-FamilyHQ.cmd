@echo off
cd /d "%~dp0"
call npm run build && call npm run dev -- --port 3000
pause
