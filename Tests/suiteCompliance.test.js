import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { runStandaloneSynthCertification } from '@abdsynths/shared/standalone-host/certification';
import manifest from '../synth.manifest.json';
import { createMt32Bridge } from '../WebUI/src/bridge/mt32Bridge.js';
import { mountStandaloneMt32 } from '../WebUI/src/main.js';

const ROOT = path.resolve(import.meta.dirname, '..');

runStandaloneSynthCertification({
  synthRoot: ROOT,
  manifest,
  createBridge: () => createMt32Bridge({ autoStart: false }),
  mountApp: mountStandaloneMt32,
  sampleParamKey: 'u.p1.tvf.cutoff',
  sampleParamValue: 64,
  expectedMinParams: 25,
  requireWasmBinary: true,
});

describe('ABDRMT32 Domain Compliance', () => {
  it('enforces 0 color literals in standalone CSS', () => {
    const cssDir = path.join(ROOT, 'WebUI', 'src', 'styles');
    for (const name of fs.readdirSync(cssDir)) {
      if (!name.endsWith('.css')) continue;
      expect(fs.readFileSync(path.join(cssDir, name), 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    }
  });

  it('includes boot splash and MultiBusFxRackModal', () => {
    expect(fs.readFileSync(path.join(ROOT, 'WebUI/index.html'), 'utf8')).toContain('abd-boot-splash');
    expect(fs.readFileSync(path.join(ROOT, 'WebUI/src/ui/mt32FxRack.js'), 'utf8')).toContain('MultiBusFxRackModal');
  });
});
