@echo off
setlocal
set ROOT=D:\Clientes-2026\sika\gestion-mantenimiento
cd /d "%ROOT%"
timeout /t 120 /nobreak >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\start-sika.ps1" -Headless >> "%ROOT%\backups\autostart.log" 2>&1
