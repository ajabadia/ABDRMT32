export function createMt32PatchHistory(bridge, { onRestored, onStatus } = {}) {
  const undoStack = [];
  const redoStack = [];
  let lastSnap = bridge.getStateJson?.() || '';
  let restoring = false;

  const emitStatus = () => onStatus?.({ canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
  const unsub = bridge.onStateChange?.(() => {
    if (restoring) return;
    const cur = bridge.getStateJson?.() || '';
    if (cur && cur !== lastSnap) {
      if (lastSnap) undoStack.push(lastSnap);
      if (undoStack.length > 40) undoStack.shift();
      redoStack.length = 0;
      lastSnap = cur;
      emitStatus();
    }
  });

  const applySnap = async (snap) => {
    if (!snap) return;
    restoring = true;
    try {
      await bridge.setStateJson?.(snap);
      lastSnap = snap;
      onRestored?.();
    } finally {
      restoring = false;
      emitStatus();
    }
  };

  return {
    undo: () => {
      if (!undoStack.length) return;
      const prev = undoStack.pop();
      if (lastSnap) redoStack.push(lastSnap);
      void applySnap(prev);
    },
    redo: () => {
      if (!redoStack.length) return;
      const next = redoStack.pop();
      if (lastSnap) undoStack.push(lastSnap);
      void applySnap(next);
    },
    destroy: () => { unsub?.(); undoStack.length = 0; redoStack.length = 0; },
  };
}
