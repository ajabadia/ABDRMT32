import '@abdsynths/midi-keyb/keyboard.css';
import { createKeyboard } from '@abdsynths/midi-keyb';
import '@abdsynths/shared/styles';
import './styles/mt32-standalone.css';

import { mountStandaloneSynthApp } from '@abdsynths/shared/standalone-host';
import { createLa50EnginePanel } from '@abdsynths/shared/components/SynthEngines/LinearArithmetic/La50EnginePanel.js';
import rolandMt32Contract from '@abdsynths/shared/contracts/roland_mt32.json';
import manifest from '../../synth.manifest.json';
import { PARAMETERS_SPEC } from './contracts/registry.gen.js';
import { createMt32Bridge } from './bridge/mt32Bridge.js';
import * as i18n from './i18n/index.js';
import { createMt32FxRackController } from './ui/mt32FxRack.js';

export function mountStandaloneMt32(rootEl, options = {}) {
  return mountStandaloneSynthApp(rootEl, {
    manifest,
    createBridge: () => createMt32Bridge({ autoStart: false }),
    createPanel: (el, br, opts) => createLa50EnginePanel(el, br, { ...opts, engineTypeId: 'cm32_synth' }),
    createFxRack: createMt32FxRackController,
    openBankModal: (opts) => import('./ui/bankSetup.js').then((m) => m.openMt32UnifiedBankModal(opts)),
    hardwareContract: rolandMt32Contract,
    parameters: PARAMETERS_SPEC.parameters,
    i18n,
    maxVoices: 32,
    aboutRepo: 'ajabadia/ABDRMT32',
    aboutVersion: '0.1.0',
    aboutImageSrc: './assets/models/roland-cm32.webp',
    keyboardSpecs: {
      createKeyboardFn: (opts) => createKeyboard(opts),
      tuneSpec: { key: 'u.p1.pitch.fine', label: 'Fine', labelEs: 'Afin.', min: -50, max: 50, defaultValue: 0, bipolar: true },
      panSpec: { key: 'u.common.pan', label: 'Pan', labelEs: 'Pan', min: -7, max: 7, defaultValue: 0, bipolar: true },
      volumeSpec: { key: 'u.common.level', label: 'Level', labelEs: 'Volumen', min: 0, max: 100, defaultValue: 80 },
    },
    randomizeParams: [
      { key: 'u.p1.tvf.cutoff', min: 15, max: 100, step: 1 },
      { key: 'u.p1.tvf.resonance', min: 0, max: 25, step: 1 },
      { key: 'reverb.level', min: 0, max: 7, step: 1 },
    ],
    extraActions: (action, _value, { panel }) => {
      if (action === 'toneUpper') { panel?.setActiveTone?.('u'); return true; }
      if (action === 'toneLower') { panel?.setActiveTone?.('l'); return true; }
      if (action === 'tabVector') { panel?.switchTab?.('vector'); return true; }
      return false;
    },
    options,
  });
}

if (typeof document !== 'undefined' && document.getElementById('app')) void mountStandaloneMt32(document.getElementById('app'));
