import { PARAMETERS_SPEC } from '../contracts/registry.gen.js';
import { toEngineKey } from './mt32ParamKeys.js';

const PARAM_INDEX_MAP = new Map();
for (const p of PARAMETERS_SPEC.parameters) {
  PARAM_INDEX_MAP.set(p.id, p.index);
  if (p.id.startsWith('u_') || p.id.startsWith('l_')) {
    PARAM_INDEX_MAP.set(p.id.replace(/_/g, '.'), p.index);
    PARAM_INDEX_MAP.set(toEngineKey(p.id), p.index);
  }
}

export function getMt32ParamIndex(key) {
  const idx = PARAM_INDEX_MAP.get(String(key || ''));
  return Number.isInteger(idx) ? idx : null;
}

export function encodeMt32ParamMidiMessages(key, value, { channel = 1 } = {}) {
  const ch = (Math.max(1, Math.min(16, Number(channel) | 0)) - 1) & 0x0f;
  const v = Math.max(0, Math.min(127, Math.round(Number(value) || 0)));
  if (key === 'totalVolume') return [new Uint8Array([0xb0 | ch, 7, Math.min(127, Math.round(v * 1.27))])];
  if (key === 'reverbBalance') return [new Uint8Array([0xb0 | ch, 91, Math.min(127, Math.round(v * 1.27))])];
  if (key === 'portaTime') return [new Uint8Array([0xb0 | ch, 5, Math.min(127, Math.round(v * 1.27))])];
  if (key === 'portaSwitch') return [new Uint8Array([0xb0 | ch, 65, v ? 127 : 0])];
  if (key === 'u.p1.tvfCutoff') return [new Uint8Array([0xb0 | ch, 74, Math.min(127, Math.round(v * 1.27))])];
  if (key === 'u.p1.tvfResonance') return [new Uint8Array([0xb0 | ch, 71, Math.min(127, Math.round(v * 4.2))])];
  return [];
}
