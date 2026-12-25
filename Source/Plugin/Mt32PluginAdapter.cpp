#include "Mt32PluginAdapter.h"
#include "Mt32ParamBridge.h"
#include "../Generated/Mt32FactoryPresets.gen.h"

#include <algorithm>
#include <cstring>
#include <string_view>

namespace abd::mt32::plugin
{

Abdrmt32PluginEngine::Abdrmt32PluginEngine()
{
    groups_.addGroup({ 1u, "Oscillators", 0u });
    groups_.addGroup({ 2u, "Filter", 0u });
    groups_.addGroup({ 3u, "Envelopes", 0u });
    groups_.addGroup({ 4u, "LFO", 0u });
    groups_.addGroup({ 5u, "Pitch", 0u });
    groups_.addGroup({ 6u, "Voice", 0u });
    groups_.addGroup({ 7u, "Effects", 0u });
    groups_.addGroup({ 8u, "Master", 0u });

    for (std::size_t i = 0; i < kParamCount; ++i)
    {
        const auto& s = ABDRMT32::Registry::kParameters[i];
        std::uint32_t flags = abd::plugin::kParamAutomatable;
        if (s.valueType == 3u) flags |= abd::plugin::kParamBoolean;
        else if (s.isDiscrete) flags |= abd::plugin::kParamStepped;
        if (std::string_view(s.id).find("_reserved") != std::string_view::npos)
            flags = abd::plugin::kParamHidden | abd::plugin::kParamReadOnly; // index-stability slot, no engine target
        descriptors_[i] = { s.index, s.id, s.name, s.group, s.minValue, s.maxValue, s.defaultValue, flags };
        paramStore_.registerSlot(abd::synth::FlatParamSlotMeta {
            s.id, s.minValue, s.maxValue, s.defaultValue, s.isDiscrete
        });
        groups_.assignParam(s.index, groupIdForName(s.group));
    }

    controlEngine_.configureAsCm32();
    audioEngine_.configureAsCm32();
    audioEngine_.attachWavePool(&audioFallbackWavePool_);
    prepare(48000.0, 512);
    (void)bootstrapWorkspaceAndMountBank();
    (void)loadFactoryPreset(0);
}

void Abdrmt32PluginEngine::prepare(double sampleRate, int maxBlockSize) noexcept
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    controlEngine_.prepare(sampleRate_, maxBlockSize);
    audioEngine_.prepare(sampleRate_, maxBlockSize);
    probe_.prepare(sampleRate_);
}

void Abdrmt32PluginEngine::reset() noexcept
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    controlEngine_.reset();
    audioEngine_.reset();
    probe_.reset();
    controlMidiRouter_.reset();
    audioMidiRouter_.reset();
    controlTransport_.pitchBendSemitones = 0.0f;
    controlTransport_.modWheel01 = 0.0f;
    controlTransport_.aftertouch01 = 0.0f;
    audioTransport_.pitchBendSemitones = 0.0f;
    audioTransport_.modWheel01 = 0.0f;
    audioTransport_.aftertouch01 = 0.0f;
    for (auto& s : scopeRing_) s.store(0.0f, std::memory_order_relaxed);
    scopeWritePos_.store(0u, std::memory_order_release);
    peakL_.store(0.0f, std::memory_order_relaxed);
    peakR_.store(0.0f, std::memory_order_relaxed);
}

const abd::engines::EngineControlInputDescriptor*
Abdrmt32PluginEngine::getControlInputDescriptors(std::size_t& outCount) const noexcept
{
    return controlEngine_.getControlInputDescriptors(outCount);
}

void Abdrmt32PluginEngine::setControlInputs(const float* v, std::size_t n) noexcept
{
    const std::size_t count = std::min(n, controlInputAtomics_.size());
    for (std::size_t i = 0; i < count; ++i)
        controlInputAtomics_[i].store(v ? v[i] : 0.0f, std::memory_order_relaxed);
    for (std::size_t i = count; i < controlInputAtomics_.size(); ++i)
        controlInputAtomics_[i].store(0.0f, std::memory_order_relaxed);
    controlInputsDirty_.store(true, std::memory_order_release);
}

