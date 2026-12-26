@echo off
title Tramoya - Publicado en internet
cd /d "%~dp0"
where node >nul 2>nul || (echo Necesitas instalar Node.js 22 o superior: https://nodejs.org & pause & exit /b 1)
if not exist tools\cloudflared.exe (
  echo Falta tools\cloudflared.exe. Descargalo de https://github.com/cloudflare/cloudflared/releases
  pause & exit /b 1
)
if not exist node_modules call npm install
if not exist dist\index.html call npm run build

rem Arranca el servidor en otra ventana si no esta corriendo ya.
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) { exit 1 }"
if errorlevel 1 (
  start "Tramoya servidor" cmd /k node server\index.js
  timeout /t 3 /nobreak >nul
)

echo.
echo ================================================================
echo  Busca abajo la linea con  https://....trycloudflare.com
echo  Ese es el link publico: abre desde cualquier celular o red.
echo  El link deja de funcionar al cerrar esta ventana o apagar la PC,
echo  y cambia cada vez que vuelves a publicar.
echo ================================================================
echo.
tools\cloudflared.exe tunnel --no-autoupdate --url http://localhost:3000
pause
