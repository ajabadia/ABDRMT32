import { openHardwareMidiModal, openWorkspaceBackupModal } from '@abdsynths/shared/components/BankManager/index.js';
import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import { applyWorkspaceBackup, createWorkspaceBackup, inspectBackupRestorePlan } from '@abdsynths/bank-manager-workspace';
import rolandMt32Contract from '@abdsynths/shared/contracts/roland_mt32.json';
import { triggerD50SyxDownload } from '@abdsynths/shared/components/synth-engines';
import { MT32_CATALOG, MT32_SCOPE_MODELS } from './mt32BankData.js';
import { randomizeMt32Patch } from './mt32Randomize.js';

export function createMt32MenuActionHandler(ctx) {
  const {
    bridge, getPanel, getTopLcd, getCompareBtn, compareCtrl,
    getActiveFamily, getPolarity, getLocale, applyThemeFamilyAndPolarity,
    setLocaleAll, hwDiscovery, tools, toolsModals, fxRack, settings,
    patchHistory, openUnifiedBankModal,
  } = ctx;

  function triggerSyxFileImport() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.syx,.mid';
    inp.addEventListener('change', async () => {
      const file = inp.files?.[0];
      if (!file) return;
      await bridge.importSyxBuffer?.(new Uint8Array(await file.arrayBuffer()));
    });
    inp.click();
  }

  return function handleMenuAction(action, value) {
    const panel = getPanel();
    const topLcd = getTopLcd();
    if (action === 'undo') patchHistory?.undo();
    else if (action === 'redo') patchHistory?.redo();
    else if (action === 'initPatch' || action === 'factoryReset') void bridge.loadFactoryPreset(0);
    else if (action === 'panic') bridge.allNotesOff();
    else if (action === 'compare') compareCtrl?.toggle(getCompareBtn?.());
    else if (action === 'randomize') randomizeMt32Patch(bridge, panel?.displayBus);
    else if (action === 'toneUpper') { panel?.setActiveTone?.('u'); topLcd?.syncToneButtons?.('u'); }
    else if (action === 'toneLower') { panel?.setActiveTone?.('l'); topLcd?.syncToneButtons?.('l'); }
    else if (action === 'tabFx') fxRack?.toggle?.();
    else if (action === 'tabVector') panel?.switchTab?.('vector');
    else if (action === 'importSyx') triggerSyxFileImport();
    else if (action === 'exportSyx') triggerD50SyxDownload(bridge, 'cm32_synth');
    else if (action === 'scanHardware') {
      void openHardwareMidiModal({ contracts: [rolandMt32Contract], locale: getLocale() });
      void hwDiscovery.scan();
    }
    else if (action === 'sendBulkDump') {
      bridge.sendMt32TimbreDumpSysEx?.();
      void openHardwareMidiModal({ contracts: [rolandMt32Contract], locale: getLocale() });
    }
    else if (action === 'fetchBulkDump') {
      hwDiscovery.requestTimbreDump?.();
      void openHardwareMidiModal({ contracts: [rolandMt32Contract], locale: getLocale() });
    }
    else if (action === 'sendMt32Dt1') { bridge.sendMt32TimbreDumpSysEx?.(); tools.openSysExInspector(); }
    else if (action === 'requestMt32Rq1') { hwDiscovery.requestTimbreDump?.(); tools.openSysExInspector(); }
    else if (action === 'diagnosticProbe') tools.openDiagnosticProbe();
    else if (action === 'sysexInspector') tools.openSysExInspector();
    else if (action === 'perfDeck') tools.openPerfDeck();
    else if (action === 'audioMidiSettings') void settings.open();
    else if (action === 'togglePolarity') applyThemeFamilyAndPolarity(getActiveFamily(), getPolarity() === 'dark' ? 'light' : 'dark');
    else if (action === 'setThemeFamily' && value) applyThemeFamilyAndPolarity(value, getPolarity());
    else if (action === 'switchLocale' && value) setLocaleAll(value);
    else if (action === 'toggleKeyboard') document.querySelector('#piano-keyboard .kbd-collapse-btn')?.click();
    else if (action === 'openUnifiedBankManager' || action === 'tabPresets') openUnifiedBankModal({ bridge, locale: getLocale() });
    else if (action === 'openWorkspaceBackup') {
      const driver = createWorkspaceStorageDriver({});
      openWorkspaceBackupModal({
        banks: [], scopeModels: MT32_SCOPE_MODELS, models: MT32_CATALOG, locale: getLocale(),
        onCreateBackup: ({ selectedModels }) => createWorkspaceBackup({ driver, scopeModels: MT32_SCOPE_MODELS, selectedModels }),
        onInspectBackupPlan: (backupBytes) => inspectBackupRestorePlan({ driver, backupBytes, scopeModels: MT32_SCOPE_MODELS }),
        onApplyBackup: ({ backupBytes, selectedRelPaths, conflictStrategy }) => applyWorkspaceBackup({ driver, backupBytes, selectedRelPaths, conflictStrategy, scopeModels: MT32_SCOPE_MODELS }),
      });
    }
    else if (action === 'openArpeggiator') toolsModals.openArpeggiator();
    else if (action === 'openChordMemory') toolsModals.openChordMemory?.();
    else if (action === 'openPianoRoll') toolsModals.openPianoRoll();
    else if (action === 'openMpcPads') toolsModals.openMpcPads();
    else if (action === 'openMidiEffects') toolsModals.openMidiEffects?.('chase');
    else if (action === 'openMidiLearn') toolsModals.openMidiLearn?.();
    else if (action === 'openMidiMonitor') toolsModals.openMidiMonitor?.();
    else if (action === 'openFxTopology') fxRack?.openTopology?.();
  };
}
