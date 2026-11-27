@echo off
title WMS - Ver kiosko LOCAL (no produccion)
color 0B

:: Arranca el codigo de esta carpeta en local y abre el kiosko de PRENSAS.
:: No toca la app de produccion ni el kiosko que esta en uso (perfil de navegador aparte).

set "CARPETA=%~dp0aplicacion"
set "SECCION=PRENSAS"
set "URL=https://localhost:3000/?kiosko=%SECCION%"

if not exist "%CARPETA%\node_modules\.bin\vite.cmd" (
    echo  [X] Falta node_modules en aplicacion. No se puede arrancar en local.
    pause
    exit /b 1
)

echo.
echo  Arrancando servidor local en https://localhost:3000 ...
echo  (Se abre una ventana "WMS servidor local". Cierrala para parar.)
echo.
start "WMS servidor local" cmd /k "cd /d "%CARPETA%" && npm run dev"

timeout /t 6 /nobreak >nul

set "NAVEGADOR="
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" set "NAVEGADOR=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not defined NAVEGADOR if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" set "NAVEGADOR=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not defined NAVEGADOR if exist "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" set "NAVEGADOR=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

if not defined NAVEGADOR (
    echo  [X] No se encontro Chrome ni Edge.
    pause
    exit /b 1
)

start "" "%NAVEGADOR%" --user-data-dir="%~dp0kiosko-local" --no-first-run --new-window "%URL%"

echo  Abierto: %URL%
echo  La primera vez el navegador avisara del certificado local: Avanzado ^> Continuar.
echo.
pause
