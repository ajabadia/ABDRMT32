import { ChordModal, DEFAULT_CHORD_STATE, intervalsForChord } from '@abdsynths/shared/components';

export function createMt32ChordController(bridge, getLocale) {
  let modal = null;
  let state = {
    ...DEFAULT_CHORD_STATE,
    intervals: intervalsForChord(DEFAULT_CHORD_STATE.rootKey, DEFAULT_CHORD_STATE.chordType),
  };

  function open() {
    if (!modal) {
      modal = new ChordModal({
        locale: getLocale(),
        initialState: state,
        onStateChange: (next) => {
          state = next;
          bridge.setChordConfig?.(next);
        },
        onPreviewChord: (notes, down) => {
          notes.forEach((n) => (down ? bridge.noteOn?.(n, 0.85) : bridge.noteOff?.(n)));
        },
      });
    }
    modal.setLocale?.(getLocale());
    modal.open?.();
  }

  function recordNote(midiNote, isDown) {
    if (isDown && modal?.isLearnActive?.()) modal.recordLearnNote?.(midiNote);
  }

  return {
    open,
    recordNote,
    setLocale: (loc) => modal?.setLocale?.(loc),
    destroy: () => { modal?.destroy?.(); modal = null; },
  };
}
