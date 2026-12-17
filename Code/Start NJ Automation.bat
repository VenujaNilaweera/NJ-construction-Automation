@echo off
rem ============================================================================
rem  NJ Automation - one-click start
rem    Opens the desktop app (Electron, loads UI\out). The app starts the Python server itself (log in
rem    Backend\backend.log) and stops it when the app is closed. Nothing runs in the background or at sign-in.
rem
rem  The desktop shortcut runs this through "Start NJ Automation.vbs", which hides this console window.
rem  Double-click this .bat directly instead when you want to see what is happening (troubleshooting).
rem ============================================================================
title NJ Automation
set "ROOT=%~dp0"
set "UI=%ROOT%UI"

rem ---- desktop app --------------------------------------------------------
cd /d "%UI%"
if not exist "out\index.html" (
    echo First start: building the UI, this takes a minute...
    call npm run build
)
echo Opening NJ Automation...
call npx electron . %*
