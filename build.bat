@echo off
setlocal enabledelayedexpansion

echo =======================================================
echo   ABDRMT32 (Roland MT-32 / CM-32L) - Build Pipeline
echo =======================================================

cd /d "%~dp0"

set "NO_PAUSE=0"
if /I "%~1"=="nopause" set "NO_PAUSE=1"
if /I "%~2"=="nopause" set "NO_PAUSE=1"

where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    if exist "%LOCALAPPDATA%\nvm\v24.21.0\node.exe" (
        set "PATH=%LOCALAPPDATA%\nvm\v24.21.0;%PATH%"
    ) else if exist "C:\Program Files\nodejs\node.exe" (
        set "PATH=C:\Program Files\nodejs;%PATH%"
    )
)

where cmake >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] cmake not found in PATH
    goto error_exit
)

where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] node not found in PATH
    goto error_exit
)

REM [1/4] Compile WebAssembly DSP module and deploy to WebUI
if defined SKIP_WASM (
    echo [1/4] WASM skipped ^(SKIP_WASM=1^).
) else if exist "wasm\build_wasm.bat" (
    echo [1/4] Compiling WebAssembly ^(WASM^) and deploying to WebUI...
    pushd wasm
    call build_wasm.bat
    set WASM_ERR=!ERRORLEVEL!
    popd
    if !WASM_ERR! neq 0 goto error_exit
) else (
    echo [1/4] wasm\build_wasm.bat not found.
    goto error_exit
)

REM [2/4] Build offline WebUI bundle (WebUI\dist)
if defined SKIP_WEBUI (
    echo [2/4] WebUI build skipped ^(SKIP_WEBUI=1^).
) else (
    set "VITE_BIN="
    if exist "node_modules\.bin\vite.cmd" set "VITE_BIN=node_modules\.bin\vite.cmd"
    if not defined VITE_BIN if exist "..\node_modules\.bin\vite.cmd" set "VITE_BIN=..\node_modules\.bin\vite.cmd"
    if not defined VITE_BIN (
        echo [ERROR] vite.cmd not found. Run 'pnpm install' in D:\desarrollos\ABDSynths.
        goto error_exit
    )
    echo [2/4] Building WebUI bundle ^(WebUI\dist^)...
    call "!VITE_BIN!" build
    if !ERRORLEVEL! neq 0 goto error_exit
    if exist "..\ABDShared\Scripts\webui\build_webui.mjs" (
        node "..\ABDShared\Scripts\webui\build_webui.mjs" --dist "WebUI\dist"
        if !ERRORLEVEL! neq 0 goto error_exit
    )
)

REM [3/4] Build native PluginWrapper targets (CLAP / VST3 / VST2 / Standalone)
echo [3/4] Building native PluginWrapper targets ^(CLAP / VST3 / VST2 / Standalone^)...
taskkill /F /IM ABDRMT32.exe >nul 2>nul
if not exist "build-dry\CMakeCache.txt" (
    cmake -S dry -B build-dry -G "Visual Studio 18 2026" -A x64 -DABD_AUTO_BUILD_WEBUI=OFF
) else (
    cmake -S dry -B build-dry -DABD_AUTO_BUILD_WEBUI=OFF
)
if !ERRORLEVEL! neq 0 goto error_exit
cmake --build build-dry --config Release --target ABDRMT32_CLAP ABDRMT32_VST3 ABDRMT32_VST2 ABDRMT32_Standalone ABDRMT32_DrySmoke --parallel
if !ERRORLEVEL! neq 0 goto error_exit

REM [4/4] Run Smoke Test & verify embedded WebUI bundle
echo [4/4] Running ABDRMT32_DrySmoke and verifying embedded WebUI...
build-dry\Release\ABDRMT32_DrySmoke.exe
if !ERRORLEVEL! neq 0 goto error_exit

if exist "..\ABDShared\Scripts\webui\verify_embedded_bundle.mjs" if exist "build-dry\Release\ABDRMT32.exe" (
    node "..\ABDShared\Scripts\webui\verify_embedded_bundle.mjs" --binary "build-dry\Release\ABDRMT32.exe" --require index.html --require assets/
    if !ERRORLEVEL! neq 0 goto error_exit
)

echo =======================================================
echo  [OK] ABDRMT32 Build ^& WASM Deploy Succeeded!
echo =======================================================
if "%NO_PAUSE%"=="0" pause
exit /b 0

:error_exit
echo [ERROR] ABDRMT32 build pipeline failed.
if "%NO_PAUSE%"=="0" pause
exit /b 1
