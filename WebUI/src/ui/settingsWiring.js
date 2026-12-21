import { createGlobalSettingsModal } from '@abdsynths/shared/components';
import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import { t } from '../i18n/index.js';

export function attachMt32FileDrop(targetEl, bridge, notices) {
  if (!targetEl) return () => {};
  const onOver = (e) => { e.preventDefault(); };
  const onDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const ok = (await bridge.importSyxBuffer?.(buf))?.length > 0;
    notices?.show?.(ok ? t('modals.dropOk') : t('modals.dropErr'), ok ? 'info' : 'error');
  };
  targetEl.addEventListener('dragover', onOver);
  targetEl.addEventListener('drop', onDrop);
  return () => { targetEl.removeEventListener('dragover', onOver); targetEl.removeEventListener('drop', onDrop); };
}

export function createMt32SettingsController(bridge, hooks = {}) {
  const storageDriver = createWorkspaceStorageDriver({});
  const modal = createGlobalSettingsModal({
    id: 'mt32-settings-modal',
    initialState: {
      locale: hooks.getLocale?.() || 'es',
      colorScheme: hooks.getPolarity?.() || 'dark',
      themeFamily: hooks.getFamily?.() || 'mt32',
    },
    isNative: () => Boolean(bridge.isNative),
    sections: { workingDir: false, banksRoot: true },
    getBanksRootDir: () => storageDriver.getConfig?.(),
    pickBanksRootDir: async () => {
      const res = await storageDriver.pickBanksRootDir?.();
      if (res?.configured && res?.banksRootDir && res?.exists !== false) {
        await bridge.rpc?.('bootstrapWorkspace', {}).catch(() => {});
        await bridge.refreshNativePresets?.().catch(() => {});
      }
      return res;
    },
    getSampleRate: () => 48000,
    getAudioConfig: () => ({ isStandalone: Boolean(bridge.isNative), audioDevices: [], currentAudioDevice: 0, sampleRates: [44100, 48000], currentSampleRate: 48000, bufferSizes: [128, 256, 512], currentBufferSize: 128 }),
    getMidiDevices: () => ({ isStandalone: true, inputs: [], outputs: [] }),
    onLocaleChange: (loc) => hooks.onLocaleChange?.(loc),
    onSchemeChange: (sch) => hooks.onSchemeChange?.(sch),
    onThemeFamilyChange: (fam) => hooks.onThemeFamilyChange?.(fam),
  });
  return {
    open: async () => modal.open?.(),
    destroy: () => modal.destroy?.(),
  };
}