void Abdrmt32PluginEngine::clearControlInputs() noexcept
{
    for (auto& a : controlInputAtomics_) a.store(0.0f, std::memory_order_relaxed);
    controlInputsDirty_.store(true, std::memory_order_release);
}

void Abdrmt32PluginEngine::setTransportContext(const abd::engines::EngineTransportContext& ctx) noexcept
{
    if (ctx.bpm > 10.0) transportBpmAtomic_.store(ctx.bpm, std::memory_order_relaxed);
    transportMasterTuneAtomic_.store(ctx.masterTuneSemitones, std::memory_order_relaxed);
}

void Abdrmt32PluginEngine::publishSnapshotLocked() noexcept
{
    auto& slot = patchMailbox_.stagingSlot();
    slot.patch = controlEngine_.patch();
    abd::plugin::copyFixedSynthName(slot.presetName.data(), slot.presetName.size(), controlEngine_.getCurrentPresetName());
    currentPresetName_ = slot.presetName;
    bendRangeAtomic_.store(static_cast<float>(std::max<std::uint8_t>(1u, controlEngine_.patch().bendRange)),
                           std::memory_order_relaxed);
    patchMailbox_.publishFromControl();
}

int Abdrmt32PluginEngine::getFactoryPresetCount() const noexcept
{
    return static_cast<int>(ABDRMT32::Factory::kPresetCount);
}

const char* Abdrmt32PluginEngine::getFactoryPresetName(int i) const noexcept
{
    if (i < 0 || static_cast<std::size_t>(i) >= ABDRMT32::Factory::kPresetCount) return "Init";
    return ABDRMT32::Factory::kPresets[static_cast<std::size_t>(i)].name;
}

int Abdrmt32PluginEngine::getFactoryPresetCategory(int i) const noexcept
{
    if (i < 0 || static_cast<std::size_t>(i) >= ABDRMT32::Factory::kPresetCount) return 0;
    return ABDRMT32::Factory::kPresets[static_cast<std::size_t>(i)].category;
}

bool Abdrmt32PluginEngine::loadFactoryPresetLocked(int index) const noexcept
{
    if (index < 0 || static_cast<std::size_t>(index) >= ABDRMT32::Factory::kPresetCount) return false;
    const auto& p = ABDRMT32::Factory::kPresets[static_cast<std::size_t>(index)];
    const auto activeProfile = controlEngine_.patch().profile;
    if (!controlEngine_.loadMt32Timbre246(p.bytes.data())) return false;
    controlEngine_.setModelProfile(activeProfile);
    currentPresetIndex_.store(index, std::memory_order_relaxed);
    abd::plugin::copyFixedSynthName(currentPresetName_.data(), currentPresetName_.size(), p.name);
    syncStoreFromEngine();
    return true;
}

bool Abdrmt32PluginEngine::loadFactoryPreset(int index) noexcept
{
    std::lock_guard<std::mutex> lk(controlMutex_);
    drainControlMidiMirrorLocked();
    const bool ok = loadFactoryPresetLocked(index);
    if (ok) publishSnapshotLocked();
    return ok;
}

const char* Abdrmt32PluginEngine::getCurrentPresetName() const noexcept
{
    return currentPresetName_[0] ? currentPresetName_.data() : "CM-32L Init";
}

std::size_t Abdrmt32PluginEngine::getParamCount() const noexcept { return descriptors_.size(); }
const abd::plugin::ParamDescriptor* Abdrmt32PluginEngine::getParamDescriptors() const noexcept { return descriptors_.data(); }

} // namespace abd::mt32::plugin

namespace abd::plugin
{

const PluginDescriptor& getPluginDescriptor()
{
    static const PluginDescriptor kDesc {
        "com.abdsynths.abdrmt32",
        "ABDRMT32",
        "ABD Synths",
        "https://abdsynths.com",
        "0.1.0",
        "Roland MT-32 / CM-32L Linear Arithmetic Synthesizer",
        'MT32',
        1024,
        768,
        true,
        true,
        0u,
    };
    return kDesc;
}

std::unique_ptr<IPluginEngine> createPluginEngine()
{
    return std::make_unique<abd::mt32::plugin::Abdrmt32PluginEngine>();
}

} // namespace abd::plugin
