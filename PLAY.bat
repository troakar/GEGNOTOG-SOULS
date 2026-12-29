@echo off
title GOGNITOG: THE LAST OLIVIER
cd /d "%~dp0"
echo Starting GOGNITOG: THE LAST OLIVIER...
echo Browser will open at http://localhost:5173
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:5173"
npm run dev
pause
