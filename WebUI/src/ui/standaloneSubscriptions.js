export function bindMt32StandaloneSubscriptions({ bridge, hud, topLcd, getPanel, blockDrawer, hwDiscovery, onHardwareChange }) {
  let rafId = 0;
  let pendingTel = null;

  const unsubs = [
    hwDiscovery.onStatus((st) => {
      hud.setHardwareStatus(st);
      onHardwareChange?.(Boolean(st?.connected && (st?.outPortIndex > 0 || st?.portName)));
    }),
    bridge.onStateChange?.(() => {
      topLcd?.sync();
      getPanel()?.syncFromBridge?.();
      blockDrawer.sync();
    }),
    bridge.onPresetsChange?.(() => {
      getPanel()?.refreshBrowser?.();
      topLcd?.sync();
    }),
    bridge.onAudioStatus?.((st, d) => hud.setAudioStatus(st, d)),
    bridge.onMidiActivity?.(() => hud.pulseMidi()),
    bridge.onTelemetry?.((tel) => {
      const voices = Number(tel?.activeVoices ?? 0);
      hud.voicesPill.setValue(`${voices}/16`);
      const panel = getPanel();
      panel?.gatePill?.setLit(voices > 0);
      panel?.voiceLedsApi?.setStates?.(Array.from({ length: 16 }, (_, i) => i < voices));
      pendingTel = tel;
      if (!rafId && typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          if (pendingTel) hud.vuMeter.setLevels(pendingTel.peakL ?? 0, pendingTel.peakR ?? 0);
        });
      }
    }),
  ];

  if (typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function') {
    void hwDiscovery.scan(260);
  }

  return () => {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    rafId = 0;
    pendingTel = null;
    unsubs.forEach((u) => u?.());
  };
}
