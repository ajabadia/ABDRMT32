import { FxFaceplateModal, FxRackChassisPanel, MultiBusFxRackModal } from '@abdsynths/shared/components';

export function createMt32FxRackController(bridge, getLocale) {
  let panel = null;
  let faceplate = null;
  let topoModal = null;
  let savedMix = 35;
  let bypassed = false;
  const num = (k, def = 0) => {
    const v = Number(bridge.getParam?.(k));
    return Number.isFinite(v) ? v : def;
  };

  const getBay = () => ({
    algoId: 'roland_mt32_reverb',
    engine: 62,
    name: 'Roland MT-32 / CM-32L Boss Reverb (MB87136)',
    mixKey: 'reverbBalance',
    p1Key: 'reverbType',
    p2Key: 'reverbBalance',
  });

  const readSlots = () => {
    const b = getBay();
    return [{
      slot: 0, engine: b.engine, algoId: b.algoId, name: b.name, bypass: bypassed,
      mix: num(b.mixKey, savedMix) / 100,
      p1: num(b.p1Key, 0) / 3,
      p2: num(b.p2Key, 35) / 100,
      chainTarget: -1,
      params: { reverbType: num('reverbType', 0), reverbBalance: num('reverbBalance', 35) },
    }];
  };

  function buildFaceplateBridge() {
    const b = getBay();
    const readNorm = (key) => {
      if (key === 'program' || key === 'revMode') return num('reverbType', 0) / 3;
      if (key === 'chipMode') return (Math.round(num('modelProfile', 1)) === 2 || Math.round(num('modelProfile', 1)) === 3) ? 1 : 0;
      return num('reverbBalance', 35) / 100;
    };
    const writeNorm = (key, val) => {
      const v = Math.max(0, Math.min(1, Number(val) || 0));
      if (key === 'program' || key === 'revMode') bridge.setParam?.('reverbType', Math.round(v * 3));
      else if (key === 'chipMode') bridge.setParam?.('modelProfile', v >= 0.5 ? 2 : 1);
      else if (key === 'level' || key === 'mix') bridge.setParam?.('reverbBalance', Math.round(v * 100));
    };
    return {
      getDescriptor: () => ({ algoId: b.algoId, name: b.name }),
      getSlotAlgoId: () => b.algoId,
      getParam: readNorm, setParam: writeNorm,
      getSlotParam: (_idx, key) => readNorm(key),
      setSlotParam: (_idx, key, val) => writeNorm(key, val),
      isBypassed: () => bypassed,
      muteSendBus: (_idx, muted) => toggleBypass(0, muted),
    };
  }

  const openFaceplate = () => {
    const b = getBay();
    if (!faceplate) faceplate = new FxFaceplateModal({ locale: getLocale() });
    faceplate.open(0, b.algoId, b.name, buildFaceplateBridge());
  };

  const toggleBypass = (_bayIdx, nextBypass) => {
    bypassed = Boolean(nextBypass);
    if (bypassed) { savedMix = num('reverbBalance', 35); bridge.setParam?.('reverbBalance', 0); }
    else bridge.setParam?.('reverbBalance', savedMix > 1 ? savedMix : 35);
    sync();
  };

  const openTopology = () => {
    if (!topoModal) {
      topoModal = new MultiBusFxRackModal({
        inputMode: 'single', enableSidechainConfig: false, locale: getLocale(),
        initialTopology: 0, initialSendTargets: [0, -1, -1, -1],
        getRackSlots: readSlots, onOpenFaceplate: openFaceplate,
        bridge: { setTopology: () => {}, setBusMute: (i, m) => toggleBypass(i, m) },
      });
    }
    topoModal.toggle();
  };

  function mount(hostEl) {
    if (!hostEl) return;
    panel = new FxRackChassisPanel(hostEl, {
      orientation: 'horizontal', slotCount: 1, collapsible: true, initialCollapsed: true,
      collapsedLabel: 'ROLAND MT-32 / CM-32L BOSS REVERB (MB87136)',
      inputMode: 'single', lockedSlots: true, showTopology: true, locale: getLocale(),
      getSlots: readSlots, onOpenTopology: openTopology, onOpenFaceplate: openFaceplate, onToggleBypass: toggleBypass,
      onMixChange: (_idx, mix01) => {
        bypassed = false;
        const raw = Math.round(Math.max(0, Math.min(1, mix01)) * 100);
        savedMix = raw; bridge.setParam?.('reverbBalance', raw);
      },
    });
  }

  function sync() { panel?.sync?.(); }

  return {
    mount, sync, openTopology,
    toggle: () => panel?.toggleCollapsed?.(),
    setLocale: (loc) => { panel?.setLocale?.(loc); faceplate?.setLocale?.(loc); topoModal?.setLocale?.(loc); },
    destroy: () => { faceplate?.destroy?.(); topoModal?.destroy?.(); panel?.destroy?.(); },
  };
}
