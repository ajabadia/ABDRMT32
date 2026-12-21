/**
 * ABDRMT32 -- Scripts/build_mt32_factory_presets.mjs
 * Extracts authentic 246-byte Roland MT-32 / CM-32L timbres from Banks/CM32L_Preset_A.syx,
 * CM32L_Preset_B.syx, and CM32L_Rhythm_SFX.syx into Source/Generated/Mt32FactoryPresets.gen.h.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const banks = [
  { file: 'CM32L_Preset_A.syx', bankLabel: 'Bank A', defaultCat: 0, isRhythm: false },
  { file: 'CM32L_Preset_B.syx', bankLabel: 'Bank B', defaultCat: 3, isRhythm: false },
  { file: 'CM32L_Rhythm_SFX.syx', bankLabel: 'Rhythm/SFX', defaultCat: 7, isRhythm: true },
];

function extractFrames(buf) {
  const out = [];
  let i = 0;
  while (i < buf.length) {
    if (buf[i] === 0xf0) {
      const end = buf.indexOf(0xf7, i + 1);
      if (end < 0) break;
      const frame = buf.subarray(i, end + 1);
      // Roland MT-32 DT1: F0 41 <dev> 16 12 <aa> <bb> <cc> <246 bytes> <cs> F7 (256 bytes) or 266-byte padded
      if (frame.length >= 256 && frame[1] === 0x41 && frame[3] === 0x16 && frame[4] === 0x12) {
        const payload = frame.subarray(8, 8 + 246);
        let name = '';
        for (let k = 0; k < 10; k += 1) {
          const ch = payload[k] & 0x7f;
          name += (ch >= 32 && ch <= 126) ? String.fromCharCode(ch) : ' ';
        }
        out.push({ name: name.trim() || `Timbre ${out.length + 1}`, bytes: Uint8Array.from(payload) });
      }
      i = end + 1;
    } else {
      i += 1;
    }
  }
  return out;
}

function guessCategory(name, isRhythm) {
  if (isRhythm) return 7; // Drums / SFX
  const n = name.toLowerCase();
  if (/piano|harpsi|clav|celesta|organ|accord/.test(n)) return 0; // Keys
  if (/string|violin|viola|cello|contra|harp|pizz/.test(n)) return 1; // Strings
  if (/brass|horn|trump|tromb|tuba|sax|flute|oboe|clar|bassoon|pipe|pan/.test(n)) return 2; // Brass/Wind
  if (/bass|slap/.test(n)) return 3; // Bass
  if (/guit|banjo|sitar|koto|shamisen|pluck/.test(n)) return 4; // Guitar/Pluck
  if (/bell|vibe|marimba|xylo|glock|kalimba|timp|chime|mallet/.test(n)) return 5; // Mallet
  if (/pad|choir|voice|warm|sweep|fantasia|soundtrack|bowed|halo/.test(n)) return 6; // Pad
  return 4;
}

const presets = [];
for (const b of banks) {
  const buf = readFileSync(join(root, 'Banks', b.file));
  for (const fr of extractFrames(buf)) {
    presets.push({
      name: fr.name,
      category: guessCategory(fr.name, b.isRhythm),
      isRhythm: b.isRhythm,
      bytes: fr.bytes,
    });
  }
}

mkdirSync(join(root, 'Source', 'Generated'), { recursive: true });
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const lines = [
  '// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.',
  '// Source: Banks/CM32L_Preset_A.syx, CM32L_Preset_B.syx, CM32L_Rhythm_SFX.syx',
  '#pragma once',
  '#include <array>',
  '#include <cstddef>',
  '#include <cstdint>',
  '',
  'namespace ABDRMT32::Factory {',
  '',
  'struct TimbrePreset {',
  '    const char* name;',
  '    int category;',
  '    bool isRhythm;',
  '    std::array<std::uint8_t, 246> bytes;',
  '};',
  '',
  `inline constexpr std::size_t kPresetCount = ${presets.length}u;`,
  '',
  'inline constexpr std::array<TimbrePreset, kPresetCount> kPresets {{',
];

for (const p of presets) {
  const hex = Array.from(p.bytes).map((v) => `0x${v.toString(16).toUpperCase().padStart(2, '0')}`).join(',');
  lines.push(`    { "${esc(p.name)}", ${p.category}, ${p.isRhythm ? 'true' : 'false'}, {{ ${hex} }} },`);
}
lines.push('}};', '', '} // namespace ABDRMT32::Factory', '');
writeFileSync(join(root, 'Source', 'Generated', 'Mt32FactoryPresets.gen.h'), lines.join('\n'), 'utf8');
console.log(`Generated Mt32FactoryPresets.gen.h with ${presets.length} authentic CM-32L/MT-32 timbres.`);
