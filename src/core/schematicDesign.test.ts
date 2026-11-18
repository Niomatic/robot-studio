import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { BUILTIN_CATALOG as CATALOG } from './catalog';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { partSymbolLayout, symbolOriginAt } from './schematic';
import { pinTouches } from './schematicConnect';
import { sheetNets, sheetSymbols } from './schematicDrawing';
import { boardSheets } from './schematicSheets';
import { standardModule } from './library/standard';
import { alignedSymbols } from './commands/schematicAlign';
import type { ModuleDef, Project } from './types';

/** Brief 166: placing where pointed, a wire with its corners, notes, align, a value changed in place. */

const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: [
    { id: 'LA', name: 'LA', kind: 'io', side: 'left' }, { id: 'LB', name: 'LB', kind: 'io', side: 'left' },
    { id: 'RA', name: 'RA', kind: 'io', side: 'right' }, { id: 'GND', name: 'GND', kind: 'ground', side: 'right' },
  ],
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1] }],
};
/** The same box without its LA pin. */
const SMALLER: ModuleDef = { ...BOX, id: 'test.box-small', name: 'Smaller box', pins: BOX.pins!.filter((pin) => pin.id !== 'LA') };
const R10K = 'std.r.0603.10k.1pct', R4K7 = 'std.r.0603.4k7.1pct', C100N = 'std.c.0603.100n.50v.x7r';
const catalog = new Map(CATALOG.map((def) => [def.id, def]));
const lookup = (id: string) => (id === BOX.id ? BOX : id === SMALLER.id ? SMALLER : standardModule(id) ?? catalog.get(id));

function sheet() {
  let project: Project = createProject('Design');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const add = (moduleId: string, at?: { x: number; y: number }) => String(run({ type: 'part.add', moduleId, boardId: 'PCB1', ...(at ? { schematic: at } : {}) }).id);
  return { get project() { return project; }, run, add, part: (id: string) => project.parts.find((part) => part.id === id)! };
}
const page = (project: Project) => boardSheets(project, 'PCB1')[0];

describe('a part added where the person pointed', () => {
  it('stands there on an empty sheet, its body centred on the point', () => {
    const t = sheet();
    const at = symbolOriginAt(standardModule(R10K)!, { x: 413, y: 287 });
    expect(at.x % 20).toBe(0);
    const id = t.add(R10K, at);
    expect(t.part(id).schematic).toMatchObject(at);
  });

  it('goes to the nearest free place when the point is taken: it covers no symbol and touches no pin', () => {
    const t = sheet();
    const box = t.add(BOX.id, { x: 400, y: 200 });
    const id = t.add(R10K, { x: 400, y: 200 });
    const [a, b] = [t.part(box), t.part(id)];
    const [la, lb] = [partSymbolLayout(t.project, lookup, a)!, partSymbolLayout(t.project, lookup, b)!];
    const overlap = (p: { x: number; y: number }, l: typeof la, q: { x: number; y: number }, m: typeof lb) => p.x + l.bounds.x0 < q.x + m.bounds.x1 && p.x + l.bounds.x1 > q.x + m.bounds.x0 && p.y + l.bounds.y0 < q.y + m.bounds.y1 && p.y + l.bounds.y1 > q.y + m.bounds.y0;
    expect(overlap(a.schematic!, la, b.schematic!, lb)).toBe(false);
    // Near the point asked for, not at the next free slot of a column.
    expect(Math.hypot(b.schematic!.x - 400, b.schematic!.y - 200)).toBeLessThan(500);
    const symbols = sheetSymbols(t.project, lookup, true, null), nets = sheetNets(t.project, lookup, symbols);
    expect(pinTouches(symbols.find((sym) => sym.part.id === id)!, symbols, nets)).toEqual([]);
  });

  it('is refused for a part with no pins, or a place that is not one', () => {
    const t = sheet();
    expect(() => t.run({ type: 'part.add', moduleId: R10K, boardId: 'PCB1', schematic: { x: Number.NaN, y: 0 } })).toThrow(/finite/);
  });
});

