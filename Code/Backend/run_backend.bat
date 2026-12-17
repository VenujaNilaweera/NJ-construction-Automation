@echo off
rem Keeps the backend running (recording, alarms, phone logins), also when the app is closed.
rem Started hidden by run_backend.vbs. If the backend stops, it starts again after 5 seconds.
cd /d "%~dp0"
:again
rem stop.flag: an admin shut the server down. Starting the app removes it.
if exist stop.flag exit /b
netstat -ano | findstr /R /C:"127.0.0.1:8000 .*LISTENING" >nul
if errorlevel 1 ".venv\Scripts\python.exe" -m uvicorn app.main:app --port 8000 --no-access-log --no-use-colors --timeout-graceful-shutdown 3 >> backend.log 2>&1
ping -n 6 127.0.0.1 >nul
goto again
