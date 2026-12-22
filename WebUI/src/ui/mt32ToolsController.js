import '@abdsynths/shared/components/Arpeggiator/styles/groove-arpeggiator-modal.css';
import '@abdsynths/shared/components/MidiFaceplates/styles/midi-faceplates.css';
import '@abdsynths/shared/assets/styles/components/mpc-pad-matrix.css';
import '@abdsynths/shared/assets/styles/components/mpc-pad-modal.css';
import {
  GrooveArpeggiatorModal, MidiFaceplateModal, MidiMonitorModal, PianoRollModal,
  createStandaloneArpRunner, createStandaloneMidiFxChain,
} from '@abdsynths/shared/components';
import { MpcPadModal } from '@abdsynths/shared/components/Pads/MpcPadModal.js';
import { createStandaloneMidiLearn } from '@abdsynths/shared/components/midiLearn.js';
import { PARAMETERS_SPEC } from '../contracts/registry.gen.js';
import { toEngineKey } from '../bridge/mt32ParamKeys.js';
import { createMt32ChordController } from './mt32ChordModal.js';

const MT32_ARP_RATES = ['1/2', '1/4', '1/8 D', '1/8', '1/8 S', '1/8 T', '1/16', '1/16 S', '1/16 T', '1/32']
  .map((id) => ({ id, label: id, stepsPerBeat: id.startsWith('1/32') ? 8 : id.startsWith('1/16') ? 4 : id.startsWith('1/8') ? 2 : 1 }));

