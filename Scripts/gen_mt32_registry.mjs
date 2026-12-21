/**
 * ABDRMT32 -- Scripts/gen_mt32_registry.mjs
 * Generates Source/Generated/ParameterRegistry.gen.h and Source/State/parameters_schema.json
 * for the Roland MT-32 / CM-32L 4-partial LA32 engine.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const params = [];
const TYPE_NAMES = ['continuous', 'integer', 'choice', 'boolean'];
const add = (id, name, group, min, max, def, cc = -1, valueType = 0, isDiscrete = false) => {
  params.push({
    index: params.length, id, name, group, min, max,
    default: def, def, type: TYPE_NAMES[valueType] || 'continuous',
    cc, valueType, isDiscrete,
  });
};

// Global / Common (12 params)
add('modelProfile', 'LA32 Hardware Profile', 'Master', 1, 4, 1, -1, 2, true);
add('u_structure', 'Structure Pair 1-2', 'Oscillators', 0, 12, 0, -1, 1, true);
add('l_structure', 'Structure Pair 3-4', 'Oscillators', 0, 12, 0, -1, 1, true);
add('u_partialMute', 'Partial Mute 1-2', 'Master', 0, 3, 3, -1, 1, true);
add('l_partialMute', 'Partial Mute 3-4', 'Master', 0, 3, 3, -1, 1, true);
add('reverbType', 'Reverb Mode', 'Effects', 0, 3, 0, -1, 2, true);
add('reverbBalance', 'Reverb Level', 'Effects', 0, 100, 35, 91, 0, false);
add('totalVolume', 'Master Volume', 'Master', 0, 100, 90, 7, 0, false);
add('bendRange', 'Pitch Bend Range', 'Pitch', 0, 12, 2, -1, 1, true);
add('portaTime', 'Portamento Time', 'Pitch', 0, 100, 0, 5, 0, false);
add('portaSwitch', 'Portamento Switch', 'Pitch', 0, 1, 0, 65, 3, true);
add('keyMode', 'Key Mode', 'Voice', 0, 2, 1, -1, 2, true);

// 4 Partials (u_p1=P1, u_p2=P2, l_p1=P3, l_p2=P4) -> 38 params each
const prefixes = [['u_p1', 'P1'], ['u_p2', 'P2'], ['l_p1', 'P3'], ['l_p2', 'P4']];
for (const [pre, lbl] of prefixes) {
  const isP1 = pre === 'u_p1';
  add(`${pre}_enabled`, `${lbl} Active`, 'Oscillators', 0, 1, 1, -1, 3, true);
  add(`${pre}_coarse`, `${lbl} Pitch Coarse`, 'Pitch', 0, 72, 36, -1, 1, true);
  add(`${pre}_fine`, `${lbl} Pitch Fine`, 'Pitch', 0, 100, 50, -1, 0, false);
  add(`${pre}_keyfollow`, `${lbl} Pitch Keyfollow`, 'Pitch', 0, 16, 8, -1, 1, true);
  add(`${pre}_waveform`, `${lbl} WG Waveform`, 'Oscillators', 0, 1, 0, -1, 2, true);
  add(`${pre}_pcmWave`, `${lbl} PCM Wave`, 'Oscillators', 0, 255, 0, -1, 1, true);
  add(`${pre}_pulseWidth`, `${lbl} Pulse Width`, 'Oscillators', 0, 100, 50, -1, 0, false);
  add(`${pre}_pwVeloRange`, `${lbl} PW Velo Sens`, 'Oscillators', 0, 14, 7, -1, 1, true);
  add(`${pre}_mt32PenvDepth`, `${lbl} P-Env Depth`, 'Pitch', 0, 10, 0, -1, 1, true);
  add(`${pre}_mt32PenvVelo`, `${lbl} P-Env Velo`, 'Pitch', 0, 100, 0, -1, 0, false);
  add(`${pre}_mt32PenvTimeKf`, `${lbl} P-Env Time KF`, 'Pitch', 0, 4, 0, -1, 1, true);
  add(`${pre}_mt32LfoRate`, `${lbl} LFO Rate`, 'LFO', 0, 100, 45, -1, 0, false);
  add(`${pre}_mt32LfoDepth`, `${lbl} LFO Depth`, 'LFO', 0, 100, 0, -1, 0, false);
  add(`${pre}_tvfCutoff`, `${lbl} TVF Cutoff`, 'Filter', 0, 100, 75, isP1 ? 74 : -1, 0, false);
  add(`${pre}_tvfResonance`, `${lbl} TVF Resonance`, 'Filter', 0, 30, 6, isP1 ? 71 : -1, 0, false);
  add(`${pre}_tvfKeyfollow`, `${lbl} TVF Keyfollow`, 'Filter', 0, 14, 4, -1, 1, true);
  add(`${pre}_tvfBiasPoint`, `${lbl} TVF Bias Point`, 'Filter', 0, 127, 64, -1, 1, true);
  add(`${pre}_tvfBiasLevel`, `${lbl} TVF Bias Level`, 'Filter', 0, 14, 7, -1, 1, true);
  add(`${pre}_tvfEnvDepth`, `${lbl} TVF Env Depth`, 'Filter', 0, 100, 40, -1, 0, false);
  add(`${pre}_tvfVeloSens`, `${lbl} TVF Velo Sens`, 'Filter', 0, 100, 0, -1, 0, false);
  for (let i = 0; i < 5; i += 1) add(`${pre}_tvfEnv_t${i}`, `${lbl} TVF Env T${i + 1}`, 'Envelopes', 0, 100, i === 0 ? 0 : 40, -1, 0, false);
  for (let i = 0; i < 4; i += 1) add(`${pre}_tvfEnv_l${i}`, `${lbl} TVF Env L${i + 1}`, 'Envelopes', 0, 100, i === 3 ? 50 : 80, -1, 0, false);
  add(`${pre}_tvaLevel`, `${lbl} TVA Level`, 'Master', 0, 100, 90, -1, 0, false);
  add(`${pre}_tvaVeloRange`, `${lbl} TVA Velo Sens`, 'Master', 0, 100, 50, -1, 0, false);
  add(`${pre}_tvaBiasPoint1`, `${lbl} TVA Bias Pt`, 'Master', 0, 127, 64, -1, 1, true);
  add(`${pre}_tvaBiasLevel1`, `${lbl} TVA Bias Lv`, 'Master', 0, 12, 12, -1, 1, true);
  for (let i = 0; i < 5; i += 1) add(`${pre}_tvaEnv_t${i}`, `${lbl} TVA Env T${i + 1}`, 'Envelopes', 0, 100, i === 0 ? 0 : (i === 4 ? 35 : 40), (isP1 && i === 0) ? 73 : ((isP1 && i === 4) ? 72 : -1), 0, false);
  for (let i = 0; i < 4; i += 1) add(`${pre}_tvaEnv_l${i}`, `${lbl} TVA Env L${i + 1}`, 'Envelopes', 0, 100, i === 3 ? 85 : 100, -1, 0, false);
}

mkdirSync(join(root, 'Source', 'Generated'), { recursive: true });
mkdirSync(join(root, 'Source', 'State'), { recursive: true });
mkdirSync(join(root, 'WebUI', 'src', 'contracts'), { recursive: true });

const schema = { schemaVersion: '1.0.0', synth: 'ABDRMT32', totalParameters: params.length, parameters: params };
writeFileSync(
  join(root, 'Source', 'State', 'parameters_schema.json'),
  JSON.stringify(schema, null, 2),
  'utf8',
);
writeFileSync(
  join(root, 'WebUI', 'src', 'contracts', 'registry.gen.js'),
  `// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.\nexport const PARAMETERS_SPEC = ${JSON.stringify(schema, null, 2)};\n`,
  'utf8',
);

const h = [
  '// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.',
  '// Source schema: ABDRMT32',
  '#pragma once',
  '#include <array>',
  '#include <cstddef>',
  '#include <cstdint>',
  '#include <string_view>',
  '',
  'namespace ABDRMT32 { namespace Registry {',
  '',
  'struct ParamSpec {',
  '    std::uint32_t index;',
  '    const char* id;',
  '    const char* name;',
  '    const char* group;',
  '    float minValue;',
  '    float maxValue;',
  '    float defaultValue;',
  '    int cc;',
  '    std::uint8_t valueType;',
  '    bool isDiscrete;',
  '};',
  '',
  `inline constexpr std::size_t kParameterCount = ${params.length}u;`,
  '',
  'inline constexpr std::array<ParamSpec, kParameterCount> kParameters {{',
  ...params.map((p) => `    { ${p.index}u, "${p.id}", "${p.name}", "${p.group}", ${p.min}.0f, ${p.max}.0f, ${p.def}.0f, ${p.cc}, ${p.valueType}u, ${p.isDiscrete ? 'true' : 'false'} },`),
  '}};',
  '',
  'inline const ParamSpec* findParameterById(std::string_view id) noexcept {',
  '    for (const auto& p : kParameters) if (id == p.id) return &p;',
  '    return nullptr;',
  '}',
  '',
  '} } // namespace ABDRMT32::Registry',
  '',
];
writeFileSync(join(root, 'Source', 'Generated', 'ParameterRegistry.gen.h'), h.join('\n'), 'utf8');
console.log(`Generated ParameterRegistry.gen.h with ${params.length} MT-32/CM-32L parameters.`);
