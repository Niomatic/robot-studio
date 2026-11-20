import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '@core/catalog';
import { computeTiles, interfaceRows, powerScale, sourcesOf } from './computeModel';

const profile = (id: string) => BUILTIN_CATALOG.find((m) => m.id === id)!.compute!;

describe('the compute block of a part\'s details', () => {
  it('leads with four numbers: processor, memory, what the accelerator does, what it draws', () => {
    const tiles = computeTiles(profile('controller.nvidia.jetson-orin-nano-super-devkit'));
    expect(tiles.map((t) => [t.key, t.value])).toEqual([['cpu', '6 cores'], ['memory', '8 GB'], ['ai', '67 TOPS'], ['power', '7–25 W']]);
    expect(tiles.find((t) => t.key === 'ai')!.sub).toBe('INT8, sparse, MAXN SUPER');
    expect(tiles.find((t) => t.key === 'power')!.sub).toBe('9–20 V in');
    // An accelerator that states no peak says so; its figure is its own.
    const hat = computeTiles(profile('controller.raspberry-pi.ai-hat-plus-2'));
    expect(hat.map((t) => [t.key, t.value])).toEqual([['ai', '40 TOPS']]);
    expect(hat[0].sub).toBe('INT4 · 8 GB of its own');
    expect(computeTiles(profile('controller.raspberry-pi.ai-hat-plus-26tops')).map((t) => [t.key, t.value])).toEqual([['ai', '26 TOPS'], ['power', '2.5 W typical']]);
  });

  it('puts the power modes on one scale from zero to the most it draws', () => {
    expect(powerScale(profile('controller.nvidia.jetson-agx-orin-64gb'))).toEqual({ max: 60, modes: [{ w: 15, x: 0.25 }, { w: 30, x: 0.5 }, { w: 50, x: 50 / 60 }, { w: 60, x: 1 }], from: 0.25, to: 1 });
    expect(powerScale(profile('controller.raspberry-pi.ai-hat-plus-26tops'))).toBeNull();
    // Without named modes: what it draws typically and at most.
    expect(powerScale(profile('controller.raspberry-pi-5-8gb'))!.modes.map((m) => m.w)).toEqual([4, 25]);
  });

  it('counts interfaces by kind, with how many the robot uses', () => {
    const rows = interfaceRows(profile('controller.nvidia.jetson-orin-nano-super-devkit'), { csi: 3 });
    expect(rows.map((r) => [r.kind, r.count])).toEqual([['csi', 2], ['can', 1], ['ethernet', 1], ['usb', 5], ['m2', 3], ['display', 1]]);
    expect(rows[0]).toMatchObject({ used: 3, lines: ['2 × 22-pin 0.5 mm camera connector: CAM0 2 lanes, CAM1 2 or 4 lanes'] });
    expect(rows.find((r) => r.kind === 'usb')!.lines).toEqual(['4 × USB-A, USB 3.2 Gen2, host', '1 × USB-C: host, device, recovery']);
  });

  it('names every source once, with what it is the source of', () => {
    const sources = sourcesOf(profile('controller.raspberry-pi-5-8gb'));
    expect(sources.length).toBeGreaterThan(2);
    expect(new Set(sources.map((s) => s.source)).size).toBe(sources.length);
    expect(sources.flatMap((s) => s.of)).toEqual(expect.arrayContaining(['processor', 'memory', 'power', 'software']));
  });
});
