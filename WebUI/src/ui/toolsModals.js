import { t } from '../i18n/index.js';

export function createMt32ToolsModals(bridge) {
  let dlg = null;

  const ensureDialog = (title) => {
    dlg?.remove();
    dlg = document.createElement('dialog');
    dlg.className = 'abd-modal abd-kit-surface--framed';
    dlg.innerHTML = `<div class="abd-modal__head"><strong>${title}</strong><button type="button" class="abd-engine-btn" data-close>${t('modals.close')}</button></div><div class="abd-modal__body" data-body></div>`;
    dlg.querySelector('[data-close]')?.addEventListener('click', () => dlg?.close());
    document.body.appendChild(dlg);
    return dlg.querySelector('[data-body]');
  };

  return {
    openDiagnosticProbe: () => {
      const body = ensureDialog(t('modals.probeTitle'));
      body.textContent = 'LA32 Diagnostic Probe ready (48 kHz / RT-Safe).';
      dlg.showModal?.();
    },
    openSysExInspector: () => {
      const body = ensureDialog(t('modals.sysexTitle'));
      const log = bridge.getSysExLog?.() || [];
      body.innerHTML = `<pre>${log.length ? log.map((e) => `[${e.dir}] (${e.len}B) ${e.hex}`).join('\n') : 'No MT-32 DT1 SysEx frames yet.'}</pre>`;
      dlg.showModal?.();
    },
    openPerfDeck: () => {
      const body = ensureDialog('ABDRMT32 — Performance Deck');
      body.textContent = `Timbre: ${bridge.getPresetName?.() || 'AcouPiano1'} · Profile: CM-32L v1.02`;
      dlg.showModal?.();
    },
    destroy: () => { dlg?.remove(); dlg = null; },
  };
}
