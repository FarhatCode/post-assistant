@echo off
rem Запуск HTTP-обёртки над opencode serve (бесплатная модель).
rem Первый запуск создаст %APPDATA%\opencode-service\config.json с паролем и портами.
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
python "%~dp0oc_service.py" %*
