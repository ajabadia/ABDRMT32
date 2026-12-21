export function createMt32MidiRouter({ onMidi, onSysEx } = {}) {
  let routeMode = 'int';
  let targetMidiChannel = 1;
  let hardwareDeviceId = 0x10;
  let midiOutPort = null;
  const sysexLog = [];

  const pushSysEx = (dir, bytes, label = '') => {
    const arr = Array.from(bytes || []);
    const hex = arr.slice(0, 24).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
    const entry = { ts: Date.now(), dir, len: arr.length, hex: arr.length > 24 ? `${hex} ...` : hex, label };
    sysexLog.push(entry);
    if (sysexLog.length > 64) sysexLog.shift();
    onSysEx?.(entry, sysexLog.slice());
  };

  const sendExternalMidi = (bytes) => {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (!arr.length) return;
    if (arr[0] === 0xf0) pushSysEx('TX', arr, 'MT-32 DT1');
    if (routeMode === 'int' || !midiOutPort) return;
    try {
      midiOutPort.send(arr);
      onMidi?.('tx');
    } catch { /* ignore */ }
  };

  return {
    getRouteMode: () => routeMode,
    setRouteMode: (m) => { if (m === 'int' || m === 'ext' || m === 'both') routeMode = m; },
    getTargetMidiChannel: () => targetMidiChannel,
    setTargetMidiChannel: (ch) => { targetMidiChannel = Math.max(1, Math.min(16, Number(ch) | 0)); },
    getHardwareDeviceId: () => hardwareDeviceId,
    setHardwareDeviceId: (id) => { hardwareDeviceId = Math.max(0, Math.min(31, Number(id) | 0)); },
    setExternalMidiOut: (port) => { midiOutPort = port || null; },
    getSysExLog: () => sysexLog.slice(),
    clearSysExLog: () => { sysexLog.length = 0; onSysEx?.(null, []); },
    pushSysEx,
    sendExternalMidi,
  };
}
