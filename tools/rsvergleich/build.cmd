@echo off
rem Baut tools\rsvergleich\build\bin\rs_main.exe (Visual Studio Build Tools, CMake, Ninja). Aufruf: tools\rsvergleich\build.cmd
setlocal
set VS=C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools
set CM=%VS%\Common7\IDE\CommonExtensions\Microsoft\CMake
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set PATH=%CM%\CMake\bin;%CM%\Ninja;%PATH%
cd /d "%~dp0"
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release || exit /b 1
cmake --build build || exit /b 1
echo OK: %~dp0build\bin\rs_main.exe
