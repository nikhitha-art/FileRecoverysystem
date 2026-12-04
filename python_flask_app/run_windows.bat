@echo off
title Recycle Rescue - File Recovery System
echo Starting Recycle Rescue (Python + Flask + SQLite)...
echo.
python -m pip install -r requirements.txt
echo.
start "" http://127.0.0.1:5000
python app.py
pause
