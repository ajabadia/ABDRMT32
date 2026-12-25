import { createWebViewBridgeClient, detectHostKind } from '@abdsynths/shared/utils/WebViewBridgeClient.js';
import { BaseWasmAudioBridge } from '@abdsynths/shared/utils/wasm/BaseWasmAudioBridge.js';
import { createGestureTracker } from '@abdsynths/shared/components';
import {
  LA50_PARAM_SPECS,
  encodeCm32HexToDt1Syx,
  parseCm32SyxBuffer,
  unpackCm32HexToFlatParams,
} from '@abdsynths/shared/components/synth-engines';
import { encodeMt32ParamMidiMessages, getMt32ParamIndex } from './mt32HardwareMidiOut.js';
import { createMt32BridgeState } from './mt32BridgeState.js';
import { createMt32MidiRouter } from './mt32BridgeMidi.js';

export function createMt32Bridge(options = {}) {
  const win = typeof window !== 'undefined' ? window : null;
  const isNative = detectHostKind(win) !== 'wasm';
  const stateCbs = new Set(); const presetsCbs = new Set(); const telCbs = new Set();
  const audioCbs = new Set(); const midiCbs = new Set(); const sysexCbs = new Set();
  const chordCfg = { enabled: false, intervals: [0] }; const activeChordNotes = new Map();

  const wasmBridge = !isNative ? new BaseWasmAudioBridge({
    processorName: 'abd-universal-wasm-processor',
    workletUrls: ['/wasm/universalSynthWorklet.js', './wasm/universalSynthWorklet.js'],
    wasmUrls: ['/wasm/abdrmt32_dsp.wasm', './wasm/abdrmt32_dsp.wasm'],
  }) : null;
  const client = createWebViewBridgeClient({ wasmBridge });
  const rpc = async (method, args = {}) => {
    if (typeof options.customRpc === 'function') return options.customRpc(method, args);
    if (isNative && win?.__ABD_BRIDGE__?.call) return win.__ABD_BRIDGE__.call(method, args);
    return client?.call?.(method, args);
  };

  const st = createMt32BridgeState({
    specs: LA50_PARAM_SPECS, rpc, isNative, wasmBridge, autoStart: options.autoStart,
    onState: (snap) => stateCbs.forEach((cb) => cb(snap)),
    onPresets: (list) => presetsCbs.forEach((cb) => cb(list)),
    onTelemetry: (tel) => telCbs.forEach((cb) => cb(tel)),
  });
  const router = createMt32MidiRouter({
    onMidi: (dir) => midiCbs.forEach((cb) => cb(dir)),
    onSysEx: (entry, log) => sysexCbs.forEach((cb) => cb(entry, log)),
  });
  const gestures = createGestureTracker({
    beginGesture: (k) => { if (isNative) client.beginGesture?.(k); },
    endGesture: (k) => { if (isNative) client.endGesture?.(k); },
  }, { win });

  const applyParamLocal = (key, value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    st.state[key] = num;
    if (wasmBridge) {
      const idx = getMt32ParamIndex(key);
      wasmBridge.post(Number.isInteger(idx) ? { type: 'SET_PARAM_INDEX', index: idx, value: num } : { type: 'SET_STATE_JSON', stateJson: JSON.stringify({ params: { [key]: num } }) });
    } else if (isNative) void rpc('setParamByKey', { key, value: num });
    if (router.getRouteMode() !== 'int') encodeMt32ParamMidiMessages(key, num, { channel: router.getTargetMidiChannel() }).forEach((m) => router.sendExternalMidi(m));
    st.emitState();
  };

  const sendRawMidi = (bytes) => {
    const arr = Array.from(bytes || []);
    if (!arr.length) return;
    if (router.getRouteMode() !== 'ext') {
      if (wasmBridge) wasmBridge.post({ type: 'RAW_MIDI', bytes: arr });
      else if (isNative) void rpc('handleRawMidi', { bytes: arr });
    }
    router.sendExternalMidi(new Uint8Array(arr));
  };

  if (wasmBridge) {
    wasmBridge.onMessage?.((msg) => {
      if (msg?.type === 'WASM_READY') {
        audioCbs.forEach((cb) => cb('ready', `${msg.sampleRate || 48000} Hz`));
        wasmBridge.post({ type: 'GET_STATE_JSON' });
        if (typeof fetch === 'function') {
          void fetch('/banks/Roland_CM32L_V102.abdbank')
            .then((r) => (r?.ok ? r.arrayBuffer() : null))
            .then((buf) => { if (buf?.byteLength) wasmBridge.post({ type: 'MOUNT_BANK', binary: buf }); })
            .catch(() => {});
        }
      } else if (msg?.type === 'WASM_ERROR') audioCbs.forEach((cb) => cb('error', msg.error));
      else if (msg?.type === 'TELEMETRY') telCbs.forEach((cb) => cb(msg));
      else if (msg?.type === 'STATE_JSON' && msg.stateJson) st.applyStateJson(msg.stateJson);
    });
  }

  const sendNote = (n, v, on) => {
    if (router.getRouteMode() !== 'ext') {
      if (wasmBridge) wasmBridge.post(on ? { type: 'NOTE_ON', note: n, velocity: v } : { type: 'NOTE_OFF', note: n });
      else if (isNative) void rpc(on ? 'noteOn' : 'noteOff', on ? { note: n, velocity: v } : { note: n });
    }
    const ch = (router.getTargetMidiChannel() - 1) & 0x0f;
    router.sendExternalMidi(new Uint8Array([(on ? 0x90 : 0x80) | ch, n, on ? Math.max(1, Math.round(v * 127)) : 0]));
    if (on) midiCbs.forEach((cb) => cb('tx'));
  };

  const destroy = () => {
    gestures.destroy?.(); st.stop(); wasmBridge?.destroy?.();
    stateCbs.clear(); presetsCbs.clear(); telCbs.clear(); audioCbs.clear(); midiCbs.clear(); sysexCbs.clear();
  };

  return {
    isNative, isEmbedded: isNative, ...st, ...router, rpc, destroy,
    getState: () => ({ ...st.state, presetIndex: st.getPresetIndex(), presetName: st.getPresetName(), syxHex: st.getSyxHex() }),
    getParam: (k) => st.state[k],
    setParam: applyParamLocal,
    beginGesture: (k) => gestures.beginGesture(k),
    endGesture: (k) => gestures.endGesture(k),
    endAllGestures: () => gestures.endAllGestures(),
    setChordConfig: (cfg = {}) => {
      chordCfg.enabled = Boolean(cfg.enabled);
      chordCfg.intervals = Array.isArray(cfg.intervals) && cfg.intervals.length ? cfg.intervals.slice() : [0];
    },
    setStateJson: async (stateJson) => {
      if (wasmBridge) wasmBridge.post({ type: 'SET_STATE_JSON', stateJson });
      else if (isNative) await rpc('setStateJson', { stateJson });
      st.applyStateJson(stateJson);
    },
    getStateJson: () => JSON.stringify({ preset: st.getPresetIndex(), presetName: st.getPresetName(), params: st.state, syxHex: st.getSyxHex() }),
    noteOn: (note, velocity = 0.85) => {
      if (wasmBridge && !wasmBridge.isReady) void wasmBridge.initAudio?.();
      const n = Math.max(0, Math.min(127, Number(note) | 0)), v = Math.max(0.01, Math.min(1, Number(velocity) || 0.85));
      const notes = chordCfg.enabled ? [...new Set(chordCfg.intervals.map((iv) => Math.max(0, Math.min(127, n + (Number(iv) | 0)))))] : [n];
      activeChordNotes.set(n, notes); notes.forEach((nn) => sendNote(nn, v, true));
    },
    noteOff: (note) => {
      const n = Math.max(0, Math.min(127, Number(note) | 0));
      (activeChordNotes.get(n) || [n]).forEach((nn) => sendNote(nn, 0, false));
      activeChordNotes.delete(n);
    },
    allNotesOff: () => {
      activeChordNotes.clear();
      if (wasmBridge) wasmBridge.post({ type: 'ALL_NOTES_OFF' }); else if (isNative) void rpc('allNotesOff', {});
      router.sendExternalMidi(new Uint8Array([0xb0 | ((router.getTargetMidiChannel() - 1) & 0x0f), 123, 0]));
    },
    setPitchBend: (v) => {
      const norm = Math.max(-1, Math.min(1, Number(v) || 0)), raw14 = Math.max(0, Math.min(16383, Math.round(8192 + norm * 8191)));
      if (isNative) void rpc('setPitchBend', { value: norm });
      else if (wasmBridge) wasmBridge.post({ type: 'RAW_MIDI', bytes: [0xe0, raw14 & 0x7f, (raw14 >> 7) & 0x7f] });
      router.sendExternalMidi(new Uint8Array([0xe0 | ((router.getTargetMidiChannel() - 1) & 0x0f), raw14 & 0x7f, (raw14 >> 7) & 0x7f]));
    },
    setModWheel: (v) => {
      const val = Math.max(0, Math.min(1, Number(v) || 0));
      if (isNative) void rpc('setModWheel', { value: val }); else sendRawMidi([0xb0 | ((router.getTargetMidiChannel() - 1) & 0x0f), 1, Math.round(val * 127)]);
    },
    setSustainPedal: (down) => {
      if (isNative) void rpc('setSustainPedal', { down: Boolean(down) }); else sendRawMidi([0xb0 | ((router.getTargetMidiChannel() - 1) & 0x0f), 64, down ? 127 : 0]);
    },
    importSyxBuffer: async (bytes) => {
      const patches = parseCm32SyxBuffer(bytes);
      if (!patches.length) return [];
      const first = patches[0];
      if (first?.mt32Hex) {
        st.setSyxHex(first.mt32Hex);
        st.setPresetName(first.name);
        Object.assign(st.state, unpackCm32HexToFlatParams(first.mt32Hex));
        if (isNative) await rpc('loadSysexHex', { syxHex: first.mt32Hex });
        else if (wasmBridge) {
          const dt1 = encodeCm32HexToDt1Syx(first.mt32Hex, first.name);
          if (dt1.length) wasmBridge.post({ type: 'RAW_MIDI', bytes: Array.from(dt1) });
        }
        st.emitState();
      }
      return patches;
    },
    sendMt32TimbreDumpSysEx: () => {
      const hex = st.getSyxHex();
      if (!hex) return false;
      const dt1 = encodeCm32HexToDt1Syx(hex, st.getPresetName());
      if (!dt1.length) return false;
      router.sendExternalMidi(dt1);
      return true;
    },
    initAudio: async () => (isNative ? { ok: true, mode: 'native' } : wasmBridge.initAudio()),
    onStateChange: (cb) => { stateCbs.add(cb); return () => stateCbs.delete(cb); },
    onPresetsChange: (cb) => { presetsCbs.add(cb); return () => presetsCbs.delete(cb); },
    onTelemetry: (cb) => { telCbs.add(cb); return () => telCbs.delete(cb); },
    onAudioStatus: (cb) => { audioCbs.add(cb); return () => audioCbs.delete(cb); },
    onMidiActivity: (cb) => { midiCbs.add(cb); return () => midiCbs.delete(cb); },
    onSysExLog: (cb) => { sysexCbs.add(cb); return () => sysexCbs.delete(cb); },
  };
}
