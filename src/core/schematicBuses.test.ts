import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { busEntryFor, kicadBusLabel } from './schematicBuses';
import { sheetNets, sheetSymbols } from './schematicDrawing';
import type { ModuleDef, Project, SchematicSheet } from './types';

/** A box with four signals on its right side, and a ground. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: [...['D0', 'D1', 'D2', 'D3'].map((id) => ({ id, name: id, kind: 'io' as const, side: 'right' as const })), { id: 'GND', name: 'GND', kind: 'ground', side: 'left' }],
};
const lookup = (id: string) => (id === BOX.id ? BOX : undefined);

function sheet() {
  let project: Project = createProject('Buses');
  const run = (command: Command) => { const outcome = applyCommand(project, command, lookup); project = outcome.project; return outcome.result; };
  const add = (x: number, y: number) => { const id = String(run({ type: 'part.add', moduleId: BOX.id, boardId: 'PCB1' }).id); run({ type: 'part.update', id, patch: { schematic: { x, y } } }); return id; };
  return { get project() { return project; }, run, add };
}
const page = (project: Project): SchematicSheet => project.boards![0].sheets?.[0] ?? { id: 'SCH1', name: 'Main schematic' };

describe('buses on a page (brief 166, S3b)', () => {
  it('meets a pin where it is nearest, the 45° entry on the pin\'s side, one grid step each way', () => {
    // A vertical bus at x 400 from y 0 to 400; a pin at (300, 100) to its left.
    expect(busEntryFor([[400, 0], [400, 400]], { x: 300, y: 100, side: 'right' })).toEqual({ vertical: true, at: { x: 380, y: 100 }, on: { x: 400, y: 120 } });
    // A horizontal bus; a pin below it.
    expect(busEntryFor([[0, 300], [600, 300]], { x: 200, y: 360, side: 'top' })).toEqual({ vertical: false, at: { x: 200, y: 320 }, on: { x: 220, y: 300 } });
  });

  it('draws its members from their pins to the bus, not to each other; refuses supplies, other pages and a net twice; goes with its nets', () => {
    const t = sheet();
    const [u1, u2] = [t.add(100, 100), t.add(100, 500)];
    for (const pin of ['D0', 'D1', 'D2']) t.run({ type: 'net.connect', name: `DATA${pin.slice(1)}`, pins: [{ partId: u1, pinId: pin }, { partId: u2, pinId: pin }] });
    t.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'GND' }, { partId: u2, pinId: 'GND' }] });
    const made = t.run({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', name: 'DATA', nets: ['DATA0', 'DATA1', 'DATA2'], points: [[500, 60], [500, 700]] });
    expect(made).toMatchObject({ id: 'B1', members: ['DATA0', 'DATA1', 'DATA2'] });
    const bus = page(t.project).buses![0];
    expect(kicadBusLabel(bus, t.project.nets)).toBe('DATA{DATA0 DATA1 DATA2}');
    const symbols = sheetSymbols(t.project, lookup, true, null);
    const views = sheetNets(t.project, lookup, symbols, page(t.project).buses);
    const data0 = views.find((view) => view.net.name === 'DATA0')!;
    // Two pins, two entries, two wires each ending on its entry's outer end; nothing runs between the pins.
    expect(data0.bus?.entries).toHaveLength(2);
    expect(data0.links).toEqual([]);
    for (const entry of data0.bus!.entries) expect(data0.segments.some(([a, b]) => (a.x === entry.at.x && a.y === entry.at.y) || (b.x === entry.at.x && b.y === entry.at.y))).toBe(true);
    // Refused: a supply, a net already on a bus of the page, a straight line that slants, a new bus without its line.
    const ground = t.project.nets.find((net) => !net.name.startsWith('DATA'))!.id;
    expect(() => t.run({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', name: 'G', nets: [ground], points: [[0, 0], [0, 100]] })).toThrow(/supply/);
    expect(() => t.run({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', name: 'D2', nets: ['DATA0'], points: [[0, 0], [0, 100]] })).toThrow(/already on bus DATA/);
    expect(() => t.run({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', id: 'B1', points: [[0, 0], [100, 100]] })).toThrow(/horizontally or vertically/);
    expect(() => t.run({ type: 'schematic.bus.set', boardId: 'PCB1', sheetId: 'SCH1', name: 'X', nets: ['DATA1'] })).toThrow(/name, its nets and its line/);
    // Travels in the package.
    const pkg = packProject({ project: t.project, library: [], generator: 'test' });
    const back = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]).project);
    expect(page(back).buses).toEqual(page(t.project).buses);
    // A member whose net goes leaves the bus; the bus goes with its last.
    const data1 = t.project.nets.find((net) => net.name === 'DATA1')!;
    t.run({ type: 'net.remove', net: data1.id });
    expect(page(t.project).buses![0].nets).toHaveLength(2);
    for (const name of ['DATA0', 'DATA2']) t.run({ type: 'net.remove', net: name });
    expect(page(t.project).buses).toBeUndefined();
  });
});
