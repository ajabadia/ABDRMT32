#include "Mt32PluginAdapter.h"
#include "Mt32ParamBridge.h"

#include <choc/text/choc_JSON.h>

#include <algorithm>
#include <cmath>
#include <string>
#include <string_view>

namespace abd::mt32::plugin
{

void Abdrmt32PluginEngine::drainControlMidiMirrorLocked() const noexcept
{
    Mt32MidiChunk chunk {};
    while (controlMidiMirrorQueue_.pop(chunk))
    {
        if (chunk.size == 0u) continue;
        if (chunk.size >= 6u && chunk.bytes[0] == 0xF0u && chunk.bytes[1] == 0x41u && chunk.bytes[3] == 0x16u)
        {
            if (controlEngine_.loadSysexBytes(chunk.bytes, chunk.size, 0))
                syncStoreFromEngine();
            continue;
        }
        const std::uint8_t status = chunk.bytes[0] & 0xF0u;
        if (status == 0xB0u && chunk.size >= 3u)
        {
            controlMidiRouter_.handleControlChange(
                static_cast<int>(chunk.bytes[1] & 0x7Fu),
                static_cast<int>(chunk.bytes[2] & 0x7Fu),
                controlEngine_, &paramStore_, descriptors_.data(), controlTransport_);
        }
        else if (status == 0xD0u && chunk.size >= 2u)
        {
            controlTransport_.aftertouch01 = static_cast<float>(chunk.bytes[1] & 0x7Fu) / 127.0f;
            controlEngine_.setTransportContext(controlTransport_);
        }
        else if (status == 0xE0u && chunk.size >= 3u)
        {
            const int raw14 = static_cast<int>(chunk.bytes[1] & 0x7Fu) | (static_cast<int>(chunk.bytes[2] & 0x7Fu) << 7);
            const float norm = static_cast<float>(raw14 - 8192) / 8192.0f;
            const float range = static_cast<float>(std::min<std::uint8_t>(12u, controlEngine_.patch().bendRange));
            controlTransport_.pitchBendSemitones = std::clamp(norm * range, -24.0f, 24.0f);
            controlEngine_.setTransportContext(controlTransport_);
        }
        else if (status == 0xC0u && chunk.size >= 2u)
        {
            const int prog = static_cast<int>(chunk.bytes[1] & 0x7Fu);
            if (prog >= 0 && prog < getFactoryPresetCount())
                (void)loadFactoryPresetLocked(prog);
        }
    }
}

void Abdrmt32PluginEngine::syncStoreFromEngine() const noexcept
{
    char buf[48];
    for (std::size_t i = 0; i < kParamCount; ++i)
    {
        const auto& d = descriptors_[i];
        float v = d.defaultValue;
        if (controlEngine_.getParamByKey(toEngineKey(d.key, buf), v))
            paramStore_.setSlot(i, std::clamp(v, d.minValue, d.maxValue));
    }
}

bool Abdrmt32PluginEngine::setParamByKey(std::string_view key, float value) noexcept
{
    if (!std::isfinite(value)) return false;
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    char buf[48];
    const std::string_view engineKey = toEngineKey(key, buf);
    const bool ok = controlEngine_.setParamByKey(engineKey, value);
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
        publishSnapshotLocked();
    }
    return ok;
}

bool Abdrmt32PluginEngine::setEngineParamByKey(std::string_view key, float value) noexcept
{
    if (!std::isfinite(value)) return false;
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    const bool ok = controlEngine_.setParamByKey(key, value);
    if (ok)
    {
        syncStoreFromEngine();
        publishSnapshotLocked();
    }
    return ok;
}

bool Abdrmt32PluginEngine::getParamByKey(std::string_view key, float& outValue) const noexcept
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    char buf[48];
    return controlEngine_.getParamByKey(toEngineKey(key, buf), outValue);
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
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    paramStore_.setSlot(index, clamped);
    char buf[48];
    if (controlEngine_.setParamByKey(toEngineKey(d.key, buf), clamped))
        publishSnapshotLocked();
}

std::string Abdrmt32PluginEngine::serializeStateJson() const
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    const std::string base = controlEngine_.serializeStateJson();
    if (base.size() < 2 || base.back() != '}') return base;
    return base.substr(0, base.size() - 1) + ",\"presetIndex\":"
        + std::to_string(currentPresetIndex_.load(std::memory_order_relaxed)) + "}";
}

bool Abdrmt32PluginEngine::deserializeStateJson(std::string_view jsonText)
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    if (jsonText.empty()) return false;
    try
    {
        const auto parsed = choc::json::parse(jsonText);
        if (parsed.isObject() && parsed.hasObjectMember("presetIndex"))
            currentPresetIndex_.store(static_cast<int>(parsed["presetIndex"].getWithDefault<double>(0.0)),
                                      std::memory_order_relaxed);
    }
    catch (...) {}
    const bool ok = controlEngine_.deserializeStateJson(jsonText);
    if (ok)
    {
        syncStoreFromEngine();
        publishSnapshotLocked();
    }
    return ok;
}

} // namespace abd::mt32::plugin
