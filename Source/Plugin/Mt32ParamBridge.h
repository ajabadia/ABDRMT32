#pragma once
// Mt32ParamBridge.h — Maps flat registry parameter IDs <-> La50SoundEngine keys and groups.

#include <cstdint>
#include <cstring>
#include <string_view>

namespace abd::mt32::plugin
{

inline std::uint32_t groupIdForName(const char* name) noexcept
{
    if (!name) return 1u;
    if (std::strcmp(name, "Oscillators") == 0) return 1u;
    if (std::strcmp(name, "Filter") == 0)      return 2u;
    if (std::strcmp(name, "Envelopes") == 0)   return 3u;
    if (std::strcmp(name, "LFO") == 0)         return 4u;
    if (std::strcmp(name, "Pitch") == 0)       return 5u;
    if (std::strcmp(name, "Voice") == 0)       return 6u;
    if (std::strcmp(name, "Effects") == 0)     return 7u;
    if (std::strcmp(name, "Master") == 0)      return 8u;
    return 1u;
}

inline std::string_view toEngineKey(std::string_view key, char (&buf)[48]) noexcept
{
    if (key.size() >= 48 || (key.rfind("u_", 0) != 0 && key.rfind("l_", 0) != 0))
        return key;
    for (std::size_t i = 0; i < key.size(); ++i)
        buf[i] = (key[i] == '_') ? '.' : key[i];
    return { buf, key.size() };
}

} // namespace abd::mt32::plugin
