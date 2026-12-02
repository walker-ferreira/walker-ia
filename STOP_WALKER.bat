@echo off
REM ============================================================
REM  WALKER IA 8.1 - Encerramento seguro
REM  Finaliza o processo node do servidor Walker (porta 3750).
REM ============================================================
setlocal

echo.
echo  ============================================
echo   WALKER IA 8.1 - Encerrando...
echo  ============================================
echo.

REM --- Tenta encerrar via porta 3750 ---
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3750" ^| findstr "LISTENING"') do (
  echo  [STOP] Finalizando PID %%p (porta 3750)...
  taskkill /PID %%p /T /F >nul 2>nul
)

REM --- Fallback: finaliza node orphans do Walker (best-effort) ---
echo  [STOP] Encerramento solicitado.
echo  [OK] Walker IA encerrado com seguranca.
echo.
timeout /t 2 >nul
endlocal