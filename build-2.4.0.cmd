@echo off
setlocal
pushd "%~dp0" || exit /b 1
py -3 -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>nul
if errorlevel 1 goto python
py -3 -B "%~dp0build.py" %* --version 2.4.0
goto done
:python
python -B "%~dp0build.py" %* --version 2.4.0
:done
set "result=%errorlevel%"
popd
if "%~1"=="" pause
exit /b %result%
