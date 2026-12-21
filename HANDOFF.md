# HANDOFF — ABDRMT32 (2026-12-21)

## Estado actual
- **Versión:** `0.1.1` — auditoría cerrada (`applyPendingProgramChangeLocked()` en `renderBlock()`, RT lock-free `uiCmdQueue_`, `Compare A/B` i18n, portada `_covers/Roland_CM32L.webp`, `8/8` Vitest + `18/18` `DrySmoke`) en `https://github.com/ajabadia/ABDRMT32.git` (`main`).
- **Nativo (`build-dry/Release/`):** `ABDRMT32.exe` (9.91 MB con `.abd-boot-splash` embebido), `ABDRMT32.vst3`, `ABDRMT32.clap`, `ABDRMT32.dll`, `ABDRMT32_DrySmoke.exe` (`18/18 PASS`, `vst3 audit` `valid: true, deterministic: true, maxAbsDiff: 0.0`).
- **WASM (`WebUI/src/wasm/` & `WebUI/dist/wasm/`):** `abdrmt32_dsp.wasm` + `mt32Worklet.js` operativos en navegador (`localhost:5360`).
- **Calibración espectral vs `munt` CM-32L v1.02:** mediana DRY `+0.06 dB`, mediana `spCorr = 0.9979`, mediana WET `+0.68 dB`.
- **Tests:** `Tests/suiteCompliance.test.js` `8/8 PASS`; `ABDShared` theme suite `49/49 PASS`; `ABDMCX0X` `24/24` CTests PASS.

## Decisiones clave
- **Motor compartido:** `ABDShared::LinearArithmetic` con todas las calibraciones MT-32/CM-32L acotadas a `isLa32Profile(...)` (D-50 intacto).
- **Tema propio:** `mt32-dark` (carbón mate + naranja Roland + LCD verde-amarillo) y `mt32-light` (crema/beige CM-32L + cobre).
- **Disk-First:** `Roland_CM32L_V102.abdbank` se siembra desde `FactoryBanks/ABDRMT32/` al workspace del usuario y queda excluido de `EmbeddedWebResources.gen.cpp` (`embed_resources.py`).
- **CM-64:** el CM-32P (rompler PCM U-110) se mantiene fuera de `ABDRMT32` para un synth U-110/CM-32P dedicado (combinable con `ABDRMT32` dentro de `ABDMCX0X`).

## Pendientes / Deuda conocida
- Portar el refactor lock-free del hilo de audio (eliminando `engineMutex_` en `Mt32PluginAudio.cpp`) cuando se cierre en `ABDRD50`.
- Validación `pluginval` nivel 10 en CI.
