@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - AUTOMATIC BENCHMARK SUITE
echo ==================================================
cd /d "%~dp0"
node benchmarks\runner.mjs "%~dp0"
if errorlevel 1 (
  echo [ERRO] Falha ao executar benchmark.
  pause
  exit /b 1
)
echo.
echo Benchmark concluido.
pause
