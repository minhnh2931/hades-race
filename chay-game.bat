@echo off
cd /d "%~dp0"
echo Dang mo server game Hades Race tai http://localhost:8080 ...
start "" http://localhost:8080
python -m http.server 8080
