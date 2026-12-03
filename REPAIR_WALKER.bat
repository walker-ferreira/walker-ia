@echo off
REM ============================================================
REM  WALKER IA 8.1 - Reparo / Diagnostico
REM  Verifica dependencias, integridade e recupera sessao.
REM ============================================================
setlocal
cd /d "%~dp0"

echo.
echo  ============================================
echo   WALKER IA 8.1 - Reparo e Diagnostico...
echo  ============================================
echo.

REM --- Node ---
where node >nul 2>nul
if errorlevel 1 (
  echo  [ERRO] Node.js ausente. Instale Node 18+.
  goto :fim
)
for /f "delims=" %%v in ('node --version') do echo  [OK] Node %%v

REM --- Python (para ferramentas criativas/multimodal) ---
where python >nul 2>nul
if errorlevel 1 (
  echo  [AVISO] Python ausente. TTS/Computer Use podem nao funcionar.
) else (
  for /f "delims=" %%v in ('python --version 2^>^&1') do echo  [OK] %%v
)

REM --- Dependencias npm ---
if not exist "node_modules" (
  echo  [REPARO] node_modules ausente. Execute: npm install
) else (
  echo  [OK] node_modules presente
)

REM --- Integridade do nucleo ---
node -e "import('./core/orchestrator.js').then(()=>console.log('  [OK] orquestrador OK')).catch(e=>console.log('  [ERRO]',e.message))"

REM --- Backup automatico ---
if not exist "backups" mkdir "backups"
set STAMP=%date:~-4%%date:~3,2%%date:~0,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set STAMP=%STAMP: =0%
echo  [BACKUP] Criando backup em backups\repair_%STAMP%
if exist "core" xcopy /E /I /Y /Q "core" "backups\repair_%STAMP%\core" >nul 2>nul
if exist "agents" xcopy /E /I /Y /Q "agents" "backups\repair_%STAMP%\agents" >nul 2>nul
echo  [OK] Backup concluido.

:fim
echo.
echo  Diagnostico finalizado.
echo.
pause
endlocal