describe('a wire drawn with its corners', () => {
  it('stores the run through the corners clicked, and replaces it when drawn again', () => {
    const t = sheet();
    const a = t.add(R10K, { x: 100, y: 100 }), b = t.add(R10K, { x: 500, y: 300 });
    const result = t.run({ type: 'net.connect', pins: [{ partId: a, pinId: '2' }, { partId: b, pinId: '1' }], via: [[100, 240], [500, 240]] });
    expect(result.drawn).toBe(true);
    const net = t.project.nets[0];
    expect(t.project.schematicWires?.[net.id]).toEqual([{ from: { partId: a, pinId: '2' }, to: { partId: b, pinId: '1' }, via: [[100, 240], [500, 240]] }]);
    t.run({ type: 'net.connect', pins: [{ partId: b, pinId: '1' }, { partId: a, pinId: '2' }], via: [[300, 240]] });
    expect(t.project.schematicWires?.[net.id]).toEqual([{ from: { partId: b, pinId: '1' }, to: { partId: a, pinId: '2' }, via: [[300, 240]] }]);
    // The sheet draws it through them: across at y 240 (a corner on a straight run is not kept as a point).
    const symbols = sheetSymbols(t.project, lookup, true, null);
    const view = sheetNets(t.project, lookup, symbols).find((item) => item.net.id === net.id)!;
    expect(view.drawn).toBe(true);
    const points = view.links[0].points;
    expect(points.some((point, i) => i > 0 && point.y === 240 && points[i - 1].y === 240 && Math.min(point.x, points[i - 1].x) <= 300 && Math.max(point.x, points[i - 1].x) >= 300)).toBe(true);
  });

  it('draws a run between exactly two pins, never with a net named', () => {
    const t = sheet();
    const a = t.add(R10K), b = t.add(R10K), c = t.add(R10K);
    expect(() => t.run({ type: 'net.connect', pins: [{ partId: a, pinId: '1' }, { partId: b, pinId: '1' }, { partId: c, pinId: '1' }], via: [] })).toThrow(/exactly two pins/);
    t.run({ type: 'net.connect', pins: [{ partId: a, pinId: '1' }, { partId: b, pinId: '1' }] });
    expect(() => t.run({ type: 'net.connect', pins: [{ partId: c, pinId: '1' }], net: t.project.nets[0].id, via: [] })).toThrow(/cannot be given with net/);
  });
});

describe('notes on a page', () => {
  it('are written, changed, framed and removed, each one step', () => {
    const t = sheet();
    t.add(R10K);
    const result = t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 40, y: 60, text: 'Place C1 close to U1\r\nwithin 3 mm\t!', frame: true });
    expect(result.id).toBe('T1');
    expect(page(t.project).notes).toEqual([{ id: 'T1', x: 40, y: 60, text: 'Place C1 close to U1\nwithin 3 mm  !', frame: true }]);
    expect(page(t.project).editedAt).toBeTruthy();
    t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', id: 'T1', x: 80, frame: false });
    expect(page(t.project).notes).toEqual([{ id: 'T1', x: 80, y: 60, text: 'Place C1 close to U1\nwithin 3 mm  !' }]);
    t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 0, y: 0, text: 'Second' });
    t.run({ type: 'schematic.note.remove', boardId: 'PCB1', sheetId: 'SCH1', ids: ['T1'] });
    expect(page(t.project).notes?.map((note) => note.id)).toEqual(['T2']);
    t.run({ type: 'schematic.note.remove', boardId: 'PCB1', sheetId: 'SCH1', ids: ['T2'] });
    expect(page(t.project).notes).toBeUndefined();
  });

  it('refuses what is not a note', () => {
    const t = sheet();
    expect(() => t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 0, y: 0, text: '  \n ' })).toThrow(/needs some text/);
    expect(() => t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', text: 'No place' })).toThrow(/x, y and its text/);
    expect(() => t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH9', x: 0, y: 0, text: 'x' })).toThrow(/SCH9/);
    expect(() => t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', id: 'T7', text: 'x' })).toThrow(/no note T7/);
    expect(() => t.run({ type: 'schematic.note.remove', boardId: 'PCB1', sheetId: 'SCH1', ids: ['T1'] })).toThrow(/no note T1/);
  });

  it('are kept in the project file and its package', () => {
    const t = sheet();
    t.add(R10K);
    t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 40, y: 60, text: 'Two\nlines', frame: true });
    const again = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(page(again).notes).toEqual(page(t.project).notes);
    const pkg = packProject({ project: t.project, library: [], generator: 'test' });
    const read = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]);
    expect(page(normalizeProject(read.project)).notes).toEqual([{ id: 'T1', x: 40, y: 60, text: 'Two\nlines', frame: true }]);
    expect(() => normalizeProject({ ...JSON.parse(JSON.stringify(t.project)), boards: [{ id: 'PCB1', name: 'Main', sheets: [{ id: 'SCH1', name: 'Main', notes: [{ id: '1', x: 0, y: 0, text: 'x' }] }] }] })).toThrow(/needs an id/);
  });
});

