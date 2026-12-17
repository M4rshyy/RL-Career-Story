@echo off
rem Finds RL Career Hub and runs story-launcher.js on it. Used by "Start Career Story.bat" and "Uninstall.bat".
rem Hub somewhere unusual? Put its folder on the first line of hub-folder.txt, next to "Start Career Story.bat".
setlocal EnableExtensions DisableDelayedExpansion
set "HUB="
if exist "%~dp0..\hub-folder.txt" set /p HUB=<"%~dp0..\hub-folder.txt"
if defined HUB if exist "%HUB%\RL Career Hub.exe" goto found
for %%D in ("%ProgramFiles%\RL Career Hub" "%LOCALAPPDATA%\Programs\RL Career Hub" "%LOCALAPPDATA%\Programs\rl-career-hub") do if exist "%%~D\RL Career Hub.exe" set "HUB=%%~D" & goto found
for %%K in (HKLM HKCU) do for /f "tokens=2,*" %%A in ('reg query "%%K\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall" /s /v DisplayIcon 2^>nul ^| findstr /i /c:"RL Career Hub.exe"') do for /f "delims=," %%I in ("%%B") do if exist "%%~I" set "HUB=%%~dpI" & goto trim
echo Could not find RL Career Hub on this PC.
echo Install it first. If it is installed, make a file called hub-folder.txt in this folder
echo and put the folder that has "RL Career Hub.exe" in it on the first line.
exit /b 1
:trim
if "%HUB:~-1%"=="\" set "HUB=%HUB:~0,-1%"
:found
set ELECTRON_RUN_AS_NODE=1
rem One line: an update can replace this file while it runs.
("%HUB%\RL Career Hub.exe" --experimental-websocket "%~dp0story-launcher.js" --hub "%HUB%" %* && exit /b 0) || exit /b 1
