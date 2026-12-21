import { ensureWorkspaceGate } from '@abdsynths/shared/components/BankManager/index.js';

export async function bootstrapAndRefreshWorkspace(bridge) {
  if (!bridge?.isNative) return;
  await bridge.rpc?.('bootstrapWorkspace', {}).catch(() => {});
  await bridge.refreshNativePresets?.().catch(() => {});
}

export async function prepareNativeWorkspace({ bridge, storageDriver, locale, synthName = 'ABDRMT32' }) {
  if (!bridge?.isNative) return { configured: true };
  let cfg = await storageDriver.getConfig?.().catch(() => null);
  if (cfg?.configured === true && cfg?.banksRootDir && cfg?.exists !== false) {
    await bootstrapAndRefreshWorkspace(bridge);
    return cfg;
  }
  const gate = await ensureWorkspaceGate({ storageDriver, locale, synthName });
  if (gate?.configured === true) await bootstrapAndRefreshWorkspace(bridge);
  return gate;
}
