@echo off
chcp 65001 >nul
echo ==================================================
echo  WALKER IA V10.2 - AUTO-REPAIR ENGINE
echo ==================================================
cd /d "%~dp0"
set /p AUTH="Autorizar reparos sensiveis (S/N)? Reparos simples serao aplicados: "
if /i "%AUTH%"=="S" (
  node recovery\auto-repair.mjs --apply-safe --authorize
) else (
  node recovery\auto-repair.mjs --apply-safe
)
pause
