@echo off
rem Takes Career Story off this PC. Your careers stay.
title RL Career Story - uninstall
echo This takes the Career Story plugin out of BakkesMod and its bot hook off this PC.
echo Your careers stay. If your player is on loan, end the loan first (STORY page).
echo.
choice /c YN /m "Uninstall Career Story"
if errorlevel 2 exit /b 0
choice /c NY /m "Delete your ranked progress and other Career Story data too"
if errorlevel 2 (call "%~dp0launcher\run.cmd" --uninstall --data-too) else (call "%~dp0launcher\run.cmd" --uninstall)
pause
