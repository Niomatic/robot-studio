import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { componentModule, readPinList } from './componentSpec';
import { createProject, makeLookup } from './project';
import { boardSheets } from './schematicSheets';
import { reviewSheet, SHEET_RULES, sheetView } from './sheetReview';
import type { ModuleLookup, Project } from './types';

const library: ModuleLookup = () => undefined;
// Pins 1 and 2 on its left, 3 and 4 on its right, as a DIP is drawn; VCC is a supply input, GND ground.
const sensor = componentModule({ name: 'Light sensor', prefix: 'U', category: 'sensor', description: '', footprint: null, pins: readPinList('1 VCC\n2 GND\n3 OUT output\n4 EN input') }, 'component.light-sensor');

function project(): { get: () => Project; run: (command: Command) => Record<string, unknown> } {
  let p = createProject('Write');
  const run = (command: Command) => { const out = applyCommand(p, command, library); p = out.project; return out.result; };
  run({ type: 'component.define', module: sensor });
  return { get: () => p, run };
}

const symbolAt = (p: Project, id: string) => p.parts.find((part) => part.id === id)!.schematic!;
const page = (p: Project) => boardSheets(p, 'PCB1')[0].id;
const review = (p: Project) => reviewSheet(sheetView(p, makeLookup(p, library), 'PCB1', page(p)));

describe('a page written in one step (brief 193)', () => {
  it('adds parts under keys of its own, connects them by KEY.PIN, and places what was given no place by what it connects to', () => {
    const { get, run } = project();
    const result = run({
      type: 'schematic.write', boardId: 'PCB1',
      parts: [
        { module: sensor.id, key: 'S', at: { x: 400, y: 300 } },
        { module: 'std.r.0603.10k.1pct', key: 'PULLUP' },
        { module: 'std.c.0603.100n.50v.x7r', key: 'DECOUPLE' },
      ],
      nets: [{ name: 'LIGHT', pins: ['S.3', 'PULLUP.1'] }, { name: '+3V3', pins: ['S.1', 'PULLUP.2', 'DECOUPLE.1'] }, { name: 'GND', pins: ['S.2', 'DECOUPLE.2'] }],
    });
    const keys = result.keys as Record<string, string>;
    expect(keys).toEqual({ S: 'U1', PULLUP: 'R1', DECOUPLE: 'C1' });
    const p = get(), s = symbolAt(p, 'U1'), r = symbolAt(p, 'R1'), c = symbolAt(p, 'C1');
    // The pull-up hangs out from the sensor's output on its right, lying, its pin 1 toward it (270: pin 1 on the left).
    expect(r.x).toBeGreaterThan(s.x);
    expect(r.rotation).toBe(270);
    // The decoupling capacitor, on supplies alone, stands by the pin it serves — the sensor's VCC, on its left — upright as
    // decoupling is drawn, its rail on top: its label clear of the sensor's own.
    expect(c.x).toBeLessThan(s.x);
    expect(c.rotation).toBeUndefined();
    expect(review(p).issues.filter((issue) => issue.rule === 'label.overlap' && issue.parts?.includes('C1'))).toEqual([]);
    expect(Object.keys(result.placed as object).sort()).toEqual(['C1', 'R1']);
    expect(p.nets.find((net) => net.name === 'LIGHT')!.nodes).toEqual([{ partId: 'U1', pinId: '3' }, { partId: 'R1', pinId: '1' }]);
    // Nothing on the page is drawn over anything, and no pin rests on what it is not joined to.
    expect(review(p).issues.filter((issue) => issue.severity === 'error')).toEqual([]);
  });

  it('lays a part between two signals along the way from one to the other, and moves the project\'s own parts where it is told', () => {
    const { get, run } = project();
    run({ type: 'schematic.write', parts: [{ module: sensor.id, key: 'A', at: { x: 300, y: 300 } }, { module: sensor.id, key: 'B', at: { x: 1300, y: 300 } }] });
    const result = run({ type: 'schematic.write', parts: [{ module: 'std.r.0603.10k.1pct', key: 'SERIES' }], nets: [{ pins: ['U1.3', 'SERIES.1'] }, { pins: ['SERIES.2', 'U2.1'] }] });
    const r = symbolAt(get(), (result.keys as Record<string, string>).SERIES);
    expect(r.rotation === 90 || r.rotation === 270).toBe(true);
    expect(r.x).toBeGreaterThan(300);
    expect(r.x).toBeLessThan(1300);
    run({ type: 'schematic.write', parts: [{ ref: 'U2', at: { x: 1600, y: 300 } }] });
    expect(symbolAt(get(), 'U2')).toMatchObject({ x: 1600, y: 300 });
  });

  it('stands a decoupling capacitor by the chip it is told it belongs by, else by the chip — never by another capacitor', () => {
    const { get, run } = project();
    const result = run({
      type: 'schematic.write',
      parts: [
        { module: sensor.id, key: 'A', at: { x: 300, y: 300 } }, { module: sensor.id, key: 'B', at: { x: 1500, y: 300 } },
        { module: 'std.c.0603.100n.50v.x7r', key: 'CA', near: 'A' }, { module: 'std.c.0603.100n.50v.x7r', key: 'CB', near: 'B' },
        { module: 'std.c.0603.100n.50v.x7r', key: 'C3' },
      ],
      nets: [{ name: '+3V3', pins: ['A.1', 'B.1', 'CA.1', 'CB.1', 'C3.1'] }, { name: 'GND', pins: ['A.2', 'B.2', 'CA.2', 'CB.2', 'C3.2'] }],
    });
    const keys = result.keys as Record<string, string>, at = (key: string) => symbolAt(get(), keys[key]);
    expect(at('CA').x).toBeLessThan(at('A').x);
    expect(at('CB').x).toBeLessThan(at('B').x);
    expect(at('CB').x).toBeGreaterThan(at('A').x + 400);
    // Told nothing, it goes by a chip — the one of more pins, here the first of two alike — not by CA or CB.
    expect(Math.abs(at('C3').x - at('A').x)).toBeLessThan(400);
    expect(() => run({ type: 'schematic.write', parts: [{ module: 'std.c.0603.100n.50v.x7r', near: 'NOWHERE' }], nets: [] })).toThrow(/not on its page/);
  });

  it('refuses what it cannot write, and changes nothing then', () => {
    const { get, run } = project();
    const before = get();
    expect(() => run({ type: 'schematic.write', parts: [{ module: sensor.id, key: 'S' }, { module: sensor.id, key: 'S' }] })).toThrow(/used twice/);
    expect(() => run({ type: 'schematic.write', parts: [{ ref: 'U9', module: sensor.id } as never] })).toThrow(/either/);
    expect(() => run({ type: 'schematic.write', parts: [{ module: sensor.id, key: 'S' }], nets: [{ pins: ['S.9', 'S.1'] }] })).toThrow();
    expect(get()).toBe(before);
  });
});

