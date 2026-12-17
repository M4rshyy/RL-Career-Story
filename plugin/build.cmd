@echo off
rem Builds rlcstorymoments.dll. Needs the MSVC x64 build tools and the BakkesMod SDK (installed with BakkesMod).
setlocal
cd /d "%~dp0"
set "SDK=%APPDATA%\bakkesmod\bakkesmod\bakkesmodsdk"
if not "%~1"=="" set "SDK=%~1"
set "VCVARS="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq delims=" %%V in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VCVARS=%%V\VC\Auxiliary\Build\vcvars64.bat"
if not exist "%VCVARS%" echo The C++ build tools of Visual Studio are missing.& exit /b 1
call "%VCVARS%" >nul || exit /b 1
if not exist ".build" mkdir ".build"
cl /nologo /std:c++20 /EHsc /O2 /MT /DNOMINMAX /LD /I"%SDK%\include" /Fo.build\ "rlcstorymoments.cpp" /link /OUT:"rlcstorymoments.dll" /IMPLIB:".build\rlcstorymoments.lib" "%SDK%\lib\pluginsdk.lib" user32.lib
exit /b %errorlevel%
