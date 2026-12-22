import '@abdsynths/midi-keyb/keyboard.css';
import '@abdsynths/shared/styles';
import './styles/mt32-standalone.css';

import { createNoticeService, createStandaloneSynthShell, createThemeManager, getThemeFamily } from '@abdsynths/shared/components';
import { openHardwareMidiModal } from '@abdsynths/shared/components/BankManager/index.js';
import rolandMt32Contract from '@abdsynths/shared/contracts/roland_mt32.json';
import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import { createLa50EnginePanel } from '@abdsynths/shared/components/synth-engines';
import { createDisplayStateBus } from '@abdsynths/shared/components/unit-kit';
import { createMt32Bridge } from './bridge/mt32Bridge.js';
import { createMt32HardwareDiscovery } from './bridge/mt32HardwareDiscovery.js';
import { getLocale, initI18n, t } from './i18n/index.js';
import { buildMt32NavMenus, createNavRightHud } from './ui/navBarSetup.js';
import { mountTopLcdBar } from './ui/topLcdBar.js';
import { MT32_STANDALONE_UNIT_ID, createMt32BlockDrawer } from './ui/drawerSetup.js';
import { openMt32UnifiedBankModal } from './ui/bankSetup.js';
import { createMt32ToolsController } from './ui/mt32ToolsController.js';
import { createMt32FxRackController } from './ui/mt32FxRack.js';
import { createMt32ToolsModals } from './ui/toolsModals.js';
import { createMt32PatchHistory } from './ui/patchHistory.js';
import { attachMt32FileDrop, createMt32SettingsController } from './ui/settingsWiring.js';
import { mountStandaloneKeyboard } from './ui/keyboardMount.js';
import { prepareNativeWorkspace } from './ui/workspaceFlow.js';
import { createMt32MenuActionHandler } from './ui/menuActions.js';
import { createMt32CompareController } from './ui/mt32Randomize.js';
import { bindMt32StandaloneSubscriptions } from './ui/standaloneSubscriptions.js';

