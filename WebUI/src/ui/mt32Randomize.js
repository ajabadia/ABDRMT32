export function randomizeMt32Patch(bridge, displayBus) {
  const rnd = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
  const pairs = ['u.p1', 'u.p2', 'l.p1', 'l.p2'];
  bridge.setParam?.('u.structure', rnd(0, 6));
  bridge.setParam?.('l.structure', rnd(0, 6));
  for (const pre of pairs) {
    bridge.setParam?.(`${pre}.waveform`, rnd(0, 1));
    bridge.setParam?.(`${pre}.pcmWave`, rnd(0, 127));
    bridge.setParam?.(`${pre}.tvfCutoff`, rnd(28, 95));
    bridge.setParam?.(`${pre}.tvfResonance`, rnd(0, 22));
    bridge.setParam?.(`${pre}.tvfEnvDepth`, rnd(10, 80));
    bridge.setParam?.(`${pre}.tvaEnv.t0`, rnd(0, 24));
    bridge.setParam?.(`${pre}.tvaEnv.t4`, rnd(18, 68));
  }
  bridge.setParam?.('reverbBalance', rnd(15, 55));
  displayBus?.showParam?.('MT-32', 'RANDOM', 'NEW TIMBRE');
}

export function createMt32CompareController(bridge, displayBus) {
  let savedA = null;
  let active = false;
  return {
    toggle: (btnEl) => {
      if (!active) {
        savedA = bridge.getStateJson?.() || null;
        active = true;
        void bridge.loadFactoryPreset?.(bridge.getPresetIndex?.() ?? 0);
        displayBus?.showParam?.('MT-32', 'COMPARE', 'STORED');
      } else {
        active = false;
        if (savedA) void bridge.setStateJson?.(savedA);
        displayBus?.showParam?.('MT-32', 'COMPARE', 'EDITED');
      }
      if (btnEl) btnEl.setAttribute('aria-pressed', String(active));
    },
  };
}
