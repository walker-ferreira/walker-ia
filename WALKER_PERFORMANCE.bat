@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - PERFORMANCE ENGINE
echo ==================================================
cd /d "%~dp0"
set WALKER_BASE_URL=http://127.0.0.1:3750
set WALKER_TOKEN=e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9
node performance\monitor.mjs "%~dp0"
if errorlevel 1 (
  echo [ERRO] Falha ao coletar metricas de performance.
  pause
  exit /b 1
)
echo.
echo Coleta de performance concluida.
pause
