@echo off
setlocal
cd /d "%~dp0"
echo WALKER IA V10.1 - instalacao e atualizacao do frontend
where node >nul 2>nul || goto :failed
where npm >nul 2>nul || goto :failed
if not exist ".env" copy /Y ".env.example" ".env" >nul
call npm ci --no-audit --no-fund
if errorlevel 1 goto :failed
call npm --prefix frontend ci --no-audit --no-fund
if errorlevel 1 goto :failed
call npm run build:ui
if errorlevel 1 goto :failed
echo Instalacao concluida. Configure suas chaves gratuitas no .env e execute START_WALKER.bat.
pause
exit /b 0
:failed
echo [ERRO] Instalacao ou build nao concluido. Consulte a mensagem acima. Nao considere a interface atualizada.
pause
exit /b 1
