@echo off
title Tramoya - Coordinacion teatral
cd /d "%~dp0"
where node >nul 2>nul || (echo Necesitas instalar Node.js 22 o superior: https://nodejs.org & pause & exit /b 1)
if not exist node_modules (
  echo Instalando dependencias, solo la primera vez...
  call npm install || (pause & exit /b 1)
)
if not exist dist\index.html (
  echo Compilando la pagina web...
  call npm run build || (pause & exit /b 1)
)
echo.
echo Deja esta ventana abierta durante el ensayo o la funcion.
node server\index.js
pause
