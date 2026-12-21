import { createLcdPanel } from '@abdsynths/shared/components';
import { LA50_PARAM_SPECS, mountLa50HeaderControls } from '@abdsynths/shared/components/synth-engines';
import { formatDisplayLines, formatKitValue, kitNormToRaw, kitSpecToNorm } from '@abdsynths/shared/components/unit-kit';
import { t } from '../i18n/index.js';

function resolveLcdSpec(paramId) {
  const id = String(paramId || '');
  const base = id.replace(/^(?:u|l)\./, '').replace(/^(?:p1|p2)\./, '');
  if (LA50_PARAM_SPECS[base]) return LA50_PARAM_SPECS[base];
  if (LA50_PARAM_SPECS[id]) return LA50_PARAM_SPECS[id];
  if (base === 'tvaEnv.t0' || base === 'tvaEnv.t4') return { min: 0, max: 100, defaultValue: 0, intStep: true };
  return null;
}

function buildLcdMenu(bridge) {
  const presets = bridge?.listFactoryPresets?.() || [];
  return [
    { label: 'TIMBRES', sub: presets.map((name, idx) => ({ label: name.slice(0, 18), type: 'action', paramId: `PRESET:${idx}` })) },
    { label: 'PARTIAL 1 TVF', sub: [{ label: 'CUTOFF', paramId: 'u.p1.tvfCutoff' }, { label: 'RESO', paramId: 'u.p1.tvfResonance' }, { label: 'ENV DEPTH', paramId: 'u.p1.tvfEnvDepth' }] },
    { label: 'PARTIAL 1 TVA', sub: [{ label: 'Attack', paramId: 'u.p1.tvaEnv.t0' }, { label: 'Release', paramId: 'u.p1.tvaEnv.t4' }, { label: 'Level', paramId: 'u.p1.tvaLevel' }] },
    { label: 'BOSS REVERB', sub: [{ label: 'Mode', paramId: 'reverbType' }, { label: 'Level', paramId: 'reverbBalance' }, { label: 'Volume', paramId: 'totalVolume' }] },
    { label: 'PANIC (ALL OFF)', type: 'action', paramId: 'PANIC' },
  ];
}

