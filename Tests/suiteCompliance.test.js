import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PARAMETERS_SPEC } from '../WebUI/src/contracts/registry.gen.js';

const ROOT = path.resolve(__dirname, '..');

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('build')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (!entry.name.endsWith('.gen.js') && !entry.name.endsWith('.gen.h') && exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

describe('ABDRMT32 Suite Standards Compliance', () => {
  it('keeps all JS/TS/CSS files under WebUI/src and Tests strictly < 200 lines and main.js < 150 lines', () => {
    const files = [
      ...walk(path.join(ROOT, 'WebUI', 'src'), ['.js', '.ts', '.css']),
      ...walk(path.join(ROOT, 'Tests'), ['.js', '.ts']),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/).length;
      const limit = f.endsWith('main.js') ? 150 : 200;
      expect(lines, `${path.relative(ROOT, f)} has ${lines} lines (limit < ${limit})`).toBeLessThan(limit);
    }
  });

  it('keeps all C++ files under Source/ and Tests/ strictly < 300 lines', () => {
    const files = [
      ...walk(path.join(ROOT, 'Source'), ['.h', '.cpp']),
      ...walk(path.join(ROOT, 'Tests'), ['.h', '.cpp']),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/).length;
      expect(lines, `${path.relative(ROOT, f)} has ${lines} lines (limit < 300)`).toBeLessThan(300);
    }
  });

  it('has zero color literals (#hex, rgb, rgba, hsl, hsla) in CSS files', () => {
    const cssFiles = walk(path.join(ROOT, 'WebUI', 'src'), ['.css']);
    const colorRe = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/;
    for (const f of cssFiles) {
      const content = fs.readFileSync(f, 'utf8');
      expect(colorRe.test(content), `${path.relative(ROOT, f)} contains forbidden color literal`).toBe(false);
    }
  });

  it('has zero <input type="range"> and zero bg_neutral.webp references', () => {
    const uiFiles = [
      ...walk(path.join(ROOT, 'WebUI', 'src'), ['.js', '.css']),
      path.join(ROOT, 'vite.config.js'),
    ];
    for (const f of uiFiles) {
      const content = fs.readFileSync(f, 'utf8');
      expect(/type\s*=\s*['"]range['"]/i.test(content), `${path.relative(ROOT, f)} uses input[type=range]`).toBe(false);
      expect(/bg_neutral\.webp/i.test(content), `${path.relative(ROOT, f)} references bg_neutral.webp`).toBe(false);
    }
  });

  it('imports keyboard.css before @abdsynths/shared/styles in main.js', () => {
    const mainJs = fs.readFileSync(path.join(ROOT, 'WebUI', 'src', 'main.js'), 'utf8');
    const kbdIdx = mainJs.indexOf("'@abdsynths/midi-keyb/keyboard.css'");
    const sharedIdx = mainJs.indexOf("'@abdsynths/shared/styles'");
    expect(kbdIdx).toBeGreaterThanOrEqual(0);
    expect(sharedIdx).toBeGreaterThan(kbdIdx);
  });

  it('has zero JUCE references in dry/ and Source/', () => {
    const cppFiles = [
      ...walk(path.join(ROOT, 'dry'), ['.txt', '.cmake']),
      ...walk(path.join(ROOT, 'Source'), ['.h', '.cpp']),
    ];
    for (const f of cppFiles) {
      const content = fs.readFileSync(f, 'utf8');
      expect(/juce/i.test(content), `${path.relative(ROOT, f)} references JUCE`).toBe(false);
    }
  });

  it('aligns parameters_schema.json totalParameters with ParameterRegistry.gen.h and registry.gen.js', () => {
    const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'Source', 'State', 'parameters_schema.json'), 'utf8'));
    const registry = fs.readFileSync(path.join(ROOT, 'Source', 'Generated', 'ParameterRegistry.gen.h'), 'utf8');
    const match = registry.match(/kParameterCount\s*=\s*(\d+)/);
    expect(match).not.toBeNull();
    expect(schema.totalParameters).toBe(schema.parameters.length);
    expect(schema.totalParameters).toBe(Number(match[1]));
    expect(PARAMETERS_SPEC.parameters.length).toBe(schema.totalParameters);
  });

  it('uses canonical MT-32 Boss Reverb FX, PG-1000 fader skin, and MidiMonitorModal in Tools', () => {
    const fxRack = fs.readFileSync(path.join(ROOT, 'WebUI', 'src', 'ui', 'mt32FxRack.js'), 'utf8');
    const drawerSetup = fs.readFileSync(path.join(ROOT, 'WebUI', 'src', 'ui', 'drawerSetup.js'), 'utf8');
    const toolsCtrl = fs.readFileSync(path.join(ROOT, 'WebUI', 'src', 'ui', 'mt32ToolsController.js'), 'utf8');
    expect(fxRack).toContain('roland_mt32_reverb');
    expect(drawerSetup).toContain("skin: 'pg1000'");
    expect(drawerSetup).toContain("continuous: 'fader'");
    expect(toolsCtrl).toContain('MidiMonitorModal');
  });
});
