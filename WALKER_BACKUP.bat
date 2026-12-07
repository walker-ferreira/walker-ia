@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - BACKUP & INTEGRITY ENGINE
echo ==================================================
cd /d "%~dp0"
node recovery\backup.mjs "%~dp0"
if errorlevel 1 (
  echo [ERRO] Falha ao criar backup.
  pause
  exit /b 1
)
echo.
echo Backup criado com verificacao SHA-256 e segredos mascarados.
pause
