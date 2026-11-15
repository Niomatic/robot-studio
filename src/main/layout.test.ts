import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WindowLayout, fitInto, reachable } from './layout';

const file = () => join(mkdtempSync(join(tmpdir(), 'robot-window-layout-')), 'windows.json');
const SCREEN = { x: 0, y: 0, width: 1920, height: 1040 };
const SECOND = { x: 1920, y: 0, width: 2560, height: 1400 };

describe('the layout of the windows', () => {
  it('remembers a window where it stood, and forgets one that was closed', () => {
    const path = file();
    const layout = new WindowLayout(path);
    layout.set('place:schematic', { x: 2000, y: 80, width: 1240, height: 820 }, false);
    layout.set('file:U1:main.ino', { x: 100, y: 100, width: 940, height: 720 }, true);
    layout.set('place:schematic', { x: 2100, y: 90, width: 1300, height: 900 }, false);
    expect(new WindowLayout(path).saved).toEqual([
      { key: 'file:U1:main.ino', bounds: { x: 100, y: 100, width: 940, height: 720 }, maximized: true },
      { key: 'place:schematic', bounds: { x: 2100, y: 90, width: 1300, height: 900 }, maximized: false },
    ]);
    layout.remove('file:U1:main.ino');
    expect(new WindowLayout(path).saved.map((w) => w.key)).toEqual(['place:schematic']);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toHaveLength(1);
  });

  it('opens as one window when the file is missing, broken, or holds what is not a window', () => {
    expect(new WindowLayout(file()).saved).toEqual([]);
    const broken = file();
    writeFileSync(broken, '{ not json');
    expect(new WindowLayout(broken).saved).toEqual([]);
    const mixed = file();
    writeFileSync(mixed, JSON.stringify([{ key: 'place:nowhere', bounds: SCREEN }, { key: 'place:pcb', bounds: { x: 0, y: 0, width: 0, height: 10 } }, { key: 'place:pcb' }, null, { key: 'place:motion', bounds: { x: 5, y: 6, width: 700, height: 500 } }]));
    expect(new WindowLayout(mixed).saved).toEqual([{ key: 'place:motion', bounds: { x: 5, y: 6, width: 700, height: 500 }, maximized: false }]);
  });
});

describe('where a window goes', () => {
  it('stays whole on the screen it was dropped on', () => {
    expect(fitInto(SECOND, { width: 1240, height: 820 }, { x: 2300, y: 200 })).toEqual({ x: 2300, y: 200, width: 1240, height: 820 });
    // Dropped near the far corner: moved back in.
    expect(fitInto(SCREEN, { width: 1240, height: 820 }, { x: 1800, y: 900 })).toEqual({ x: 680, y: 220, width: 1240, height: 820 });
    // A screen smaller than the window: the window shrinks to it.
    expect(fitInto({ x: 0, y: 0, width: 1024, height: 728 }, { width: 1240, height: 820 }, { x: -50, y: -5 })).toEqual({ x: 0, y: 0, width: 1024, height: 728 });
  });

  it('is not put back where no screen is any more', () => {
    const onSecond = { x: 2400, y: 100, width: 1240, height: 820 };
    expect(reachable([SCREEN, SECOND], onSecond)).toBe(true);
    // The second monitor was unplugged.
    expect(reachable([SCREEN], onSecond)).toBe(false);
    // Its title bar above the screen: nothing to take hold of.
    expect(reachable([SCREEN], { x: 100, y: -400, width: 1240, height: 820 })).toBe(false);
    expect(reachable([SCREEN], { x: 1700, y: 300, width: 1240, height: 820 })).toBe(true);
  });
});
