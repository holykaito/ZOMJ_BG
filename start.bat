@echo off
REM Bach Quy Ky Tran - cai dat, build va chay server (Windows)
cd /d "%~dp0"
where node >nul 2>nul || (echo Can cai Node.js 22.13+ hoac 24 LTS: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (call npm install || (pause & exit /b 1))
if not exist apps\client\dist\index.html (call npm run build || (pause & exit /b 1))
echo Mo trinh duyet: http://localhost:3001
call npm run start
pause
