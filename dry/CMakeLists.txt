cmake_minimum_required(VERSION 3.22)
project(ABDRMT32 VERSION 0.1.0 LANGUAGES C CXX)
if(MSVC)
    set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

if(DEFINED ENV{ABDSHARED_CODE_DIR} AND NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "$ENV{ABDSHARED_CODE_DIR}")
endif()
if(NOT DEFINED ABDSHARED_CODE_DIR)
    set(ABDSHARED_CODE_DIR "${CMAKE_CURRENT_LIST_DIR}/../../ABDShared/Code")
endif()
set(ABDSHARED_CODE_DIR "${ABDSHARED_CODE_DIR}" CACHE PATH "Path to ABDShared Code directory")

include("${ABDSHARED_CODE_DIR}/PluginWrapper/PluginWrapper.cmake")
abd_init_dry_project()
add_subdirectory("${ABDSHARED_CODE_DIR}" "${CMAKE_BINARY_DIR}/ABDShared_build")
include("${ABDSHARED_CODE_DIR}/PluginWrapper/SynthFactory.cmake")

set(MT32_ROOT "${CMAKE_CURRENT_LIST_DIR}/..")
include("${MT32_ROOT}/DspSources.cmake")

abd_declare_synth_engine(
    TARGET abdrmt32_engine
    ROOT_DIR "${MT32_ROOT}"
    SOURCES ${ABDRMT32_ADAPTER_SOURCES}
    COMPILE_DEFS ABDRMT32_HAS_WORKSPACE_SEEDER=1
    LINK_LIBS ABDShared::LinearArithmetic ABDShared::StructuredRompler ABDShared::SynthEngines ABDShared::SynthCore ABDShared::DspCore ABDShared::DspEffects ABDShared::DiagnosticProbe ABDShared::PluginWrapper
)

abd_declare_synth_plugin_from_manifest(
    TARGET ABDRMT32
    ROOT_DIR "${MT32_ROOT}"
    ENGINE_LIB abdrmt32_engine
    VERSION "0.1.0"
)

set(MT32_ROM_BANK_SIDECAR "${MT32_ROOT}/../WORKING FOLDER/ABDSynths/ABDRMT32/Banks/Factory/Roland_CM32L_V102.abdbank")
if(EXISTS "${MT32_ROM_BANK_SIDECAR}")
    foreach(_tgt IN ITEMS ABDRMT32_Standalone ABDRMT32_VST3 ABDRMT32_CLAP)
        if(TARGET ${_tgt})
            add_custom_command(TARGET ${_tgt} POST_BUILD
                COMMAND ${CMAKE_COMMAND} -E make_directory "$<TARGET_FILE_DIR:${_tgt}>/FactoryBanks/ABDRMT32"
                COMMAND ${CMAKE_COMMAND} -E copy_if_different "${MT32_ROM_BANK_SIDECAR}" "$<TARGET_FILE_DIR:${_tgt}>/FactoryBanks/ABDRMT32/Roland_CM32L_V102.abdbank"
                COMMENT "Staging Roland_CM32L_V102.abdbank sidecar seed next to ${_tgt}"
            )
        endif()
    endforeach()
endif()

add_executable(ABDRMT32_DrySmoke "${MT32_ROOT}/Tests/Mt32DrySmoke.cpp")
target_link_libraries(ABDRMT32_DrySmoke PRIVATE abdrmt32_engine)
target_compile_definitions(ABDRMT32_DrySmoke PRIVATE ABDRMT32_TEST_BANK_PATH="${MT32_ROM_BANK_SIDECAR}")

enable_testing()
add_test(NAME ABDRMT32_DrySmoke COMMAND ABDRMT32_DrySmoke)
abd_add_synth_tier1_gate(TARGET ABDRMT32_Tier1Gate PLUGIN_TARGET ABDRMT32 ENGINE_LIB abdrmt32_engine GOLDEN_FILE "${MT32_ROOT}/Tests/fixtures/golden_audio.json")
