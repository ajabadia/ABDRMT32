#include "Mt32PluginAdapter.h"

#if defined(ABDRMT32_HAS_WORKSPACE_SEEDER)
#include "PluginWrapper/BanksWorkspaceSeeder.h"
#endif

#include <cstdlib>
#include <filesystem>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace abd::mt32::plugin
{

bool Abdrmt32PluginEngine::mountBankFromFile(const std::string& filePath)
{
    if (filePath.empty() || filePath.find('\0') != std::string::npos) return false;
    std::error_code ec;
    const auto canonical = std::filesystem::weakly_canonical(std::filesystem::path(filePath), ec);
    if (ec || canonical.extension() != ".abdbank" || !std::filesystem::is_regular_file(canonical, ec)) return false;

    abd::rompler::RomplerBankIndex nextIdx;
    if (!nextIdx.indexFromFilePath(canonical.string(), "roland_cm32l_v102")) return false;

    auto nextAudioPool = std::make_unique<abd::rompler::RomplerWavePool>();
    const std::size_t loaded = nextIdx.preloadAllWaves(*nextAudioPool);
    if (loaded == 0u) return false;

    std::lock_guard<std::mutex> lk(controlMutex_);
    bankIndex_ = std::move(nextIdx);
    controlEngine_.setPreferredBankId("roland_cm32l_v102");
    bankSlot_.publishFromControl(std::move(nextAudioPool), loaded);
    bankMounted_.store(true, std::memory_order_relaxed);
    mountedWaveCount_.store(loaded, std::memory_order_relaxed);
    return true;
}

bool Abdrmt32PluginEngine::mountBankFromMemory(const void* data, std::size_t sizeBytes)
{
    if (!data || sizeBytes < 22u) return false;

    abd::rompler::RomplerBankIndex nextIdx;
    if (!nextIdx.indexFromMemory(data, sizeBytes, "roland_cm32l_v102")) return false;

    auto nextAudioPool = std::make_unique<abd::rompler::RomplerWavePool>();
    const std::size_t loaded = nextIdx.preloadAllWaves(*nextAudioPool);
    if (loaded == 0u) return false;

    std::lock_guard<std::mutex> lk(controlMutex_);
    bankIndex_ = std::move(nextIdx);
    controlEngine_.setPreferredBankId("roland_cm32l_v102");
    bankSlot_.publishFromControl(std::move(nextAudioPool), loaded);
    bankMounted_.store(true, std::memory_order_relaxed);
    mountedWaveCount_.store(loaded, std::memory_order_relaxed);
    return true;
}

bool Abdrmt32PluginEngine::bootstrapWorkspaceAndMountBank()
{
#if defined(ABDRMT32_HAS_WORKSPACE_SEEDER)
    std::vector<abd::plugin::FactoryBankSeed> seeds;
    abd::plugin::FactoryBankSeed romSeed;
    romSeed.filename = "Roland_CM32L_V102.abdbank";
    seeds.push_back(std::move(romSeed));

    const auto boot = abd::plugin::ensureModelWorkspace("ABDRMT32", seeds);
    if (boot.configured)
    {
        const auto romPath = abd::plugin::findFactoryBankInWorkspace("ABDRMT32", "Roland_CM32L_V102.abdbank");
        if (!romPath.empty() && mountBankFromFile(romPath.string())) return true;
    }
#endif
    if (const char* envPath = std::getenv("ABDRMT32_BANK_PATH"))
        if (*envPath && std::filesystem::exists(envPath) && mountBankFromFile(envPath)) return true;
    static constexpr const char* kDevFallbacks[] = {
        "D:/desarrollos/ABDSynths/WORKING FOLDER/ABDSynths/ABDRMT32/Banks/Factory/Roland_CM32L_V102.abdbank",
        "D:/desarrollos/ABDSynths/ABDMCX0X/WebUI/dist/banks/PENDING/Roland_CM32L_V102.abdbank",
    };
    for (const char* p : kDevFallbacks)
        if (std::filesystem::exists(p) && mountBankFromFile(p)) return true;
    return false;
}

} // namespace abd::mt32::plugin
