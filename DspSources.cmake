# Shared JUCE-free C++20 adapter sources for ABDRMT32.
# Consumed identically by dry/CMakeLists.txt and wasm/CMakeLists.txt.

set(ABDRMT32_ADAPTER_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/Source/Plugin/Mt32PluginAdapter.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Plugin/Mt32PluginAudio.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Plugin/Mt32PluginBootstrap.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Plugin/Mt32PluginState.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/Source/Plugin/Mt32PluginRpc.cpp"
)
