@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - DIAGNOSTIC ENGINE
echo ==================================================
cd /d "%~dp0"
node diagnostics\engine.mjs "%~dp0"
if errorlevel 1 (
  echo [ERRO] Falha ao executar diagnostico.
  pause
  exit /b 1
)
echo.
echo Diagnostico concluido.
pause
