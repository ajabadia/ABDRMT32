#pragma once
// Mt32MidiRouter.h — Aseptic MIDI CC & 14-bit NRPN router for ABDRMT32.

#include "Mt32ParamBridge.h"
#include "../Generated/ParameterRegistry.gen.h"
#include "PluginWrapper/IPluginEngine.h"
#include "SynthCore/FlatParamStore.h"
#include "SynthEngines/LinearArithmetic/La50SoundEngine.h"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace abd::mt32::plugin
{

class Mt32MidiRouter
{
public:
    void reset() noexcept
    {
        nrpnMsb_ = 127; nrpnLsb_ = 127; dataMsb_ = 0; nrpnActive_ = false;
    }

    template <std::size_t N>
    void handleControlChange(int cc, int val,
                             abd::engines::La50SoundEngine& eng,
                             abd::synth::FlatParamStore<N>* store,
                             const abd::plugin::ParamDescriptor* descs,
                             abd::engines::EngineTransportContext& transport) noexcept
    {
        if (cc == 1) { transport.modWheel01 = static_cast<float>(val) / 127.0f; eng.setTransportContext(transport); return; }
        if (cc == 64) { eng.setSustainPedal(val >= 64); return; }
        if (cc == 121) { transport.pitchBendSemitones = 0.0f; transport.modWheel01 = 0.0f; transport.aftertouch01 = 0.0f; eng.setTransportContext(transport); eng.setSustainPedal(false); return; }
        if (cc == 120 || cc == 123) { eng.allNotesOff(); return; }
        if (cc == 99) { nrpnMsb_ = val; nrpnActive_ = true; return; }
        if (cc == 98) { nrpnLsb_ = val; nrpnActive_ = true; return; }
        if (cc == 100 || cc == 101) { if (val == 127) reset(); return; }
        if (cc == 6 && nrpnActive_) { dataMsb_ = val; applyNrpn(static_cast<float>(val) / 127.0f, eng, store, descs); return; }
        if (cc == 38 && nrpnActive_) { applyNrpn(static_cast<float>((dataMsb_ << 7) | (val & 0x7F)) / 16383.0f, eng, store, descs); return; }

        for (std::size_t i = 0; i < ABDRMT32::Registry::kParameterCount; ++i)
        {
            if (ABDRMT32::Registry::kParameters[i].cc != cc) continue;
            applyIndex(i, static_cast<float>(val) / 127.0f, eng, store, descs);
            break;
        }
    }

private:
    template <std::size_t N>
    void applyNrpn(float norm01, abd::engines::La50SoundEngine& eng,
                   abd::synth::FlatParamStore<N>* store, const abd::plugin::ParamDescriptor* descs) noexcept
    {
        if (nrpnMsb_ > 127 || nrpnLsb_ > 127) return;
        const std::size_t idx = (static_cast<std::size_t>(nrpnMsb_) << 7) | static_cast<std::size_t>(nrpnLsb_);
        if (idx < ABDRMT32::Registry::kParameterCount) applyIndex(idx, norm01, eng, store, descs);
    }

    template <std::size_t N>
    static void applyIndex(std::size_t idx, float norm01, abd::engines::La50SoundEngine& eng,
                           abd::synth::FlatParamStore<N>* store, const abd::plugin::ParamDescriptor* descs) noexcept
    {
        const auto& d = descs[idx];
        float plain = d.minValue + std::clamp(norm01, 0.0f, 1.0f) * (d.maxValue - d.minValue);
        if (ABDRMT32::Registry::kParameters[idx].isDiscrete) plain = std::round(plain);
        plain = std::clamp(plain, d.minValue, d.maxValue);
        if (store) store->setSlot(idx, plain);
        char buf[48];
        (void)eng.setParamByKey(toEngineKey(d.key, buf), plain);
    }

    int nrpnMsb_ { 127 }, nrpnLsb_ { 127 }, dataMsb_ { 0 };
    bool nrpnActive_ { false };
};

} // namespace abd::mt32::plugin
