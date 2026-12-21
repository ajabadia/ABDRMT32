# ABDRMT32 — Roland MT-32 / CM-32L / LAPC-I Linear Arithmetic Synthesizer

Sintetizador virtual Linear Arithmetic (LA32) de la suite **ABDSynths**, **0 % JUCE**, construido sobre `ABDShared::LinearArithmetic` + `ABDShared::PluginWrapper` (`CLAP` / `VST3` / `VST2` / `Standalone` / `WASM`).

## Características
- **Motor LA32 calibrado frente a `munt` CM-32L v1.02:** 4 parciales por timbre (13 estructuras LA32 con Ring-Mod), TVF resonante digital, envolventes TVA/TVF con ley `mt32EnvLaw`, 256 ondas PCM de CM-32L (`Roland_CM32L_V102.abdbank`) y Boss Reverb (`roland_mt32_reverb`, MB87136).
- **Calibración espectral A/B (`ABDAudioLab`):** mediana DRY `+0.06 dB`, correlación espectral `0.9979` (`0.997–1.000` en 12 presets), determinismo `maxAbsDiff = 0.0`.
- **191 timbres de fábrica auténticos:** 64 Bank A + 64 Bank B + 63 Rhythm/SFX + soporte SysEx DT1 Model `0x16` (`.syx`).
- **Interfaz UnitKit v2 (`mt32-dark` / `mt32-light`):** tema propio Roland MT-32 carbón/naranja + CM-32L crema/cobre, LCD bidireccional, `UnifiedBankModal` (Disk-First), `FxRack` Boss Reverb + Topología, `@abdsynths/midi-keyb` con ruedas Pitch/Mod + Master Strip, `MidiMonitorModal` (`Ctrl+Shift+L`), Arpegiador, Chord Memory, Piano Roll, 16 Pads MPC y 6 módulos MIDI FX.
- **Embebido en `ABDMCX0X`** bajo `cm32_synth` (`ABDRMT32 (Roland MT-32 / CM-32L)`).

## Compilación y arranque
```bat
:: Compilación completa (WASM + WebUI + CLAP/VST3/VST2/Standalone + Smoke + Verificación)
build.bat

:: Servidor WebUI local (http://localhost:5360)
start.bat

:: Tests de cumplimiento de estándares
pnpm --filter abdrmt32 test
```
