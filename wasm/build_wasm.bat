@echo off
echo =======================================================
echo     ABDRMT32 - Compilacion WebAssembly (WASM)
echo =======================================================

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

if exist "D:\desarrollos\emsdk\emsdk_env.bat" call "D:\desarrollos\emsdk\emsdk_env.bat"
if defined EMSDK if exist "%EMSDK%\emsdk_env.bat" call "%EMSDK%\emsdk_env.bat"
if exist "C:\emsdk\emsdk_env.bat" call "C:\emsdk\emsdk_env.bat"

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

echo [ERROR] Emscripten SDK (emcmake) no encontrado.
exit /b 1

:EMSDK_OK
cd /d "%~dp0"
if not exist build_wasm mkdir build_wasm

echo [1/3] Configurando CMake con Emscripten (Ninja)...
call emcmake cmake -G Ninja -S . -B build_wasm -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O2 -DNDEBUG"
if errorlevel 1 goto :ERROR

echo [2/3] Compilando modulo abdrmt32_dsp...
cmake --build build_wasm --target abdrmt32_dsp
if errorlevel 1 goto :ERROR

echo [3/3] Copiando artefactos a WebUI/src/wasm/ y WebUI/dist/wasm/...
if not exist ..\WebUI\src\wasm mkdir ..\WebUI\src\wasm
copy /Y build_wasm\abdrmt32_dsp.wasm ..\WebUI\src\wasm\ >nul
if exist ..\WebUI\src\wasm\abdrmt32_dsp.js del /Q ..\WebUI\src\wasm\abdrmt32_dsp.js
if not exist ..\WebUI\dist\wasm mkdir ..\WebUI\dist\wasm
copy /Y build_wasm\abdrmt32_dsp.wasm ..\WebUI\dist\wasm\ >nul
if exist ..\WebUI\dist\wasm\abdrmt32_dsp.js del /Q ..\WebUI\dist\wasm\abdrmt32_dsp.js

echo =======================================================
echo  Compilacion WebAssembly ABDRMT32 finalizada!
echo =======================================================
exit /b 0

:ERROR
cd ..
echo [ERROR] Fallo en la compilacion WASM de ABDRMT32.
exit /b 1
