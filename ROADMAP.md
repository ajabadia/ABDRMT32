# ROADMAP — ABDRMT32

## Fase 0 — Núcleo C++20 y PluginWrapper (Completada)
- [x] Adaptador `Abdrmt32PluginEngine` (0 % JUCE) con `CLAP`, `VST3`, `VST2`, `Standalone`.
- [x] 180 parámetros LA32 + 191 timbres de fábrica (`CM32L_Preset_A/B/Rhythm_SFX`) + `Roland_CM32L_V102.abdbank`.
- [x] `ABDRMT32_DrySmoke` (`18/18 PASS`) y `ABDAudioLab vst3 audit` (`maxAbsDiff = 0.0`).

## Fase 2 — Calibración Espectral A/B vs `munt` CM-32L v1.02 (Completada)
- [x] Oráculo `mt32_oracle` (`munt` + `CM32L_CONTROL.ROM` + `CM32L_PCM.ROM`).
- [x] Correcciones `isLa32Profile`: paridad PCM/WG (`0.5f`), `mt32EnvLaw`, `pwGain_`, ganancia salida `-1.8 dB`.
- [x] Benchmark 16 casos (`+0.06 dB` mediana DRY, `spCorr = 0.9979`).

## Fase 1 — WebUI UnitKit v2, WASM y `ABDMCX0X` (Completada)
- [x] WebUI `UnitKit v2`, tema `mt32`/`mt32-light`, LCD bidireccional, `UnifiedBankModal`, `FxRack` (`roland_mt32_reverb`), `@abdsynths/midi-keyb`, `MidiMonitorModal`.
- [x] WASM `abdrmt32_dsp.wasm`, `build.bat`, `start.bat`, `suiteCompliance.test.js` (`8/8 PASS`), icono standalone y faceplate `roland-cm32.webp`.
- [x] Embebido y compilado en `ABDMCX0X` (`24/24` CTests + WASM + `dry/`).

## Fase 3 — Endurecimiento RT y QA DAW (Pendiente)
- [ ] Portar refactor lock-free del hilo de audio (RCU/atomics sin `engineMutex_`, paridad `C-01`/`C-02`).
- [ ] `pluginval --strictness-level 10 --skip-gui-tests` en `ABDRMT32.vst3`.
- [ ] Pruebas multi-DAW (Reaper, Ableton, Cubase) y MIDI hardware real MT-32/CM-32L.
