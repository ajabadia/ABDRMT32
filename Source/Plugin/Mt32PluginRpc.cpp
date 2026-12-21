#include "Mt32PluginAdapter.h"

#include <choc/text/choc_JSON.h>

#include <algorithm>
#include <array>
#include <cstdint>
#include <locale>
#include <sstream>
#include <string>
#include <string_view>

namespace abd::mt32::plugin
{
namespace
{
int hexVal(char c) noexcept
{
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}
} // namespace

std::string Abdrmt32PluginEngine::handleCustomBridgeCall(std::string_view method, std::string_view argsJson)
{
    {
        std::lock_guard<std::mutex> lk(engineMutex_);
        applyPendingProgramChangeLocked();
    }

    choc::value::Value args;
    bool parsed = false;
    try { if (!argsJson.empty()) { args = choc::json::parse(argsJson); parsed = true; } }
    catch (...) { parsed = false; }

    if (method == "getParamGroups" && groups_.validate())
        return std::string("{\"groupCount\":") + std::to_string(groups_.groups().size()) + "}";
    if (method == "bootstrapWorkspace")
        return std::string("{\"ok\":") + (bootstrapWorkspaceAndMountBank() ? "true" : "false")
            + ",\"bankMounted\":" + (isBankMounted() ? "true" : "false") + "}";
    if (method == "mountBankFromFile" && parsed && args.isObject())
        return std::string("{\"ok\":") + (mountBankFromFile(args["filePath"].getWithDefault<std::string>("")) ? "true" : "false")
            + ",\"bankMounted\":" + (isBankMounted() ? "true" : "false") + "}";
    if (method == "loadFactoryPreset" && parsed && args.isObject())
        return loadFactoryPreset(static_cast<int>(args["index"].getWithDefault<double>(0))) ? serializeStateJson() : "{\"ok\":false}";
    if ((method == "setStateJson" || method == "setEngineStateJson") && parsed && args.isObject())
        return deserializeStateJson(args["stateJson"].getWithDefault<std::string>("")) ? "{\"ok\":true}" : "{\"ok\":false}";
    if (method == "getStateJson" || method == "getSynthState" || method == "getEngineStateJson")
        return serializeStateJson();

    if ((method == "setParamByKey" || method == "setEngineParamByKey") && parsed && args.isObject())
    {
        const std::string key = args["key"].getWithDefault<std::string>("");
        const float val = static_cast<float>(args["value"].getWithDefault<double>(0.0));
        const bool ok = (method == "setEngineParamByKey") ? setEngineParamByKey(key, val) : setParamByKey(key, val);
        return ok ? "{\"ok\":true}" : "{\"ok\":false}";
    }
    if (method == "getParamByKey" && parsed && args.isObject())
    {
        float val = 0.0f;
        if (!getParamByKey(args["key"].getWithDefault<std::string>(""), val)) return "{\"ok\":false}";
        std::ostringstream os; os.imbue(std::locale::classic());
        os << "{\"ok\":true,\"value\":" << val << "}";
        return os.str();
    }
    if ((method == "loadSysexHex" || method == "loadTimbreHex") && parsed && args.isObject())
    {
        const std::string hex = args["syxHex"].getWithDefault<std::string>("");
        if (hex.size() < 492) return "{\"ok\":false}";
        std::array<std::uint8_t, 246> raw {};
        for (std::size_t i = 0; i < 246; ++i)
        {
            const int hi = hexVal(hex[i * 2]), lo = hexVal(hex[i * 2 + 1]);
            if (hi < 0 || lo < 0) return "{\"ok\":false}";
            raw[i] = static_cast<std::uint8_t>((hi << 4) | lo);
        }
        std::lock_guard<std::mutex> lk(engineMutex_);
        const bool ok = standaloneEngine_.engine().loadMt32Timbre246(raw.data());
        if (ok) syncStoreFromEngine();
        return ok ? serializeStateJson() : "{\"ok\":false}";
    }

    if (method == "noteOn" && parsed && args.isObject())
    {
        uiCmdQueue_.push({ 0, std::clamp(static_cast<float>(args["velocity"].getWithDefault<double>(0.85)), 0.0f, 1.0f),
                           true, std::clamp(static_cast<int>(args["note"].getWithDefault<double>(60)), 0, 127) });
        return "{\"ok\":true}";
    }
    if (method == "noteOff" && parsed && args.isObject())
    {
        uiCmdQueue_.push({ 1, 0.0f, false, std::clamp(static_cast<int>(args["note"].getWithDefault<double>(60)), 0, 127) });
        return "{\"ok\":true}";
    }
    if (method == "allNotesOff") { uiCmdQueue_.push({ 2, 0.0f, false, 0 }); return "{\"ok\":true}"; }
    if (method == "setPitchBend" && parsed && args.isObject())
    {
        const float semis = static_cast<float>(args["value"].getWithDefault<double>(0.0))
            * static_cast<float>(std::max<std::uint8_t>(1u, standaloneEngine_.engine().patch().bendRange));
        uiCmdQueue_.push({ 3, std::clamp(semis, -24.0f, 24.0f), false, 0 });
        return "{\"ok\":true}";
    }
    if (method == "setModWheel" && parsed && args.isObject())
    {
        uiCmdQueue_.push({ 4, std::clamp(static_cast<float>(args["value"].getWithDefault<double>(0.0)), 0.0f, 1.0f), false, 0 });
        return "{\"ok\":true}";
    }
    if (method == "setSustainPedal" && parsed && args.isObject())
    {
        uiCmdQueue_.push({ 5, 0.0f, args["down"].getWithDefault<bool>(false), 0 });
        return "{\"ok\":true}";
    }
    if (method == "setAftertouch" && parsed && args.isObject())
    {
        uiCmdQueue_.push({ 6, std::clamp(static_cast<float>(args["value"].getWithDefault<double>(0.0)), 0.0f, 1.0f), false, 0 });
        return "{\"ok\":true}";
    }
    if (method == "getBankStatus")
    {
        return std::string("{\"bankMounted\":") + (isBankMounted() ? "true" : "false")
            + ",\"waveCount\":" + std::to_string(mountedWaveCount_.load(std::memory_order_relaxed))
            + ",\"presetCount\":" + std::to_string(getFactoryPresetCount()) + "}";
    }
    if (method == "getTelemetryJson") return getTelemetryJson();
    if (method == "getFactoryPresets")
    {
        std::ostringstream os;
        os << "{\"bankMounted\":" << (isBankMounted() ? "true" : "false") << ",\"presets\":[";
        const int count = getFactoryPresetCount();
        for (int i = 0; i < count; ++i)
        {
            if (i > 0) os << ',';
            os << "{\"index\":" << i << ",\"name\":\"" << abd::plugin::jsonEscape(getFactoryPresetName(i))
               << "\",\"categoryId\":" << getFactoryPresetCategory(i) << "}";
        }
        os << "]}";
        return os.str();
    }
    return "{\"ok\":false,\"error\":\"unknown_method\"}";
}

std::string Abdrmt32PluginEngine::getTelemetryJson() const
{
    std::ostringstream os; os.imbue(std::locale::classic());
    os << "{\"peakL\":" << peakL_.load(std::memory_order_relaxed)
       << ",\"peakR\":" << peakR_.load(std::memory_order_relaxed)
       << ",\"activeVoices\":" << activeVoices_.load(std::memory_order_relaxed)
       << ",\"presetIndex\":" << currentPresetIndex_.load(std::memory_order_relaxed)
       << ",\"bankMounted\":" << (isBankMounted() ? "true" : "false")
       << ",\"waveCount\":" << mountedWaveCount_.load(std::memory_order_relaxed) << "}";
    return os.str();
}

} // namespace abd::mt32::plugin
