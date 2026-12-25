cmake_minimum_required(VERSION 3.22)
project(ABDRMT32_Headless VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

enable_testing()

if(NOT ABDSHARED_CODE_DIR AND DEFINED ENV{ABDSHARED_CODE_DIR})
    set(ABDSHARED_CODE_DIR "$ENV{ABDSHARED_CODE_DIR}")
endif()
if(NOT ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code")
endif()
set(ABDSHARED_BUILD_SYNTHCORE_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_SYNTHENGINES_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_DSPCORE_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_DSPEFFECTS_TESTS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREDRIVERS OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_HARDWAREMIDIDETECT OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_BANKMANAGER OFF CACHE BOOL "" FORCE)
set(ABDSHARED_BUILD_PLUGINWRAPPER OFF CACHE BOOL "" FORCE)

add_subdirectory("${ABDSHARED_CODE_DIR}" "${CMAKE_BINARY_DIR}/ABDShared_build")
include("${CMAKE_CURRENT_LIST_DIR}/DspSources.cmake")

set(ABDRMT32_TEST_BANK_PATH "${CMAKE_CURRENT_LIST_DIR}/../WORKING FOLDER/ABDSynths/ABDRMT32/Banks/Factory/Roland_CM32L_V102.abdbank"
    CACHE FILEPATH "Factory Roland_CM32L_V102.abdbank fixture for C++ tests; bank checks skip when missing")
get_filename_component(ABDRMT32_TEST_BANK_PATH_ABS "${ABDRMT32_TEST_BANK_PATH}" ABSOLUTE BASE_DIR "${CMAKE_CURRENT_LIST_DIR}")
file(TO_CMAKE_PATH "${ABDRMT32_TEST_BANK_PATH_ABS}" ABDRMT32_TEST_BANK_PATH_CMAKE)

add_executable(ABDRMT32_DrySmoke
    Tests/Mt32DrySmoke.cpp
    ${ABDRMT32_ADAPTER_SOURCES}
)
target_include_directories(ABDRMT32_DrySmoke PRIVATE
    "${CMAKE_CURRENT_LIST_DIR}/Source"
    "${ABDSHARED_CODE_DIR}"
    "${ABDSHARED_CODE_DIR}/../SDKs/choc"
)
target_compile_definitions(ABDRMT32_DrySmoke PRIVATE
    ABDRMT32_TEST_BANK_PATH="${ABDRMT32_TEST_BANK_PATH_CMAKE}"
)
target_link_libraries(ABDRMT32_DrySmoke PRIVATE
    ABDShared::LinearArithmetic
    ABDShared::StructuredRompler
    ABDShared::SynthEngines
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::DiagnosticProbe
    ABDShared::Testing
)
add_test(NAME ABDRMT32_DrySmoke COMMAND ABDRMT32_DrySmoke)

add_executable(ABDRMT32_PluginAdapterTests
    Tests/Mt32PluginAdapterTests.cpp
    ${ABDRMT32_ADAPTER_SOURCES}
)
target_include_directories(ABDRMT32_PluginAdapterTests PRIVATE
    "${CMAKE_CURRENT_LIST_DIR}/Source"
    "${ABDSHARED_CODE_DIR}"
    "${ABDSHARED_CODE_DIR}/../SDKs/choc"
)
target_compile_definitions(ABDRMT32_PluginAdapterTests PRIVATE
    ABDRMT32_TEST_BANK_PATH="${ABDRMT32_TEST_BANK_PATH_CMAKE}"
)
target_link_libraries(ABDRMT32_PluginAdapterTests PRIVATE
    ABDShared::LinearArithmetic
    ABDShared::StructuredRompler
    ABDShared::SynthEngines
    ABDShared::SynthCore
    ABDShared::DspCore
    ABDShared::DspEffects
    ABDShared::DiagnosticProbe
    ABDShared::Testing
)
add_test(NAME ABDRMT32_PluginAdapterTests COMMAND ABDRMT32_PluginAdapterTests)
