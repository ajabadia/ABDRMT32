// Brand-neutral LA32 registry IDs (shared with ABDRD110) <-> LA32 engine/UI keys.
// Mirrors Source/Plugin/Mt32ParamBridge.h (kEngineSuffixAliases).
const ENGINE_SUFFIX_ALIASES = Object.freeze({
  penvDepth: 'mt32PenvDepth',
  lfoRate: 'mt32LfoRate',
  lfoDepth: 'mt32LfoDepth',
});

export function toEngineKey(id) {
  const key = String(id || '');
  if (!key.startsWith('u_') && !key.startsWith('l_')) return key;
  const dotted = key.replace(/_/g, '.');
  const dot = dotted.lastIndexOf('.');
  const alias = ENGINE_SUFFIX_ALIASES[dotted.slice(dot + 1)];
  return alias ? `${dotted.slice(0, dot + 1)}${alias}` : dotted;
}
