@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m streamlit run app.py --server.address 127.0.0.1
) else (
    py -3 -m streamlit run app.py --server.address 127.0.0.1
)
if errorlevel 1 (
    echo See README.md for installation steps.
    pause
)
