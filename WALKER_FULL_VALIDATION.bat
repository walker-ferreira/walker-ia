@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - FULL VALIDATION SUITE
echo ==================================================
cd /d "%~dp0"
node scripts\diagnostics\run-full-validation.mjs "%~dp0"
if errorlevel 1 (
  echo [AVISO] Validacao concluida com alertas. Verifique reports\latest\dashboard.html
) else (
  echo Validacao completa concluida. Abrindo dashboard...
)
if exist "reports\latest\dashboard.html" start "" "reports\latest\dashboard.html"
pause
