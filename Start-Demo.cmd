@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Install Node.js 22.12 or newer with npm first. & pause & exit /b 1)
node local-demo\start.cjs
pause
