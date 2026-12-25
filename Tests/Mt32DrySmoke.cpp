#include "../Source/Plugin/Mt32PluginAdapter.h"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <string>
#include <vector>

int main()
{
    int passed = 0, failed = 0;
    auto check = [&](bool cond, const char* msg) {
        if (cond) { ++passed; std::printf("[PASS] %s\n", msg); }
        else      { ++failed; std::printf("[FAIL] %s\n", msg); }
    };

    abd::mt32::plugin::Abdrmt32PluginEngine plugin;
    check(std::string(plugin.getEngineTypeId()) == "cm32_synth", "typeId == cm32_synth");
    check(std::string(plugin.getEngineDisplayName()) == "ABDRMT32", "displayName == ABDRMT32");
    check(plugin.getParamCount() == 180u, "paramCount == 180");
    check(plugin.getFactoryPresetCount() == 191, "factoryPresetCount == 191 (64A + 64B + 63 Rhythm/SFX)");
    check(std::string(plugin.getFactoryPresetName(0)) == "AcouPiano1", "preset 0 == AcouPiano1");

    plugin.prepare(48000.0, 256);

    const std::string bankPath = ABDRMT32_TEST_BANK_PATH;
    check(std::filesystem::exists(bankPath), "Roland_CM32L_V102.abdbank exists");
    check(plugin.mountBankFromFile(bankPath) && plugin.isBankMounted(), "Mounts Roland_CM32L_V102.abdbank");
    check(plugin.mountedWaveCount() >= 128u, "Mounted >= 128 CM-32L PCM waves");
    std::printf("[INFO] Mounted wave count: %zu\n", plugin.mountedWaveCount());

    // Render sample presets across Bank A, Bank B, and Rhythm/SFX
    std::vector<float> bufL(256, 0.0f), bufR(256, 0.0f);
    for (int idx : { 0, 3, 64, 128, 160 })
    {
        plugin.allNotesOff();
        plugin.reset();
        const bool loaded = plugin.loadFactoryPreset(idx);
        plugin.noteOn(60, 0.9f, 0.0f);
        double energy = 0.0;
        bool finite = true;
        for (int b = 0; b < 12; ++b)
        {
            (void)plugin.renderBlock(bufL.data(), bufR.data(), 256);
            for (int i = 0; i < 256; ++i)
            {
                if (!std::isfinite(bufL[i]) || !std::isfinite(bufR[i])) finite = false;
                energy += static_cast<double>(bufL[i]) * bufL[i] + static_cast<double>(bufR[i]) * bufR[i];
            }
        }
        char label[96];
        std::snprintf(label, sizeof(label), "Preset #%d (%s) renders finite non-silent stereo audio", idx, plugin.getFactoryPresetName(idx));
        check(loaded && finite && energy > 1.0e-6, label);
    }

    // Hardware profile switching (CM-32L / MT-32 Old / MT-32 v1.07 / CM-32LN)
    float prof = 0.0f;
    check(plugin.setParamByKey("modelProfile", 2.0f) && plugin.getParamByKey("modelProfile", prof) && std::abs(prof - 2.0f) < 0.1f, "Profile switches to MT-32 Old (2)");
    check(plugin.setParamByKey("modelProfile", 1.0f) && plugin.getParamByKey("modelProfile", prof) && std::abs(prof - 1.0f) < 0.1f, "Profile switches back to CM-32L (1)");

    // CC 74 aseptic routing + BUG-5 Pitch Bend persistence across host setTransportContext
    const std::uint8_t cc74[3] = { 0xB0u, 74u, 64u };
    plugin.handleRawMidi(cc74, 3u);
    float cut = 0.0f;
    check(plugin.getParamByKey("u_p1_tvfCutoff", cut) && cut > 49.0f && cut < 52.0f, "CC 74 updates u_p1_tvfCutoff aseptically");

    // Brand-neutral LA32 IDs (shared with D110) must reach codec fields both ways; P-Env velo/KF are per tone.
    float pd = 0.0f, lr = 0.0f, ld = 0.0f, vm = 0.0f;
    check(plugin.setParamByKey("u_p1_penvDepth", 7.0f) && plugin.getParamByKey("u.p1.mt32PenvDepth", pd) && std::abs(pd - 7.0f) < 0.1f, "u_p1_penvDepth -> u.p1.mt32PenvDepth");
    check(plugin.setParamByKey("l_p2_lfoRate", 33.0f) && plugin.getParamByKey("l.p2.mt32LfoRate", lr) && std::abs(lr - 33.0f) < 0.1f, "l_p2_lfoRate -> l.p2.mt32LfoRate");
    check(plugin.setParamByKey("u.p2.mt32LfoDepth", 21.0f) && plugin.getParamByKey("u_p2_lfoDepth", ld) && std::abs(ld - 21.0f) < 0.1f, "u.p2.mt32LfoDepth <- u_p2_lfoDepth (UI key path)");
    check(plugin.setParamByKey("u_pitchEnv_veloMode", 2.0f) && plugin.getParamByKey("u.pitchEnv.veloMode", vm) && std::abs(vm - 2.0f) < 0.1f, "u_pitchEnv_veloMode reaches tone pitchEnv.veloMode");

    auto measureZcHz = [&](bool bendUp) {
        plugin.allNotesOff(); plugin.reset(); plugin.loadFactoryPreset(0);
        (void)plugin.setParamByKey("reverbBalance", 0.0f);
        (void)plugin.setParamByKey("u_structure", 0.0f);
        (void)plugin.setParamByKey("u_partialMute", 1.0f);
        (void)plugin.setParamByKey("l_partialMute", 0.0f);
        (void)plugin.setParamByKey("u_p1_waveform", 0.0f);
        (void)plugin.setParamByKey("u_p1_tvfCutoff", 35.0f);
        (void)plugin.setParamByKey("u_p1_tvfEnvDepth", 0.0f);
        (void)plugin.setParamByKey("u_p1_coarse", 36.0f);
        (void)plugin.setParamByKey("bendRange", 7.0f);
        plugin.noteOn(60, 0.85f, 0.0f);
        if (bendUp) { const std::uint8_t pb[3] = { 0xE0u, 0x7Fu, 0x7Fu }; plugin.handleRawMidi(pb, 3u); }
        int zc = 0; float prev = 0.0f;
        for (int b = 0; b < 24; ++b) {
            plugin.setTransportContext({ 120.0, 0.0f, 0.0f, 0.0f, 0.0f });
            (void)plugin.renderBlock(bufL.data(), bufR.data(), 256);
            if (b >= 8) for (int i = 0; i < 256; ++i) { if (prev <= 0.0f && bufL[i] > 0.0f) ++zc; prev = bufL[i]; }
        }
        return static_cast<double>(zc) * 48000.0 / (16.0 * 256.0);
    };
    const double hzBase = measureZcHz(false);
    const double hzPb = measureZcHz(true);
    check(hzBase > 50.0 && hzPb > hzBase * 1.45 && hzPb < hzBase * 1.55, "Pitch Bend +7st survives per-block setTransportContext (BUG-5)");

    const std::string stateJson = plugin.serializeStateJson();
    check(stateJson.find("la50_synth") != std::string::npos && plugin.deserializeStateJson(stateJson), "State JSON round-trip succeeds");

    // Canonical *Json RPC contract
    const std::string rpcPresets = plugin.handleCustomBridgeCall("getFactoryPresets", "");
    check(rpcPresets.find("\"presets\":[{\"index\":0,") != std::string::npos
          && rpcPresets.find("\"name\":\"AcouPiano1\"") != std::string::npos, "RPC getFactoryPresets returns canonical preset list");
    const std::string rpcBank = plugin.handleCustomBridgeCall("getBankStatus", "");
    const std::string rpcTelemetry = plugin.handleCustomBridgeCall("getTelemetryJson", "");
    const std::string rpcState = plugin.handleCustomBridgeCall("getStateJson", "");
    const std::string rpcUnknown = plugin.handleCustomBridgeCall("noSuchMethod", "");
    const std::string rpcSetState = plugin.handleCustomBridgeCall("setStateJson", R"({"stateJson":"{\"reverbBalance\":55}"})");
    float reverbAfter = 0.0f;
    check(rpcSetState == "{\"ok\":true}" && plugin.getParamByKey("reverbBalance", reverbAfter)
          && std::abs(reverbAfter - 55.0f) < 0.5f, "RPC setStateJson applies state JSON");
    const std::string rpcGetParam = plugin.handleCustomBridgeCall("getParamByKey", R"({"key":"reverbBalance"})");
    check(rpcGetParam.find("\"ok\":true") != std::string::npos && rpcGetParam.find("\"value\":55") != std::string::npos,
          "RPC getParamByKey returns reverbBalance 55");
    check(rpcBank.find("\"presetCount\":191") != std::string::npos, "RPC getBankStatus reports presetCount 191");
    check(rpcTelemetry.find("\"peakL\":") != std::string::npos && rpcTelemetry.find("\"peakR\":") != std::string::npos,
          "RPC getTelemetryJson returns peak telemetry");
    check(rpcState.find("\"typeId\":\"la50_synth\"") != std::string::npos, "RPC getStateJson returns la50_synth state");
    check(rpcUnknown == "{\"ok\":false,\"error\":\"unknown_method\"}", "RPC unknown method returns canonical error");

    std::printf("ABDRMT32_DrySmoke: %d passed, %d failed\n", passed, failed);
    return failed == 0 ? 0 : 1;
}
