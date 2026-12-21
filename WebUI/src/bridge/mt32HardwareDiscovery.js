export function createMt32HardwareDiscovery(bridge) {
  const listeners = new Set();
  let status = { connected: false, portName: '', outPortIndex: -1 };

  const emit = () => listeners.forEach((cb) => cb({ ...status }));

  async function scan() {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      status = { connected: false, portName: '', outPortIndex: -1 };
      emit();
      return status;
    }
    try {
      const access = await navigator.requestMIDIAccess({ sysex: true });
      let found = null;
      let idx = 0;
      for (const port of access.outputs.values()) {
        if (/mt-?32|cm-?32|lapc|roland/i.test(port.name || '')) {
          found = { port, idx };
          break;
        }
        idx += 1;
      }
      if (found) {
        bridge.setExternalMidiOut?.(found.port);
        status = { connected: true, portName: found.port.name || 'Roland MT-32', outPortIndex: found.idx + 1 };
      } else {
        status = { connected: false, portName: '', outPortIndex: -1 };
      }
    } catch {
      status = { connected: false, portName: '', outPortIndex: -1 };
    }
    emit();
    return status;
  }

  function requestTimbreDump() {
    const dev = bridge.getHardwareDeviceId?.() ?? 0x10;
    const sum = (0x04 + 0x00 + 0x00 + 0x00 + 0x01 + 0x76) & 0x7f;
    const cs = (128 - sum) & 0x7f;
    bridge.sendExternalMidi?.(new Uint8Array([0xf0, 0x41, dev, 0x16, 0x11, 0x04, 0x00, 0x00, 0x00, 0x01, 0x76, cs, 0xf7]));
  }

  return {
    scan,
    requestTimbreDump,
    getStatus: () => ({ ...status }),
    onStatus: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    destroy: () => listeners.clear(),
  };
}
