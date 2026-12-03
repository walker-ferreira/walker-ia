@echo off
REM ============================================================
REM  WALKER IA 8.1 - Inicializacao independente (1 clique)
REM  Inicia backend + Central de Controle. Funciona sem Kilo.
REM ============================================================
setlocal
cd /d "%~dp0"

echo.
echo  ============================================
echo   WALKER IA 8.1 - Iniciando plataforma...
echo  ============================================
echo.

REM --- Verifica Node.js ---
where node >nul 2>nul
if errorlevel 1 (
  echo  [ERRO] Node.js nao encontrado. Instale Node 18+ em https://nodejs.org
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node --version') do set NODEV=%%v
echo  [OK] Node.js %NODEV%

REM --- Verifica .env (sem expor conteudo) ---
if not exist ".env" (
  echo  [AVISO] .env nao encontrado. Configure as chaves de API antes de usar a IA.
) else (
  echo  [OK] .env presente
)

REM --- Diagnostico rapido de dependencias ---
echo.
echo  [Diagnostico] Verificando dependencias...
node -e "try{require.resolve('./core/orchestrator.js');console.log('  [OK] nucleo carregavel')}catch(e){console.log('  [ERRO] nucleo:',e.message)}"

REM --- Recuperacao de sessao (se houver) ---
if exist "sessions\*.json" (
  echo  [OK] Sessoes disponiveis para recuperacao
)

REM --- Inicia o servidor (backend + UI) ---
echo.
echo  [START] Iniciando Central de Controle em http://127.0.0.1:3750
echo  [START] Feche esta janela ou rode STOP_WALKER.bat para encerrar.
echo.

REM Abre o navegador apos 3s (best-effort)
start "" /b cmd /c "timeout /t 3 >nul & start http://127.0.0.1:3750"

node index.js --server

endlocal