describe('how a page reads (brief 193)', () => {
  it('lists its rules, each with what it looks for', () => {
    expect(SHEET_RULES.map((rule) => rule.id)).toEqual(['pin.touch', 'symbol.overlap', 'symbol.crowded', 'label.overlap', 'wire.through_symbol', 'wire.detour', 'wire.bends', 'wire.crossings', 'symbol.outside_frame']);
    for (const rule of SHEET_RULES) expect(rule.what.length).toBeGreaterThan(10);
  });

  it('finds symbols drawn over each other, a wire across a symbol, a detour, and a symbol past the frame', () => {
    const { get, run } = project();
    run({ type: 'schematic.write', parts: [
      { module: sensor.id, at: { x: 400, y: 300 } }, { module: sensor.id, at: { x: 400, y: 900 } },
      { module: sensor.id, at: { x: 1400, y: 300 } }, { module: 'std.r.0603.10k.1pct', at: { x: 2400, y: 300 } },
    ] });
    // A new part lands at the free place nearest where it is asked; a part the project has goes exactly where it is told.
    run({ type: 'schematic.write', parts: [{ ref: 'U2', at: { x: 440, y: 320 } }] });
    const sym = (id: string) => sheetView(get(), makeLookup(get(), library), 'PCB1', page(get())).symbols.find((s) => s.part.id === id)!;
    // U3's output to R1, drawn by hand straight through U3 and round a long loop.
    run({ type: 'net.connect', name: 'LONG', pins: [{ partId: 'U1', pinId: '3' }, { partId: 'R1', pinId: '1' }] });
    const u3 = sym('U3');
    const through = [[u3.x - 200, u3.y + 60], [u3.x + 300, u3.y + 60], [u3.x + 300, u3.y + 2000], [u3.x + 900, u3.y + 2000]] as [number, number][];
    run({ type: 'schematic.wires.set', net: 'LONG', wires: [{ from: { partId: 'U1', pinId: '3' }, to: { partId: 'R1', pinId: '1' }, via: through }] });
    const found = review(get());
    const rules = new Set(found.issues.map((issue) => issue.rule));
    expect(rules.has('symbol.overlap')).toBe(true);
    expect(found.issues.find((issue) => issue.rule === 'symbol.overlap')!.parts).toEqual(['U1', 'U2']);
    expect(rules.has('wire.through_symbol')).toBe(true);
    expect(rules.has('wire.detour')).toBe(true);
    expect(found.counts.error).toBeGreaterThan(0);
    expect(found.issues[0].severity).toBe('error');
    expect(found.numbers).toMatchObject({ symbols: 4, wired: 1 });
    expect(found.numbers.bends).toBeGreaterThan(2);
    // A small frame: what is past it is said.
    run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: page(get()), frame: { paper: 'A4', x: 0, y: 0 } });
    expect(review(get()).issues.some((issue) => issue.rule === 'symbol.outside_frame' && issue.parts?.includes('R1'))).toBe(true);
  });

  it('runs every rule even when one fails, and says which could not run', () => {
    const { get } = project();
    const broken = { id: 'broken', title: 'Broken', what: 'A rule that fails.', check: () => { throw new Error('no'); } };
    const out = reviewSheet(sheetView(get(), makeLookup(get(), library), 'PCB1', page(get())), [broken, ...SHEET_RULES]);
    expect(out.issues).toEqual([expect.objectContaining({ rule: 'broken', severity: 'info' })]);
  });
});
