#include "Mt32PluginAdapter.h"
#include "../Generated/Mt32FactoryPresets.gen.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

namespace abd::mt32::plugin
{

void Abdrmt32PluginEngine::processMidiChunkAudio(const Mt32MidiChunk& chunk) noexcept
{
    if (chunk.size == 0u) return;

    if (chunk.size >= 6u && chunk.bytes[0] == 0xF0u && chunk.bytes[1] == 0x41u && chunk.bytes[3] == 0x16u)
    {
        (void)audioEngine_.loadSysexBytes(chunk.bytes, chunk.size, 0);
        return;
    }

    const std::uint8_t status = chunk.bytes[0] & 0xF0u;
    if (status == 0x90u && chunk.size >= 3u)
    {
        const int note = static_cast<int>(chunk.bytes[1] & 0x7Fu);
        const int vel = static_cast<int>(chunk.bytes[2] & 0x7Fu);
        if (vel > 0) audioEngine_.noteOn(note, static_cast<float>(vel) / 127.0f, 0.0f);
        else audioEngine_.noteOff(note);
    }
    else if (status == 0x80u && chunk.size >= 2u)
    {
        audioEngine_.noteOff(static_cast<int>(chunk.bytes[1] & 0x7Fu));
    }
    else if (status == 0xB0u && chunk.size >= 3u)
    {
        audioMidiRouter_.handleControlChange(
            static_cast<int>(chunk.bytes[1] & 0x7Fu),
            static_cast<int>(chunk.bytes[2] & 0x7Fu),
            audioEngine_, static_cast<abd::synth::FlatParamStore<kParamCount>*>(nullptr),
            descriptors_.data(), audioTransport_);
    }
    else if (status == 0xD0u && chunk.size >= 2u)
    {
        audioTransport_.aftertouch01 = static_cast<float>(chunk.bytes[1] & 0x7Fu) / 127.0f;
        audioEngine_.setTransportContext(audioTransport_);
    }
    else if (status == 0xE0u && chunk.size >= 3u)
    {
        const int raw14 = static_cast<int>(chunk.bytes[1] & 0x7Fu) | (static_cast<int>(chunk.bytes[2] & 0x7Fu) << 7);
        const float norm = static_cast<float>(raw14 - 8192) / 8192.0f;
        const float range = static_cast<float>(std::min<std::uint8_t>(12u, audioEngine_.patch().bendRange));
        audioTransport_.pitchBendSemitones = std::clamp(norm * range, -24.0f, 24.0f);
        audioEngine_.setTransportContext(audioTransport_);
    }
    else if (status == 0xC0u && chunk.size >= 2u)
    {
        const int prog = static_cast<int>(chunk.bytes[1] & 0x7Fu);
        if (prog >= 0 && static_cast<std::size_t>(prog) < ABDRMT32::Factory::kPresetCount)
        {
            const auto& p = ABDRMT32::Factory::kPresets[static_cast<std::size_t>(prog)];
            const auto activeProfile = audioEngine_.patch().profile;
            if (audioEngine_.loadMt32Timbre246(p.bytes.data()))
                audioEngine_.setModelProfile(activeProfile);
        }
    }
}

void Abdrmt32PluginEngine::drainAudioQueues() noexcept
{
    if (auto* nextPool = bankSlot_.tryAcquireForAudio())
    {
        audioEngine_.setPreferredBankId("roland_cm32l_v102");
        audioEngine_.attachWavePool(nextPool);
    }

    Mt32PatchSnapshot snap {};
    if (patchMailbox_.tryConsumeForAudio(snap))
        audioEngine_.applyPatch(snap.patch, snap.presetName.data());

    if (controlInputsDirty_.exchange(false, std::memory_order_acq_rel))
    {
        std::array<float, abd::engines::La50SoundEngine::kNumControlInputs> vals {};
        for (std::size_t i = 0; i < vals.size(); ++i)
            vals[i] = controlInputAtomics_[i].load(std::memory_order_relaxed);
        audioEngine_.setControlInputs(vals.data(), vals.size());
    }

    audioTransport_.bpm = transportBpmAtomic_.load(std::memory_order_relaxed);
    audioTransport_.masterTuneSemitones = transportMasterTuneAtomic_.load(std::memory_order_relaxed);
    audioEngine_.setTransportContext(audioTransport_);

    abd::plugin::SynthUiCommand cmd {};
    while (uiQueue_.pop(cmd))
    {
        switch (cmd.type)
        {
            case abd::plugin::SynthUiCommand::Type::NoteOn: audioEngine_.noteOn(cmd.a, cmd.b, cmd.c); break;
            case abd::plugin::SynthUiCommand::Type::NoteOff: audioEngine_.noteOff(cmd.a); break;
            case abd::plugin::SynthUiCommand::Type::AllNotesOff: audioEngine_.allNotesOff(); break;
            case abd::plugin::SynthUiCommand::Type::Sustain: audioEngine_.setSustainPedal(cmd.a != 0); break;
            case abd::plugin::SynthUiCommand::Type::PitchBend:
                audioTransport_.pitchBendSemitones = cmd.b;
                audioEngine_.setTransportContext(audioTransport_);
                break;
            case abd::plugin::SynthUiCommand::Type::ModWheel:
                audioTransport_.modWheel01 = std::clamp(cmd.b, 0.0f, 1.0f);
                audioEngine_.setTransportContext(audioTransport_);
                break;
            case abd::plugin::SynthUiCommand::Type::Aftertouch:
                audioTransport_.aftertouch01 = std::clamp(cmd.b, 0.0f, 1.0f);
                audioEngine_.setTransportContext(audioTransport_);
                break;
            default: break;
        }
    }

    Mt32MidiChunk chunk {};
    while (audioMidiQueue_.pop(chunk))
        processMidiChunkAudio(chunk);
}

void Abdrmt32PluginEngine::noteOn(int midiNote, float velocity01, float accent01) noexcept
{
    (void)uiQueue_.push({ abd::plugin::SynthUiCommand::Type::NoteOn,
                          std::clamp(midiNote, 0, 127), std::clamp(velocity01, 0.0f, 1.0f), accent01 });
}

void Abdrmt32PluginEngine::noteOff(int midiNote) noexcept
{
    (void)uiQueue_.push({ abd::plugin::SynthUiCommand::Type::NoteOff, std::clamp(midiNote, 0, 127), 0.0f, 0.0f });
}

void Abdrmt32PluginEngine::allNotesOff() noexcept
{
    (void)uiQueue_.push({ abd::plugin::SynthUiCommand::Type::AllNotesOff, 0, 0.0f, 0.0f });
}

void Abdrmt32PluginEngine::setSustainPedal(bool down) noexcept
{
    (void)uiQueue_.push({ abd::plugin::SynthUiCommand::Type::Sustain, down ? 1 : 0, 0.0f, 0.0f });
}

void Abdrmt32PluginEngine::handleRawMidi(const std::uint8_t* data, std::size_t size) noexcept
{
    if (!data || size == 0u) return;
    Mt32MidiChunk chunk {};
    const std::size_t copyLen = std::min(size, sizeof(chunk.bytes));
    std::memcpy(chunk.bytes, data, copyLen);
    chunk.size = static_cast<std::uint16_t>(copyLen);
    (void)audioMidiQueue_.push(chunk);
    (void)controlMidiMirrorQueue_.push(chunk);
}

std::uint32_t Abdrmt32PluginEngine::getTailSamples() const noexcept
{
    return static_cast<std::uint32_t>(std::max(1.0, sampleRate_) * 2.5);
}

bool Abdrmt32PluginEngine::renderBlock(float* outL, float* outR, int numSamples) noexcept
{
    if (!outL || numSamples <= 0) return false;
    float* right = outR ? outR : outL;

    drainAudioQueues();

    bool active = audioEngine_.renderBlock(outL, right, numSamples);
    if (probe_.isEnabled())
    {
        for (int i = 0; i < numSamples; ++i)
        {
            const float p = probe_.nextSample();
            outL[i] += p;
            if (right != outL) right[i] += p;
        }
        active = true;
    }

    float pkL = 0.0f, pkR = 0.0f;
    std::size_t wp = scopeWritePos_.load(std::memory_order_relaxed);
    for (int i = 0; i < numSamples; ++i)
    {
        float l = (std::isfinite(outL[i]) && std::abs(outL[i]) <= 16.0f) ? outL[i] : 0.0f;
        float r = (std::isfinite(right[i]) && std::abs(right[i]) <= 16.0f) ? right[i] : 0.0f;
        if (std::abs(l) < 1.0e-30f) l = 0.0f;
        if (std::abs(r) < 1.0e-30f) r = 0.0f;
        outL[i] = l;
        if (right != outL) right[i] = r;
        pkL = std::max(pkL, std::abs(l));
        pkR = std::max(pkR, std::abs(r));
        scopeRing_[wp].store(0.5f * (l + r), std::memory_order_relaxed);
        wp = (wp + 1u) % kScopeSize;
    }
    scopeWritePos_.store(wp, std::memory_order_release);
    peakL_.store(pkL, std::memory_order_relaxed);
    peakR_.store(pkR, std::memory_order_relaxed);
    activeVoices_.store(audioEngine_.activeVoiceCount(), std::memory_order_relaxed);
    return active;
}

void Abdrmt32PluginEngine::processBlockBypassed(float* outL, float* outR, int numSamples) noexcept
{
    if (!outL || numSamples <= 0) return;
    float* right = outR ? outR : outL;
    drainAudioQueues();
    audioEngine_.allNotesOff();
    (void)audioEngine_.renderBlock(outL, right, numSamples);
    std::memset(outL, 0, static_cast<std::size_t>(numSamples) * sizeof(float));
    if (right != outL) std::memset(right, 0, static_cast<std::size_t>(numSamples) * sizeof(float));
    peakL_.store(0.0f, std::memory_order_relaxed);
    peakR_.store(0.0f, std::memory_order_relaxed);
}

} // namespace abd::mt32::plugin
