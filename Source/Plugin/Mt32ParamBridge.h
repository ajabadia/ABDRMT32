#pragma once
// Mt32ParamBridge.h — Maps flat registry parameter IDs <-> La50SoundEngine keys and groups.

#include <array>
#include <cstdint>
#include <cstring>
#include <string_view>
#include <utility>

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

// Brand-neutral LA32 registry suffixes (shared with ABDRD110) -> native codec field names
// (La50PartialParams keeps the CM-32L/MT-32 byte names; see La50ParamCodec.cpp).
inline constexpr std::array<std::pair<std::string_view, std::string_view>, 3> kEngineSuffixAliases {{
    { "penvDepth", "mt32PenvDepth" },
    { "lfoRate",   "mt32LfoRate" },
    { "lfoDepth",  "mt32LfoDepth" },
}};

inline std::string_view toEngineKey(std::string_view key, char (&buf)[48]) noexcept
{
    if (key.size() >= sizeof(buf) || (key.rfind("u_", 0) != 0 && key.rfind("l_", 0) != 0))
        return key;
    const std::size_t n = key.size();
    for (std::size_t i = 0; i < n; ++i)
        buf[i] = (key[i] == '_') ? '.' : key[i];
    const std::string_view conv { buf, n };
    const std::size_t dot = conv.rfind('.');
    if (dot == std::string_view::npos) return conv;
    const std::string_view suffix = conv.substr(dot + 1);
    for (const auto& [from, to] : kEngineSuffixAliases)
    {
        if (suffix == from && dot + 1 + to.size() < sizeof(buf))
        {
            std::memcpy(buf + dot + 1, to.data(), to.size());
            return { buf, dot + 1 + to.size() };
        }
    }
    return conv;
}

} // namespace abd::mt32::plugin
