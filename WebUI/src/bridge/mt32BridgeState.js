import { CM32_FACTORY_NAMES, unpackCm32HexToFlatParams, unpackLa50SyxHexToFlatParams } from '@abdsynths/shared/components/synth-engines';
import { PARAMETERS_SPEC } from '../contracts/registry.gen.js';

export function buildInitialMt32Presets() {
  return CM32_FACTORY_NAMES.map((name, index) => ({ index, name, categoryId: 0 }));
}

export function createMt32BridgeState({ specs, rpc, isNative, wasmBridge, autoStart, onState, onPresets, onTelemetry }) {
  const state = { patchName: CM32_FACTORY_NAMES[0] || 'AcouPiano1', 'u.toneName': 'Partials 1-2', 'l.toneName': 'Partials 3-4' };
  for (const p of PARAMETERS_SPEC.parameters) {
    const key = (p.id.startsWith('u_') || p.id.startsWith('l_')) ? p.id.replace(/_/g, '.') : p.id;
    state[key] = p.default ?? 0;
  }
  for (const [key, sp] of Object.entries(specs)) {
    if (!(key in state)) state[key] = sp?.defaultValue ?? 0;
  }
  state.modelProfile = 1;
  state.keyMode = 1;
  state.upperBalance = 50;

  let presetIndex = 0;
  let presetName = CM32_FACTORY_NAMES[0] || 'AcouPiano1';
  let syxHex = '';
  let factoryPresets = buildInitialMt32Presets();
  let pollTimer = null;

  const getPresetName = () => presetName || factoryPresets[presetIndex]?.name || `Timbre ${presetIndex + 1}`;
  const emitState = () => onState({ ...state, presetIndex, presetName: getPresetName(), syxHex });
  const emitPresets = () => onPresets(factoryPresets);
  const parse = (res) => (typeof res === 'string' ? JSON.parse(res) : res);

  const applyStateJson = (raw) => {
    try {
      const obj = parse(raw);
      if (typeof obj?.mt32Hex === 'string' && obj.mt32Hex.length === 492) {
        Object.assign(state, unpackCm32HexToFlatParams(obj.mt32Hex));
        syxHex = obj.mt32Hex;
      } else if (typeof obj?.syxHex === 'string' && obj.syxHex.length === 492) {
        Object.assign(state, unpackCm32HexToFlatParams(obj.syxHex));
        syxHex = obj.syxHex;
      } else if (typeof obj?.syxHex === 'string' && obj.syxHex.length >= 896) {
        Object.assign(state, unpackLa50SyxHexToFlatParams(obj.syxHex));
        syxHex = obj.syxHex;
      }
      const src = obj?.params && typeof obj.params === 'object' ? obj.params : obj;
      if (!src || typeof src !== 'object') return;
      for (const [k, v] of Object.entries(src)) {
        if (k !== 'preset' && k !== 'presetIndex' && typeof v === 'number' && Number.isFinite(v)) state[k] = v;
        else if ((k === 'patchName' || k === 'u.toneName' || k === 'l.toneName') && typeof v === 'string') state[k] = v;
      }
      if (typeof obj?.presetName === 'string' && obj.presetName) presetName = obj.presetName;
      if (Number.isFinite(Number(obj?.presetIndex))) presetIndex = Number(obj.presetIndex);
      else if (Number.isFinite(Number(obj?.preset))) presetIndex = Number(obj.preset);
      emitState();
    } catch { /* ignore */ }
  };

  const refreshNativePresets = async () => {
    if (!isNative) return;
    try {
      const obj = parse(await rpc('getFactoryPresets', {}));
      if (Array.isArray(obj?.presets) && obj.presets.length > 0) {
        factoryPresets = obj.presets;
        emitPresets();
        emitState();
      }
    } catch { /* ignore */ }
  };

  const startNativeSync = () => {
    if (!isNative || pollTimer || typeof setInterval !== 'function') return;
    void refreshNativePresets();
    void rpc('getStateJson', {}).then((res) => applyStateJson(res)).catch(() => {});
    pollTimer = setInterval(async () => {
      try {
        const tel = parse(await rpc('getTelemetryJson', {}));
        if (tel) onTelemetry(tel);
      } catch { /* ignore */ }
    }, 60);
  };

  if (isNative && autoStart !== false) startNativeSync();

  const loadFactoryPreset = async (idx) => {
    const clamped = Math.max(0, Math.min(factoryPresets.length - 1, Number(idx) || 0));
    presetIndex = clamped;
    presetName = factoryPresets[clamped]?.name || `Timbre ${clamped + 1}`;
    if (wasmBridge) {
      wasmBridge.post({ type: 'RAW_MIDI', bytes: [0xc0, clamped & 0x7f] });
      wasmBridge.post({ type: 'GET_STATE_JSON' });
    } else if (isNative) {
      const res = await rpc('loadFactoryPreset', { index: clamped });
      applyStateJson(res);
    }
    emitState();
  };

  const stop = () => {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  };

  return {
    state,
    getPresetIndex: () => presetIndex,
    getPresetName,
    getSyxHex: () => syxHex,
    setSyxHex: (hex) => { syxHex = String(hex || ''); },
    setPresetName: (nm) => { if (nm) presetName = String(nm); },
    getFactoryPresetMeta: () => factoryPresets.slice(),
    listFactoryPresets: () => factoryPresets.map((p) => p.name),
    applyStateJson,
    refreshNativePresets,
    startNativeSync,
    loadFactoryPreset,
    emitState,
    stop,
  };
}