export function createMt32ToolsController(bridge, getLocale) {
  let arpModal = null; let pr = null; let padModal = null; let midiModal = null; let midiMon = null;
  const bpm = 120;
  const chordCtrl = createMt32ChordController(bridge, getLocale);
  const midiFx = createStandaloneMidiFxChain({
    partCount: 1, bpm,
    emitNoteOn: (_p, n, v) => bridge.noteOn?.(n, v),
    emitNoteOff: (_p, n) => bridge.noteOff?.(n),
    isNativeChasePart: () => false,
  });
  const midiModalBridge = midiFx.createModalBridge(0);
  const midiLearn = createStandaloneMidiLearn(bridge, {
    parameters: PARAMETERS_SPEC.parameters, synthName: 'ABDRMT32', storagePrefix: 'abdrmt32.midiLearn.',
    bridgeKeyFor: (spec) => toEngineKey(spec?.id), getLocale,
  });
  const unsubBridge = bridge.onStateChange?.(() => midiModal?.sync?.()) || null;
  const fxBridge = { ...bridge, noteOn: (n, v) => midiFx.noteOn(0, n, v), noteOff: (n) => midiFx.noteOff(0, n) };
  const arpEngine = createStandaloneArpRunner(fxBridge, { bpm });
  let timer = null;
  const seqState = { bars: 1, ppq: 96, mode: 'chromatic', notes: [] };

  function stopPlayback() {
    if (timer) { clearInterval(timer); timer = null; }
    pr?.setPlaying?.(false);
    bridge.allNotesOff?.();
  }

  function startPlayback(seq) {
    stopPlayback();
    const notes = Array.isArray(seq?.notes) ? seq.notes : [];
    if (!notes.length) return;
    const ppq = seq.ppq || 96;
    const totalTicks = Math.max(ppq * 4, (seq.bars || 1) * ppq * 4);
    const msPerTick = 60000 / (bpm * ppq);
    let tick = 0;
    const activeOff = new Map();
    pr?.setPlaying?.(true);
    timer = setInterval(() => {
      const next = tick + 4;
      for (const [n, offTick] of activeOff.entries()) {
        if (tick >= offTick) { fxBridge.noteOff(n); activeOff.delete(n); }
      }
      for (const n of notes) {
        if (n.startTick >= tick && n.startTick < next) {
          fxBridge.noteOn(n.midiNote, (n.velocity || 100) / 127);
          activeOff.set(n.midiNote, n.startTick + n.durationTicks);
        }
      }
      tick = next >= totalTicks ? 0 : next;
      pr?.setPlayhead?.(tick);
    }, Math.max(8, Math.round(msPerTick * 4)));
  }

  function openArpeggiator() {
    if (!arpModal) {
      arpModal = new GrooveArpeggiatorModal({
        partIndex: 0, locale: getLocale(), stepCount: 32, maxOctaves: 3, swingMin: 50, swingMax: 100, rates: MT32_ARP_RATES,
        initialState: { enabled: false, motif: 0, octaves: 1, rate: '1/16', gate: 50, swing: 50 },
        onParamChange: (k, v) => arpEngine.setParam(k, v),
        onStepChange: (i, st) => arpEngine.setStep(i, st),
      });
    }
    arpModal.open?.();
  }

  function openPianoRoll() {
    if (!pr) {
      pr = new PianoRollModal({
        title: 'ABDRMT32 — Piano Roll', locale: getLocale(),
        bars: seqState.bars, ppq: seqState.ppq, mode: 'chromatic', notes: seqState.notes,
        onAuditionNote: (note, down) => (down ? fxBridge.noteOn(note, 0.85) : fxBridge.noteOff(note)),
        onPlay: (seq) => startPlayback(seq),
        onStop: () => stopPlayback(),
        onClose: () => { stopPlayback(); const cur = pr?.getSequence?.(); if (cur) Object.assign(seqState, cur); },
      });
    }
    pr.open?.();
  }

  function openMpcPads() {
    if (!padModal) {
      padModal = new MpcPadModal({
        partIndex: 0, locale: getLocale(), bpm, allowedModes: ['chromatic', 'chords', '16_levels'],
        onPadTrigger: (_part, _idx, note, vel) => fxBridge.noteOn(note, Math.max(0.01, Math.min(1, (vel ?? 100) / 127))),
        onPadRelease: (_part, _idx, note) => fxBridge.noteOff(note),
      });
    }
    padModal.syncPart(0, { kind: 'chromatic', name: bridge.getPresetName?.() || 'MT-32 Timbre', drumKitPads: [] });
    padModal.open(0);
  }

  function openMidiEffects(algoId = 'chase') {
    if (!midiModal) {
      midiModal = new MidiFaceplateModal({
        partIndex: 0, partCount: 1, mode: 'fx_rack', algoId, locale: getLocale(), bridge: midiModalBridge,
      });
    }
    midiModal.toggle(0, algoId, midiModalBridge);
  }

  function openMidiMonitor() {
    if (!midiMon) {
      midiMon = new MidiMonitorModal({ id: 'mt32-midi-monitor', title: 'ABDRMT32 — MIDI Monitor', locale: getLocale() });
      midiMon.wrapBridge(bridge, { dir: 'int', source: 'ABDRMT32' });
    }
    midiMon.toggle();
  }

  return {
    openArpeggiator, openChordMemory: () => chordCtrl.open(), openMidiEffects, openMidiLearn: () => midiLearn.toggleDrawer(), startMidiLearn: () => midiLearn.start(), handleMidiBytes: (d, p) => midiLearn.handleMidiBytes(d, p), openMidiMonitor, openPianoRoll, openMpcPads,
    recordChordNote: (n, on) => chordCtrl.recordNote(n, on),
    handleKeyboardNote: (n, on, vel = 0.85) => {
      chordCtrl.recordNote(n, on);
      if (arpEngine.handleNote(n, on)) return true;
      if (on) midiFx.noteOn(0, n, vel);
      else midiFx.noteOff(0, n);
      return true;
    },
    setLocale: (loc) => { chordCtrl.setLocale(loc); padModal?.setLocale?.(loc); midiMon?.setLocale?.(loc); },
    destroy() {
      unsubBridge?.(); stopPlayback(); midiFx.destroy(); arpEngine.destroy();
      chordCtrl.destroy(); arpModal?.destroy?.(); pr?.destroy?.(); padModal?.destroy?.(); midiModal?.destroy?.(); midiMon?.destroy?.(); midiLearn.destroy();
    },
  };
}