export function mountTopLcdBar(hostEl, bridge, callbacks = {}) {
  if (!hostEl) return null;
  const bar = document.createElement('div'); bar.className = 'mt32-top-lcd-bar';
  const leftSlot = document.createElement('div'); leftSlot.className = 'mt32-lcd-left';
  const lcdHost = document.createElement('div'); lcdHost.className = 'mt32-lcd-console'; lcdHost.setAttribute('aria-live', 'polite');
  const actionsStack = document.createElement('div'); actionsStack.className = 'mt32-lcd-actions-stack';
  const voicesSlot = document.createElement('div'); voicesSlot.className = 'mt32-lcd-voices';
  const centerGroup = document.createElement('div'); centerGroup.className = 'mt32-lcd-center';
  centerGroup.append(lcdHost, actionsStack, voicesSlot);
  const navGroup = document.createElement('div'); navGroup.className = 'mt32-lcd-ops';
  const hdrCtrls = mountLa50HeaderControls(navGroup, bridge, {});
  bar.append(leftSlot, centerGroup, navGroup);
  hostEl.appendChild(bar);

  const menuModel = buildLcdMenu(bridge);
  let lastCount = (bridge.listFactoryPresets?.() || []).length;
  const syncMenuPresets = () => {
    const cur = bridge.listFactoryPresets?.() || [];
    if (cur.length !== lastCount) {
      lastCount = cur.length;
      menuModel[0].sub = cur.map((name, idx) => ({ label: name.slice(0, 18), type: 'action', paramId: `PRESET:${idx}` }));
    }
  };
  let busState = null;
  const lcd = createLcdPanel(lcdHost, {
    menu: menuModel, lines: 2, widthChars: 18,
    idle: () => {
      if (busState && busState.kind !== 'idle') {
        const lines = formatDisplayLines(busState);
        return [String(lines.top || lines.mid || '').slice(0, 18), String(lines.bot || lines.mid || '').slice(0, 18)];
      }
      const cur = bridge.listFactoryPresets?.() || [];
      const idx = bridge.getPresetIndex?.() ?? 0;
      const total = Math.max(1, cur.length);
      return [`MT32 P${String(idx + 1).padStart(3, '0')}/${String(total).padStart(3, '0')}`, (bridge.getPresetName?.() || 'AcouPiano1').slice(0, 18)];
    },
    editValue: (item) => {
      const sp = resolveLcdSpec(item?.paramId);
      const val = bridge.getParam?.(item?.paramId) ?? sp?.defaultValue ?? 0;
      return sp ? formatKitValue(sp, val) : String(Math.round(val * 100) / 100);
    },
    hooks: {
      onEdit: (paramId, delta) => {
        const sp = resolveLcdSpec(paramId);
        if (!sp || !delta) return;
        const cur = bridge.getParam?.(paramId) ?? sp.defaultValue ?? 0;
        const next = sp.intStep
          ? Math.max(sp.min ?? 0, Math.min(sp.max ?? 127, Math.round(cur + delta)))
          : kitNormToRaw(sp, Math.max(0, Math.min(1, kitSpecToNorm(sp, cur) + delta * 0.02)));
        bridge.setParam?.(paramId, next);
        lcd.repaint?.();
      },
      onAction: (item) => {
        const pid = String(item?.paramId || item || '');
        if (pid === 'PANIC') bridge.allNotesOff?.();
        else if (pid.startsWith('PRESET:')) void bridge.loadFactoryPreset?.(Number(pid.split(':')[1]) || 0);
      },
    },
  });

  const stepPreset = (delta) => {
    const cur = bridge.listFactoryPresets?.() || [];
    if (!cur.length) return;
    void bridge.loadFactoryPreset?.(((bridge.getPresetIndex?.() ?? 0) + delta + cur.length) % cur.length);
    lcd.repaint?.();
  };
  const mkBtn = (label, ariaLabel, onClick) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'abd-engine-btn';
    b.textContent = label; b.setAttribute('aria-label', ariaLabel); b.addEventListener('click', onClick); return b;
  };
  const btnPrev = mkBtn('<', t('lcd.prev'), () => stepPreset(-1));
  const btnNext = mkBtn('>', t('lcd.next'), () => stepPreset(1));
  const btnInit = mkBtn(t('lcd.init'), t('navbar.initPatch'), () => callbacks.onAction?.('initPatch'));
  const btnUp = mkBtn(t('lcd.upper'), 'Partials 1-2', () => callbacks.onAction?.('toneUpper'));
  btnUp.setAttribute('aria-pressed', 'true');
  const btnLo = mkBtn(t('lcd.lower'), 'Partials 3-4', () => callbacks.onAction?.('toneLower'));
  btnLo.setAttribute('aria-pressed', 'false');
  const btnFx = mkBtn(t('lcd.fx'), 'Boss Reverb', () => callbacks.onAction?.('tabFx'));
  const btnSyx = mkBtn(t('lcd.syx'), 'SysEx', () => callbacks.onAction?.('sysexInspector'));
  const btnPanic = mkBtn(t('lcd.panic'), t('navbar.panic'), () => callbacks.onAction?.('panic'));
  const btnRnd = mkBtn(t('lcd.rnd'), t('navbar.randomize'), () => callbacks.onAction?.('randomize'));
  navGroup.append(btnPrev, btnNext, btnInit, btnUp, btnLo, btnFx, btnSyx, btnPanic, btnRnd);

  const unsubBus = callbacks.displayBus?.subscribe?.((st) => { busState = st; lcd.repaint?.(); }) || null;
  return {
    el: bar,
    mountTelemetry: ({ gateEl, compareBtn } = {}) => {
      if (gateEl) leftSlot.appendChild(gateEl);
      if (compareBtn) actionsStack.appendChild(compareBtn);
    },
    syncToneButtons: (tp) => {
      btnUp.setAttribute('aria-pressed', String(tp !== 'l'));
      btnLo.setAttribute('aria-pressed', String(tp === 'l'));
    },
    sync: () => { syncMenuPresets(); hdrCtrls?.sync?.(bridge.getState?.()); lcd.repaint?.(); },
    setLocale: () => { btnInit.textContent = t('lcd.init'); btnUp.textContent = t('lcd.upper'); btnLo.textContent = t('lcd.lower'); btnFx.textContent = t('lcd.fx'); },
    destroy: () => { unsubBus?.(); hdrCtrls?.destroy?.(); lcd?.destroy?.(); bar.remove(); },
  };
}
