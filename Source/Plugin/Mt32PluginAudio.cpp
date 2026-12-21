#include "Mt32PluginAdapter.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace abd::mt32::plugin
{

void Abdrmt32PluginEngine::applyPendingProgramChangeLocked() noexcept
{
    const int pc = pendingProgramChange_.exchange(-1, std::memory_order_relaxed);
    if (pc >= 0 && pc < getFactoryPresetCount())
        (void)loadFactoryPresetLocked(pc);
}

void Abdrmt32PluginEngine::noteOn(int midiNote, float velocity01, float accent01) noexcept
{
    const int n = std::clamp(midiNote, 0, 127);
    const float v = std::clamp(velocity01, 0.0f, 1.0f);
    if (!uiCmdQueue_.push(UiCommand{ 0, v, false, n }))
    {
        std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
        if (lk.owns_lock()) standaloneEngine_.engine().noteOn(n, v, accent01);
    }
}

void Abdrmt32PluginEngine::noteOff(int midiNote) noexcept
{
    const int n = std::clamp(midiNote, 0, 127);
    if (!uiCmdQueue_.push(UiCommand{ 1, 0.0f, false, n }))
    {
        std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
        if (lk.owns_lock()) standaloneEngine_.engine().noteOff(n);
    }
}

void Abdrmt32PluginEngine::allNotesOff() noexcept
{
    if (!uiCmdQueue_.push(UiCommand{ 2, 0.0f, false, 60 }))
    {
        std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
        if (lk.owns_lock()) standaloneEngine_.engine().allNotesOff();
    }
}

void Abdrmt32PluginEngine::setSustainPedal(bool down) noexcept
{
    if (!uiCmdQueue_.push(UiCommand{ 5, 0.0f, down, 60 }))
    {
        std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
        if (lk.owns_lock()) standaloneEngine_.engine().setSustainPedal(down);
    }
}

void Abdrmt32PluginEngine::handleRawMidi(const std::uint8_t* data, std::size_t size) noexcept
{
    if (!data || size == 0) return;
    std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
    if (!lk.owns_lock()) return;
    auto& eng = standaloneEngine_.engine();

    if (size >= 6 && data[0] == 0xF0u && data[1] == 0x41u && data[3] == 0x16u)
    {
        if (eng.loadSysexBytes(data, size, 0))
            syncStoreFromEngine();
        return;
    }

    const std::uint8_t status = data[0] & 0xF0u;
    if (status == 0x90u && size >= 3)
    {
        const int note = static_cast<int>(data[1] & 0x7Fu);
        const int vel = static_cast<int>(data[2] & 0x7Fu);
        if (vel > 0) eng.noteOn(note, static_cast<float>(vel) / 127.0f, 0.0f);
        else eng.noteOff(note);
    }
    else if (status == 0x80u && size >= 2)
    {
        eng.noteOff(static_cast<int>(data[1] & 0x7Fu));
    }
    else if (status == 0xB0u && size >= 3)
    {
        midiRouter_.handleControlChange(
            static_cast<int>(data[1] & 0x7Fu), static_cast<int>(data[2] & 0x7Fu),
            eng, paramStore_, descriptors_.data(), liveTransport_);
    }
    else if (status == 0xD0u && size >= 2)
    {
        liveTransport_.aftertouch01 = static_cast<float>(data[1] & 0x7Fu) / 127.0f;
        eng.setTransportContext(liveTransport_);
    }
    else if (status == 0xE0u && size >= 3)
    {
        const int raw14 = static_cast<int>(data[1] & 0x7Fu) | (static_cast<int>(data[2] & 0x7Fu) << 7);
        const float norm = static_cast<float>(raw14 - 8192) / 8192.0f;
        const float range = static_cast<float>(std::min<std::uint8_t>(12u, eng.patch().bendRange));
        liveTransport_.pitchBendSemitones = std::clamp(norm * range, -24.0f, 24.0f);
        eng.setTransportContext(liveTransport_);
    }
    else if (status == 0xC0u && size >= 2)
    {
        const int prog = static_cast<int>(data[1] & 0x7Fu);
        if (prog >= 0 && prog < getFactoryPresetCount())
            pendingProgramChange_.store(prog, std::memory_order_relaxed);
    }
}

std::uint32_t Abdrmt32PluginEngine::getTailSamples() const noexcept
{
    return static_cast<std::uint32_t>(std::max(1.0, sampleRate_) * 2.5);
}

bool Abdrmt32PluginEngine::renderBlock(float* outL, float* outR, int numSamples) noexcept
{
    if (!outL || numSamples <= 0) return false;
    float* right = outR ? outR : outL;

    std::unique_lock<std::mutex> lk(engineMutex_, std::try_to_lock);
    if (!lk.owns_lock())
    {
        std::memset(outL, 0, static_cast<std::size_t>(numSamples) * sizeof(float));
        if (right != outL) std::memset(right, 0, static_cast<std::size_t>(numSamples) * sizeof(float));
        peakL_.store(0.0f, std::memory_order_relaxed);
        peakR_.store(0.0f, std::memory_order_relaxed);
        return false;
    }

    applyPendingProgramChangeLocked();
    auto& eng = standaloneEngine_.engine();
    UiCommand cmd {};
    while (uiCmdQueue_.pop(cmd))
    {
        if (cmd.type == 0) eng.noteOn(cmd.note, cmd.value, 0.0f);
        else if (cmd.type == 1) eng.noteOff(cmd.note);
        else if (cmd.type == 2) eng.allNotesOff();
        else if (cmd.type == 3) { liveTransport_.pitchBendSemitones = cmd.value; eng.setTransportContext(liveTransport_); }
        else if (cmd.type == 4) { liveTransport_.modWheel01 = std::clamp(cmd.value, 0.0f, 1.0f); eng.setTransportContext(liveTransport_); }
        else if (cmd.type == 5) eng.setSustainPedal(cmd.down);
        else if (cmd.type == 6) { liveTransport_.aftertouch01 = std::clamp(cmd.value, 0.0f, 1.0f); eng.setTransportContext(liveTransport_); }
    }

    bool active = eng.renderBlock(outL, right, numSamples);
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
        scopeRing_[scopeWritePos_] = 0.5f * (l + r);
        scopeWritePos_ = (scopeWritePos_ + 1u) % kScopeSize;
    }
    peakL_.store(pkL, std::memory_order_relaxed);
    peakR_.store(pkR, std::memory_order_relaxed);
    activeVoices_.store(eng.activeVoiceCount(), std::memory_order_relaxed);
    return active;
}

} // namespace abd::mt32::plugin