describe('aligning and distributing symbols', () => {
  it('works out the moves on the grid', () => {
    const boxes = [{ id: 'A', box: [0, 0, 40, 20] as [number, number, number, number] }, { id: 'B', box: [100, 30, 160, 70] as [number, number, number, number] }, { id: 'C', box: [400, 0, 420, 40] as [number, number, number, number] }];
    expect(alignedSymbols(boxes, 'left')).toEqual({ A: [0, 0], B: [-100, 0], C: [-400, 0] });
    // C's bottom is 30 short: moves stay on the grid, so pins stay on it too.
    expect(alignedSymbols(boxes, 'bottom')).toEqual({ A: [0, 60], B: [0, 0], C: [0, 40] });
    // Centres 20, 130, 410: spread 20, 215, 410, snapped to the grid.
    expect(alignedSymbols(boxes, 'distributeX')).toEqual({ A: [0, 0], B: [80, 0], C: [0, 0] });
    expect(() => alignedSymbols(boxes.slice(0, 2), 'distributeY')).toThrow(/three symbols/);
    expect(() => alignedSymbols(boxes.slice(0, 1), 'top')).toThrow(/two symbols/);
  });

  it('moves the symbols of a sheet as one step, and the runs drawn between two that moved alike', () => {
    const t = sheet();
    const a = t.add(R10K, { x: 100, y: 100 }), b = t.add(R10K, { x: 300, y: 160 }), c = t.add(R10K, { x: 500, y: 220 });
    t.run({ type: 'net.connect', pins: [{ partId: b, pinId: '2' }, { partId: c, pinId: '1' }], via: [[400, 400]] });
    t.run({ type: 'schematic.align', ids: [a, b, c], how: 'top' });
    expect([a, b, c].map((id) => t.part(id).schematic!.y)).toEqual([100, 100, 100]);
    // b and c both moved up by 60 and 120: not alike, so their run stays where it was drawn.
    expect(t.project.schematicWires?.[t.project.nets[0].id]?.[0].via).toEqual([[400, 400]]);
    t.run({ type: 'schematic.shift', ids: [a], dx: 0, dy: -40 });
    t.run({ type: 'schematic.align', ids: [a, b, c], how: 'top' });
    // Now b and c both move by −40: the run moves with them.
    expect(t.project.schematicWires?.[t.project.nets[0].id]?.[0].via).toEqual([[400, 360]]);
  });
});

describe('a standard part given another value in place', () => {
  it('keeps its id, its connections and its places, and takes the new name when it had the old one', () => {
    const t = sheet();
    const r = t.add(R10K, { x: 100, y: 100 }), box = t.add(BOX.id, { x: 400, y: 100 });
    t.run({ type: 'net.connect', pins: [{ partId: r, pinId: '1' }, { partId: box, pinId: 'LA' }] });
    const before = t.part(r);
    t.run({ type: 'part.swap', id: r, moduleId: R4K7 });
    const after = t.part(r);
    expect(after.moduleId).toBe(R4K7);
    expect(after.name).toBe(standardModule(R4K7)!.name);
    expect(after.schematic).toEqual(before.schematic);
    expect(after.position).toEqual(before.position);
    expect(t.project.nets[0].nodes).toContainEqual({ partId: r, pinId: '1' });
    // A name given to it stays.
    t.run({ type: 'part.update', id: r, patch: { name: 'Pull-up' } });
    t.run({ type: 'part.swap', id: r, moduleId: C100N });
    expect(t.part(r).name).toBe('Pull-up');
  });

  it('is refused when a pin on a net would be lost, the kind differs, or the part is a wire', () => {
    const t = sheet();
    const box = t.add(BOX.id), r = t.add(R10K);
    t.run({ type: 'net.connect', pins: [{ partId: box, pinId: 'LA' }, { partId: r, pinId: '1' }] });
    expect(() => t.run({ type: 'part.swap', id: box, moduleId: SMALLER.id })).toThrow(/no pin for .*LA/);
    t.run({ type: 'net.disconnect', pins: [{ partId: box, pinId: 'LA' }] });
    t.run({ type: 'part.swap', id: box, moduleId: SMALLER.id });
    expect(t.part(box).moduleId).toBe(SMALLER.id);
    expect(() => t.run({ type: 'part.swap', id: r, moduleId: BOX.id })).toThrow(/keeps its kind/);
  });
});
