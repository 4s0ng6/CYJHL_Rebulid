@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 -B build.py %*
goto done
:python
python -B build.py %*
:done
set "result=%errorlevel%"
if "%~1"=="" pause
exit /b %result%
