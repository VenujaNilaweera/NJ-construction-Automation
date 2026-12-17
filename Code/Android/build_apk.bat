@echo off
rem Builds apk\NJ-BMS.apk and runs the unit tests.
cd /d "%~dp0"
call "C:\Users\MSI\tools\gradle-8.9\bin\gradle.bat" testReleaseUnitTest assembleRelease
