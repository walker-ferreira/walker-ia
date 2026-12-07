@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - FULL VALIDATION SUITE
echo ==================================================
cd /d "%~dp0"
set WALKER_BASE_URL=http://127.0.0.1:3750
set WALKER_TOKEN=e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9
set ROOT_DIR=%~dp0
set ROOT_DIR=%ROOT_DIR:~0,-1%
node scripts\diagnostics\run-full-validation.mjs "%ROOT_DIR%"
if errorlevel 1 (
  echo [AVISO] Validacao concluida com alertas. Verifique reports\latest\dashboard.html
) else (
  echo Validacao completa concluida. Abrindo dashboard...
)
if exist "reports\latest\dashboard.html" start "" "reports\latest\dashboard.html"
pause
