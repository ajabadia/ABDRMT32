# Changelog — ABDRMT32

Todos los cambios relevantes de este proyecto se documentan aquí siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y SemVer.

## [0.1.1] - 2026-12-21
### Fixed
- **RT-Safety, Program Change y WebUI**: cola lock-free `uiCmdQueue_` + `try_to_lock` en `Mt32PluginAudio.cpp`, llamada a `applyPendingProgramChangeLocked()` en `renderBlock()`, conservación de `bulkEnabled` en `setLocaleAll()`, localización de `Compare A/B`, portada `_covers/Roland_CM32L.webp` y verificación completa (`8/8` Vitest + `build.bat` + `18/18` `DrySmoke`).

## [0.1.0] - 2026-12-21
### Added
- **Fase 0 (Motor + PluginWrapper 0 % JUCE):** adaptador C++20 `Abdrmt32PluginEngine`, 180 parámetros LA32 (`ParameterRegistry.gen.h` + `parameters_schema.json`), 191 timbres de fábrica (`Mt32FactoryPresets.gen.h`), `Roland_CM32L_V102.abdbank` (256 PCMs con portada WebP optimizada), targets `CLAP`, `VST3`, `VST2`, `Standalone` y `ABDRMT32_DrySmoke` (`18/18 PASS`).
- **Fase 2 (Calibración espectral A/B vs `munt` CM-32L v1.02):** paridad PCM/WG (`* 0.5f`), ley de tiempos `mt32EnvLaw`, desactivación de `pwGain_` D-50 y calibración de salida `-1.8 dB` bajo `isLa32Profile` (mediana DRY `+0.06 dB`, `spCorr = 0.9979`, cero regresión en D-50).
- **Fase 1 (WebUI UnitKit v2 + WASM + `ABDMCX0X`):** tema propio `mt32` / `mt32-light`, `SynthNavBar` + HUD, LCD bidireccional (`displayBus`), `UnifiedBankModal` Disk-First, `FxRack` (`roland_mt32_reverb`), `@abdsynths/midi-keyb`, `MidiMonitorModal`, herramientas MIDI, boot splash (`.abd-boot-splash` con `roland-cm32.webp`), `abdrmt32_dsp.wasm`, `build.bat`, `start.bat`, `suiteCompliance.test.js` (`8/8 PASS`), icono standalone y faceplate `roland-cm32.webp`.
- **Integración `ABDMCX0X`:** promovidos los 191 timbres reales CM-32L a `ABDShared::LinearArithmetic::Cm32FactoryPresets.gen.h` (separación total `cm32_synth` vs `la50_synth`, arranque en `AcouPiano1` con perfil `CM-32L`), aislamiento Zero-Leakage de bancos dedicados fuera de `Structured Rompler` y rebuild completo (`24/24` CTests PASS + `mcx0x_dsp` WASM).
