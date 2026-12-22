cmake_minimum_required(VERSION 3.22)

if(APPLE AND NOT DEFINED CMAKE_OSX_ARCHITECTURES)
    set(CMAKE_OSX_ARCHITECTURES "x86_64;arm64" CACHE STRING "Build Universal Binary for macOS" FORCE)
endif()

project(ABDRMT32 VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(MSVC)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

set(ABDSHARED_BUILD_AUTOUPDATER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREDRIVERS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_BANKMANAGER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_AUDIOCOMPARATOR OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_PLUGINWRAPPER ON CACHE BOOL "" FORCE)

if(DEFINED ENV{ABDSHARED_CODE_DIR} AND NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "$ENV{ABDSHARED_CODE_DIR}")
endif()
if(NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "${CMAKE_CURRENT_LIST_DIR}/../../ABDShared/Code")
endif()
set(ABDSHARED_CODE_DIR "${ABDSHARED_CODE_DIR}" CACHE PATH "Path to ABDShared Code directory")
get_filename_component(ABDSHARED_SOURCE_ROOT "${ABDSHARED_CODE_DIR}" DIRECTORY)
add_subdirectory("${ABDSHARED_CODE_DIR}" "${CMAKE_BINARY_DIR}/ABDShared_build")

set(MT32_ROOT "${CMAKE_CURRENT_LIST_DIR}/..")
include("${MT32_ROOT}/DspSources.cmake")

add_library(abdrmt32_engine STATIC ${ABDRMT32_ADAPTER_SOURCES})
target_compile_definitions(abdrmt32_engine PRIVATE ABDRMT32_HAS_WORKSPACE_SEEDER=1)
target_include_directories(abdrmt32_engine PUBLIC
    "${MT32_ROOT}/Source"
    "${ABDSHARED_CODE_DIR}"
    "${ABDSHARED_SOURCE_ROOT}/SDKs/choc"
)
if(MSVC)
    target_compile_options(abdrmt32_engine PRIVATE /W4 /wd4324 /permissive- /Zc:__cplusplus /Zc:inline)
else()
    target_compile_options(abdrmt32_engine PRIVATE -Wall -Wextra -Wpedantic)
endif()
target_link_libraries(abdrmt32_engine PUBLIC
    ABDShared::LinearArithmetic
    ABDShared::StructuredRompler
    ABDShared::SynthEngines
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::DiagnosticProbe
    ABDShared::PluginWrapper
)

abd_add_synth_plugin(
    TARGET ABDRMT32
    OUTPUT_NAME "ABDRMT32"
    ENGINE_LIB abdrmt32_engine
    WEBUI_DIST_DIR "${MT32_ROOT}/WebUI/dist"
    WEBUI_SOURCE_DIR "${MT32_ROOT}/WebUI"
    BUNDLE_IDENTIFIER "com.abdsynths.abdrmt32"
    BUNDLE_VERSION "0.1.0"
    VST3_TUID "414244534D54333253594E5448303031"
    AU_MANUFACTURER_NAME "ABD Synths"
    AU_MANUFACTURER_CODE "ABDS"
    AU_SUBTYPE_CODE "MT32"
)

if(WIN32 AND TARGET ABDRMT32_Standalone AND EXISTS "${MT32_ROOT}/Assets/icons/abdrmt32.rc")
    target_sources(ABDRMT32_Standalone PRIVATE "${MT32_ROOT}/Assets/icons/abdrmt32.rc")
elseif(APPLE AND TARGET ABDRMT32_Standalone AND EXISTS "${MT32_ROOT}/Assets/icons/abdrmt32.icns")
    set_source_files_properties("${MT32_ROOT}/Assets/icons/abdrmt32.icns" PROPERTIES MACOSX_PACKAGE_LOCATION "Resources")
    target_sources(ABDRMT32_Standalone PRIVATE "${MT32_ROOT}/Assets/icons/abdrmt32.icns")
    set_target_properties(ABDRMT32_Standalone PROPERTIES MACOSX_BUNDLE_ICON_FILE "abdrmt32.icns")
endif()

set(MT32_ROM_BANK_SIDECAR "${MT32_ROOT}/Roland_CM32L_V102.abdbank")
if(NOT EXISTS "${MT32_ROM_BANK_SIDECAR}")
    set(MT32_ROM_BANK_SIDECAR "${MT32_ROOT}/../ABDMCX0X/WebUI/dist/banks/Roland_CM32L_V102.abdbank")
endif()
if(EXISTS "${MT32_ROM_BANK_SIDECAR}")
    foreach(_mt_tgt IN ITEMS ABDRMT32_Standalone ABDRMT32_VST3 ABDRMT32_CLAP)
        if(TARGET ${_mt_tgt})
            add_custom_command(TARGET ${_mt_tgt} POST_BUILD
                COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:${_mt_tgt}>/FactoryBanks/ABDRMT32"
                COMMAND ${CMAKE_COMMAND} -E copy_if_different "${MT32_ROM_BANK_SIDECAR}" "$<TARGET_FILE_DIR:${_mt_tgt}>/FactoryBanks/ABDRMT32/Roland_CM32L_V102.abdbank"
                COMMENT "Staging Roland_CM32L_V102.abdbank sidecar seed next to ${_mt_tgt}"
            )
        endif()
    endforeach()
endif()

add_executable(ABDRMT32_DrySmoke "${MT32_ROOT}/Tests/Mt32DrySmoke.cpp")
target_link_libraries(ABDRMT32_DrySmoke PRIVATE abdrmt32_engine)
target_compile_definitions(ABDRMT32_DrySmoke PRIVATE
    ABDRMT32_TEST_BANK_PATH="${MT32_ROM_BANK_SIDECAR}"
)
if(MSVC)
    target_compile_options(ABDRMT32_DrySmoke PRIVATE /W4 /wd4324 /permissive- /Zc:__cplusplus /Zc:inline)
endif()
enable_testing()
add_test(NAME ABDRMT32_DrySmoke COMMAND ABDRMT32_DrySmoke)
