@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - PERFORMANCE ENGINE
echo ==================================================
cd /d "%~dp0"
node performance\monitor.mjs "%~dp0"
if errorlevel 1 (
  echo [ERRO] Falha ao coletar metricas de performance.
  pause
  exit /b 1
)
echo.
echo Coleta de performance concluida.
pause
