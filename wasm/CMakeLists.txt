cmake_minimum_required(VERSION 3.22)
project(ABDRMT32_WASM LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(ABDSHARED_CODE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../ABDShared/Code")
set(ABDSHARED_BUILD_SYNTHCORE_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_SYNTHENGINES_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_DSPCORE_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_DSPEFFECTS_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREDRIVERS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREMIDIDETECT OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_BANKMANAGER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_PLUGINWRAPPER OFF CACHE BOOL "" FORCE)

add_subdirectory("${ABDSHARED_CODE_DIR}" "${CMAKE_BINARY_DIR}/ABDShared_build")
include("${ABDSHARED_CODE_DIR}/PluginWrapper/WasmWrapper.cmake")
include("${CMAKE_CURRENT_SOURCE_DIR}/../DspSources.cmake")

add_library(abdrmt32_engine STATIC ${ABDRMT32_ADAPTER_SOURCES})
target_include_directories(abdrmt32_engine PUBLIC
    "${CMAKE_CURRENT_SOURCE_DIR}/../Source"
    "${ABDSHARED_CODE_DIR}"
    "${ABDSHARED_CODE_DIR}/../SDKs/choc"
)
target_compile_definitions(abdrmt32_engine PUBLIC __EMSCRIPTEN__=1)
target_compile_options(abdrmt32_engine PRIVATE -ffp-contract=off)
target_link_libraries(abdrmt32_engine PUBLIC
    ABDShared::LinearArithmetic
    ABDShared::StructuredRompler
    ABDShared::SynthEngines
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::DiagnosticProbe
)

abd_add_wasm_plugin(
    TARGET abdrmt32_dsp
    OUTPUT_NAME abdrmt32_dsp
    ENGINE_LIB abdrmt32_engine
    INITIAL_MEMORY 33554432
)
