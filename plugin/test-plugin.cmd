@echo off
rem Builds and runs the plugin tests (plugin-test.cpp), without the game. Needs the MSVC x64 build tools, like build.cmd.
setlocal
cd /d "%~dp0"
set "VCVARS="
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq delims=" %%V in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VCVARS=%%V\VC\Auxiliary\Build\vcvars64.bat"
if not exist "%VCVARS%" echo The C++ build tools of Visual Studio are missing.& exit /b 1
call "%VCVARS%" >nul || exit /b 1
if not exist ".build" mkdir ".build"
cl /nologo /std:c++20 /EHsc /O2 /W3 /DNOMINMAX /Fo.build\ /Fe.build\plugin-test.exe "plugin-test.cpp" >.build\test-build.log || (type .build\test-build.log & exit /b 1)
.build\plugin-test.exe
exit /b %errorlevel%