export async function mountStandaloneMt32(rootEl, options = {}) {
  const bridge = options.bridge || createMt32Bridge({ autoStart: false });
  let locale = initI18n(options.locale || getLocale());
  const storageDriver = createWorkspaceStorageDriver({});
  const workspaceGate = await prepareNativeWorkspace({ bridge, storageDriver, locale, synthName: 'ABDRMT32' });
  if (bridge.isNative && workspaceGate?.configured !== true) return null;

  const themeMgr = createThemeManager({ defaultFamily: 'mt32', familyStorageKey: 'abdrmt32.themeFamily', schemeStorageKey: 'abdrmt32.polarity' });
  let polarity = options.initialPolarity || 'dark';
  if (typeof localStorage !== 'undefined' && !localStorage.getItem('abdrmt32.polarity')) themeMgr.setScheme(polarity);
  else polarity = themeMgr.getRenderedScheme();
  let activeFamily = themeMgr.getFamily();

  const displayBus = createDisplayStateBus({ idleTitle: bridge.getPresetName?.() || 'AcouPiano1' });
  const compareCtrl = createMt32CompareController(bridge, displayBus);
  let panel = null; let shell = null; let kbd = null; let topLcd = null; let compareBtn = null; let hardwareReady = false;
  const blockDrawer = createMt32BlockDrawer(bridge, () => locale, () => panel?.syncFromBridge());
  const toolsModals = createMt32ToolsController(bridge, () => locale);
  const fxRack = createMt32FxRackController(bridge, () => locale);
  const hwDiscovery = createMt32HardwareDiscovery(bridge); const tools = createMt32ToolsModals(bridge);
  const settings = createMt32SettingsController(bridge, {
    getLocale: () => locale, getPolarity: () => polarity, getFamily: () => activeFamily,
    onLocaleChange: setLocaleAll,
    onSchemeChange: (sch) => applyThemeFamilyAndPolarity(activeFamily, sch),
    onThemeFamilyChange: (fam) => applyThemeFamilyAndPolarity(fam, polarity),
  });
  let patchHistory = null;
  const hud = createNavRightHud(polarity, locale, {
    onUndo: () => patchHistory?.undo(), onRedo: () => patchHistory?.redo(),
    onInitAudio: () => { void bridge.initAudio(); }, onOpenAudioMidi: () => { void settings.open(); },
    onRouteMode: (mode) => { bridge.setRouteMode(mode); hud.setRouteMode(mode); },
    onScanHardware: () => {
      void openHardwareMidiModal({ contracts: [rolandMt32Contract], locale, onStatusChange: (st) => { hardwareReady = Boolean(st?.connected); hud.setHardwareStatus({ connected: hardwareReady, portName: st?.deviceName || '' }); shell?.navBar?.setMenus?.(buildMt32NavMenus({ bulkEnabled: hardwareReady })); } });
      void hwDiscovery.scan();
    },
    onToggleTheme: () => applyThemeFamilyAndPolarity(activeFamily, polarity === 'dark' ? 'light' : 'dark'),
    onToggleLocale: () => setLocaleAll(locale === 'es' ? 'en' : 'es'),
  });
  patchHistory = createMt32PatchHistory(bridge, {
    onRestored: () => { panel?.syncFromBridge(); topLcd?.sync(); toolsModals.startMidiLearn?.(); blockDrawer.sync(); },
    onStatus: (st) => hud.setHistoryStatus(st),
  });

  function applyThemeFamilyAndPolarity(nextFam, nextPol) {
    if (nextFam) themeMgr.setFamily(nextFam);
    if (nextPol === 'light' || nextPol === 'dark') themeMgr.setScheme(nextPol);
    activeFamily = themeMgr.getFamily(); polarity = themeMgr.getRenderedScheme();
    const id = themeMgr.apply(polarity);
    if (shell) { shell.themeFamily = activeFamily; shell.applyTheme(id); }
    hud.setPolarity(polarity);
    shell?.navBar?.setActiveValues?.({ ...(shell.navBar.options.activeValues || {}), setThemeFamily: activeFamily, switchLocale: locale });
  }

  function setLocaleAll(nextLoc) {
    locale = initI18n(nextLoc);
    hud.setLocale(locale); panel?.setLocale(locale); topLcd?.setLocale(locale); blockDrawer.setLocale(locale); kbd?.setLocale?.(locale); toolsModals.setLocale?.(locale); fxRack.setLocale?.(locale);
    if (compareBtn) compareBtn.textContent = t('navbar.compare');
    if (shell?.navBar) {
      shell.navBar.setLocale(locale); shell.navBar.setMenus(buildMt32NavMenus({ bulkEnabled: hardwareReady }));
      shell.navBar.setActiveValues?.({ ...(shell.navBar.options.activeValues || {}), setThemeFamily: activeFamily, switchLocale: locale });
    }
  }

  const handleMenuAction = createMt32MenuActionHandler({
    bridge, getPanel: () => panel, getTopLcd: () => topLcd, getCompareBtn: () => compareBtn, compareCtrl,
    getActiveFamily: () => activeFamily, getPolarity: () => polarity, getLocale: () => locale,
    applyThemeFamilyAndPolarity, setLocaleAll, hwDiscovery, tools, toolsModals, fxRack, settings, patchHistory,
    openUnifiedBankModal: openMt32UnifiedBankModal,
  });

  const BRAND = { title: 'ABDRMT32', subtitle: 'ROLAND MT-32 / CM-32L LINEAR ARITHMETIC' };
  const initFm = getThemeFamily(activeFamily) || getThemeFamily('mt32');
  shell = createStandaloneSynthShell(rootEl, {
    unitId: MT32_STANDALONE_UNIT_ID, themeFamily: activeFamily,
    initialTheme: polarity === 'light' ? initFm.lightId : initFm.darkId, initialPolarity: polarity, viewMode: 'unified',
    navBar: {
      brand: BRAND, brandPosition: 'tabs', locale, menus: buildMt32NavMenus(), rightSlot: hud.el, enableGlobalShortcuts: true,
      activeValues: { setThemeFamily: activeFamily, switchLocale: locale },
      aboutDialog: { appName: t('navbar.aboutTitle'), subtitle: t('navbar.aboutSubtitle'), version: '0.1.0', repo: 'ajabadia/ABDRMT32', imageSrc: './assets/models/roland-cm32.webp' },
      onAction: handleMenuAction,
    },
    onThemeChange: (id, pol) => { document.body?.setAttribute('data-theme', id); hud.setPolarity(pol); },
  });
  applyThemeFamilyAndPolarity(activeFamily, polarity);
  shell.bodyEl.classList.add('mt32-body', 'abd-theme-bg', 'abd-theme-bg--metallic');
  topLcd = mountTopLcdBar(shell.topStripEl, bridge, { onAction: handleMenuAction, displayBus });
  const notices = createNoticeService({ host: shell.topStripEl, t });
  const cleanupDrop = attachMt32FileDrop(shell.bodyEl, bridge, notices);
  panel = createLa50EnginePanel(shell.bodyEl, bridge, {
    engineTypeId: 'cm32_synth', unitId: MT32_STANDALONE_UNIT_ID, brand: BRAND, locale,
    showHeaderBar: false, showTabBar: false, externalTelemetry: true, displayBus,
    onOpenDrawer: (spec, api, inst) => blockDrawer.openBlock(spec, api, inst),
  });
  compareBtn = document.createElement('button');
  compareBtn.type = 'button'; compareBtn.className = 'abd-engine-btn'; compareBtn.dataset.el = 'compare-btn';
  compareBtn.setAttribute('aria-pressed', 'false'); compareBtn.textContent = t('navbar.compare');
  compareBtn.addEventListener('click', () => compareCtrl.toggle(compareBtn));
  topLcd?.mountTelemetry({ gateEl: panel?.gatePill?.pillEl, compareBtn });
  const te = panel?.el?.querySelector('[role="tablist"]');
  if (panel?.voiceLedsApi?.el && te) { panel.voiceLedsApi.el.style.marginLeft = 'auto'; te.appendChild(panel.voiceLedsApi.el); }
  topLcd?.sync();
  const fxHost = document.createElement('div'); fxHost.id = 'mt32-fx-rack-host';
  shell.keyboardEl?.parentElement?.insertBefore(fxHost, shell.keyboardEl);
  fxRack.mount(fxHost);
  const unsubFx = bridge.onStateChange?.(() => fxRack.sync());
  kbd = mountStandaloneKeyboard(shell.keyboardEl, bridge, { locale, onNoteInput: (n, on) => toolsModals.handleKeyboardNote?.(n, on) });
  const cleanupSubscriptions = bindMt32StandaloneSubscriptions({ bridge, hud, topLcd, getPanel: () => panel, blockDrawer, hwDiscovery, onHardwareChange: (ok) => { hardwareReady = Boolean(ok); shell?.navBar?.setMenus?.(buildMt32NavMenus({ bulkEnabled: hardwareReady })); } });
  shell.registerCleanup(() => {
    unsubFx?.(); cleanupDrop(); cleanupSubscriptions(); topLcd?.destroy?.(); notices.destroy(); blockDrawer.destroy(); toolsModals.destroy(); fxRack.destroy(); tools.destroy();
    hwDiscovery.destroy(); patchHistory?.destroy(); settings.destroy(); panel?.destroy?.(); kbd?.destroy?.(); hud.destroy(); themeMgr.destroy(); displayBus.destroy();
    if (!options.bridge) bridge.destroy?.();
  });
  document.body?.classList.add('is-ready');
  return { shell, panel, bridge, kbd, topLcd, blockDrawer, settings, destroy: () => shell.destroy() };
}

if (typeof document !== 'undefined' && document.getElementById('app')) void mountStandaloneMt32(document.getElementById('app'));
