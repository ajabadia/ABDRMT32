#include "Mt32PluginAdapter.h"
#include "Mt32ParamBridge.h"

#include <choc/text/choc_JSON.h>

#include <algorithm>
#include <cmath>
#include <string>
#include <string_view>

namespace abd::mt32::plugin
{

void Abdrmt32PluginEngine::syncStoreFromEngine() noexcept
{
    auto& eng = standaloneEngine_.engine();
    char buf[48];
    for (std::size_t i = 0; i < kParamCount; ++i)
    {
        const auto& d = descriptors_[i];
        float v = d.defaultValue;
        if (eng.getParamByKey(toEngineKey(d.key, buf), v))
            paramStore_.setSlot(i, std::clamp(v, d.minValue, d.maxValue));
    }
}

bool Abdrmt32PluginEngine::setParamByKey(std::string_view key, float value) noexcept
{
    if (!std::isfinite(value)) return false;
    std::lock_guard<std::mutex> lk(engineMutex_);
    char buf[48];
    const std::string_view engineKey = toEngineKey(key, buf);
    const bool ok = standaloneEngine_.engine().setParamByKey(engineKey, value);
    if (ok)
    {
        for (std::size_t i = 0; i < kParamCount; ++i)
        {
            const auto& d = descriptors_[i];
            char b2[48];
            if (key == d.key || engineKey == toEngineKey(d.key, b2))
            {
                paramStore_.setSlot(i, std::clamp(value, d.minValue, d.maxValue));
                break;
            }
        }
    }
    return ok;
}

bool Abdrmt32PluginEngine::setEngineParamByKey(std::string_view key, float value) noexcept
{
    if (!std::isfinite(value)) return false;
    std::lock_guard<std::mutex> lk(engineMutex_);
    const bool ok = standaloneEngine_.engine().setParamByKey(key, value);
    if (ok) syncStoreFromEngine();
    return ok;
}

bool Abdrmt32PluginEngine::getParamByKey(std::string_view key, float& outValue) const noexcept
{
    std::lock_guard<std::mutex> lk(engineMutex_);
    char buf[48];
    return standaloneEngine_.engine().getParamByKey(toEngineKey(key, buf), outValue);
}

float Abdrmt32PluginEngine::getParamByIndex(std::uint32_t index) const noexcept
{
    return index < kParamCount ? paramStore_.getSlot(index) : 0.0f;
}

void Abdrmt32PluginEngine::setParamByIndex(std::uint32_t index, float plainValue) noexcept
{
    if (index >= kParamCount || !std::isfinite(plainValue)) return;
    const auto& d = descriptors_[index];
    const float clamped = std::clamp(plainValue, d.minValue, d.maxValue);
    std::lock_guard<std::mutex> lk(engineMutex_);
    paramStore_.setSlot(index, clamped);
    char buf[48];
    (void)standaloneEngine_.engine().setParamByKey(toEngineKey(d.key, buf), clamped);
}

std::string Abdrmt32PluginEngine::serializeStateJson() const
{
    std::lock_guard<std::mutex> lk(engineMutex_);
    const_cast<Abdrmt32PluginEngine*>(this)->applyPendingProgramChangeLocked();
    const std::string base = standaloneEngine_.engine().serializeStateJson();
    if (base.size() < 2 || base.back() != '}') return base;
    return base.substr(0, base.size() - 1) + ",\"presetIndex\":"
        + std::to_string(currentPresetIndex_.load(std::memory_order_relaxed)) + "}";
}

bool Abdrmt32PluginEngine::deserializeStateJson(std::string_view jsonText)
{
    std::lock_guard<std::mutex> lk(engineMutex_);
    if (jsonText.empty()) return false;
    try
    {
        const auto parsed = choc::json::parse(jsonText);
        if (parsed.isObject() && parsed.hasObjectMember("presetIndex"))
            currentPresetIndex_.store(static_cast<int>(parsed["presetIndex"].getWithDefault<double>(0.0)),
                                      std::memory_order_relaxed);
    }
    catch (...) {}
    const bool ok = standaloneEngine_.engine().deserializeStateJson(jsonText);
    if (ok) syncStoreFromEngine();
    return ok;
}

} // namespace abd::mt32::plugin
