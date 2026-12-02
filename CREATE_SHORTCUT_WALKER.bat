@echo off
REM ============================================================
REM  WALKER IA 8.1 - Cria atalho na area de trabalho
REM ============================================================
setlocal
cd /d "%~dp0"

set "TARGET=%~dp0START_WALKER.bat"
set "ICON=%SystemRoot%\System32\shell32.dll,167"

echo  Criando atalho "WALKER IA 8.1" na area de trabalho...

powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$desktop = [Environment]::GetFolderPath('Desktop');" ^
  "$lnk = $ws.CreateShortcut((Join-Path $desktop 'WALKER IA 8.1.lnk'));" ^
  "$lnk.TargetPath = '%TARGET%';" ^
  "$lnk.WorkingDirectory = '%~dp0';" ^
  "$lnk.IconLocation = '%ICON%';" ^
  "$lnk.Description = 'Iniciar WALKER IA 8.1';" ^
  "$lnk.Save();" ^
  "Write-Host 'Atalho criado na area de trabalho.'"

echo.
pause
endlocal