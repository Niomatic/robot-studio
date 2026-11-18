import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { createProject, normalizeProject } from './project';
import { PICTURE_BAND, symbolLayout } from './schematic';
import { pinKey, sheetNets, sheetSymbols } from './schematicDrawing';
import { wirePath } from './schematicWires';
import type { ModuleDef, Project } from './types';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';

/** A small module box: four pins on its left, four on its right. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: ['A', 'B', 'C', 'D'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io' as const, side: 'left' as const }, { id: `R${name}`, name: `R${name}`, kind: 'io' as const, side: 'right' as const }]),
};
const lookup = (id: string) => (id === BOX.id ? BOX : undefined);

/** U1 left of U2, U3 below both: three boxes on one sheet. */
function sheet() {
  let project: Project = createProject('Drawn wires');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  for (const [x, y] of [[100, 100], [600, 100], [600, 500]]) {
    const id = String(run({ type: 'part.add', moduleId: BOX.id, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y } } });
  }
  return { get project() { return project; }, run };
}
const pin = (text: string) => ({ partId: text.split('.')[0], pinId: text.split('.')[1] });
const drawn = (project: Project) => {
  const symbols = sheetSymbols(project, lookup, false, null);
  return { symbols, nets: sheetNets(project, lookup, symbols) };
};

describe('wires drawn by hand on a schematic sheet', () => {
  it('turns at a pin along the pin, horizontal first elsewhere, and makes a Z between two facing pins', () => {
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [], { x: 100, y: 40, side: 'left' })).toEqual([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 40 }, { x: 100, y: 40 }]);
    expect(wirePath({ x: 0, y: 0, side: 'bottom' }, [], { x: 100, y: 40, side: 'left' })).toEqual([{ x: 0, y: 0 }, { x: 0, y: 40 }, { x: 100, y: 40 }]);
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [[40, 0], [40, 80]], { x: 100, y: 80, side: 'left' })).toEqual([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 80 }, { x: 100, y: 80 }]);
    // A pin that moved after the run was drawn: the run turns to meet it.
    expect(wirePath({ x: 0, y: 20, side: 'right' }, [[40, 0], [40, 80]], { x: 100, y: 80, side: 'left' })).toEqual([{ x: 0, y: 20 }, { x: 40, y: 20 }, { x: 40, y: 80 }, { x: 100, y: 80 }]);
  });

  it('draws 45° corners: straight first, then the slant; a pin to a pin as straight, slant, straight (brief 166, S3b)', () => {
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [], { x: 200, y: 100, side: 'left' }, true)).toEqual([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 160, y: 100 }, { x: 200, y: 100 }]);
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [[100, 60]], { x: 200, y: 60, side: 'left' }, true)).toEqual([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 100, y: 60 }, { x: 200, y: 60 }]);
    // Into the last pin the slant comes first, so the run arrives straight.
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [[40, 0]], { x: 200, y: 60, side: 'left' }, true)).toEqual([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 100, y: 60 }, { x: 200, y: 60 }]);
    // Exactly 45°: one slant.
    expect(wirePath({ x: 0, y: 0, side: 'right' }, [], { x: 80, y: 80, side: 'left' }, true)).toEqual([{ x: 0, y: 0 }, { x: 80, y: 80 }]);
  });

  it('stores a 45° run, keeps its slant whole, and takes a third pin in (brief 166, S3b)', () => {
    const t = sheet();
    // U1.RA (280, 140) to U2.LB (580, 160), drawn through (400, 140) with 45° corners.
    const { netId } = t.run({ type: 'net.connect', name: 'SLANT', pins: [pin('U1.RA'), pin('U2.LB')], via: [[400, 140]], diagonal: true }) as { netId: string };
    expect(t.project.schematicWires![netId][0]).toMatchObject({ diagonal: true, via: [[400, 140]] });
    const view = drawn(t.project).nets[0];
    expect(view.links[0]).toMatchObject({ diagonal: true });
    expect(view.links[0].points.map((p) => [p.x, p.y])).toEqual([[280, 140], [400, 140], [420, 160], [580, 160]]);
    // The slanted segment is one segment, not flattened into a horizontal one.
    expect(view.segments.some(([a, b]) => a.x === 400 && a.y === 140 && b.x === 420 && b.y === 160 || b.x === 400 && b.y === 140 && a.x === 420 && a.y === 160)).toBe(true);
    // A third pin joined: the sheet routes it to the drawn run.
    t.run({ type: 'net.connect', pins: [pin('U1.RA'), pin('U3.LA')], net: netId });
    expect(t.project.nets.find((net) => net.id === netId)!.nodes).toHaveLength(3);
    expect(drawn(t.project).nets[0].links.length).toBeGreaterThanOrEqual(2);
    expect(() => t.run({ type: 'schematic.wires.set', net: netId, wires: [{ from: pin('U1.RA'), to: pin('U2.LB'), via: [], diagonal: 'yes' }] } as unknown as Command)).toThrow(/diagonal is true/);
  });

  it('is stored by net, drawn as given, and goes back to routing on null', () => {
    const t = sheet();
    const { netId } = t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA')] }) as { netId: string };
    const before = drawn(t.project).nets[0];
    expect(before.drawn).toBe(false);
    expect(before.links).toHaveLength(1);
    // U1.RA is at (280, 140), U2.LA at (580, 140): a detour over the top.
    const result = t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [[400.04, 140], [400, 40], [500, 40], [500, 140]] }] });
    expect(result).toMatchObject({ drawn: 'by hand', wires: 1 });
    expect(t.project.schematicWires![netId][0].via).toEqual([[400, 140], [400, 40], [500, 40], [500, 140]]);
    const view = drawn(t.project).nets[0];
    expect(view.drawn).toBe(true);
    expect(view.links[0].points.map((p) => [p.x, p.y])).toEqual([[280, 140], [400, 140], [400, 40], [500, 40], [500, 140], [580, 140]]);
    t.run({ type: 'schematic.wires.set', net: netId, wires: null });
    expect(t.project.schematicWires).toBeUndefined();
    expect(drawn(t.project).nets[0].drawn).toBe(false);
  });

  it('refuses to connect: both ends must be pins of the net, and bend points must be numbers', () => {
    const t = sheet();
    t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA')] });
    expect(() => t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U3.LA'), via: [] }] })).toThrow(/not a pin of net TX/);
    expect(() => t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U1.RA'), via: [] }] })).toThrow(/two different pins/);
    expect(() => t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [[Number.NaN, 0]] }] } as Command)).toThrow(/finite/);
    expect(t.project.schematicWires).toBeUndefined();
  });

  it('completes a hand-drawn net to a pin added later, and drops runs whose pin left the net', () => {
    const t = sheet();
    t.run({ type: 'net.connect', name: 'BUS', pins: [pin('U1.RA'), pin('U2.LA')] });
    t.run({ type: 'schematic.wires.set', net: 'BUS', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [[400, 140]] }] });
    t.run({ type: 'net.connect', net: 'BUS', pins: [pin('U3.LB')] });
    const view = drawn(t.project).nets[0];
    expect(view.labelled).toBe(false);
    expect(view.links).toHaveLength(2);
    expect(view.links.some((link) => [link.from, link.to].some((end) => pinKey(end.ref) === 'U3.LB'))).toBe(true);
    t.run({ type: 'net.disconnect', pins: [pin('U2.LA')] });
    expect(t.project.schematicWires).toBeUndefined();
  });

  it('keeps the drawing of nets that are merged, and forgets it when Tidy moves their symbols', () => {
    const t = sheet();
    t.run({ type: 'net.connect', name: 'A', pins: [pin('U1.RA'), pin('U2.LA')] });
    t.run({ type: 'net.connect', name: 'B', pins: [pin('U2.LB'), pin('U3.LB')] });
    t.run({ type: 'schematic.wires.set', net: 'B', wires: [{ from: pin('U2.LB'), to: pin('U3.LB'), via: [[520, 160], [520, 560]] }] });
    t.run({ type: 'net.connect', pins: [pin('U1.RA'), pin('U2.LB')] });
    expect(t.project.nets).toHaveLength(1);
    expect(t.project.schematicWires![t.project.nets[0].id]).toHaveLength(1);
    t.run({ type: 'schematic.arrange', boardId: 'PCB1', sheetId: 'SCH1' });
    expect(t.project.schematicWires).toBeUndefined();
  });

  it('marks the sheet edited and survives a project file', () => {
    const t = sheet();
    t.run({ type: 'net.connect', name: 'TX', pins: [pin('U1.RA'), pin('U2.LA')] });
    const stamped = t.project.boards?.[0]?.sheets?.[0]?.editedAt;
    t.run({ type: 'schematic.wires.set', net: 'TX', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [[400, 140]] }] });
    expect(t.project.boards![0].sheets![0].editedAt).toBeDefined();
    expect(t.project.parts[0].schematicEditedAt! >= (stamped ?? '')).toBe(true);
    const saved = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(saved.schematicWires).toEqual(t.project.schematicWires);
    expect(() => normalizeProject({ ...JSON.parse(JSON.stringify(t.project)), schematicWires: [] })).toThrow(/schematicWires/);
    // A stale run in an older file is dropped, not refused.
    const stale = JSON.parse(JSON.stringify(t.project));
    stale.schematicWires[stale.nets[0].id].push({ from: pin('U3.LA'), to: pin('U1.RA'), via: [] });
    expect(normalizeProject(stale).schematicWires![stale.nets[0].id]).toHaveLength(1);
  });

  it('hops where wires of two nets cross, never where a net meets itself', () => {
    const t = sheet();
    // A vertical run of one net through the horizontal run of another.
    t.run({ type: 'net.connect', name: 'ACROSS', pins: [pin('U1.RA'), pin('U2.LA')] });
    t.run({ type: 'net.connect', name: 'DOWN', pins: [pin('U1.RB'), pin('U3.LB')] });
    t.run({ type: 'schematic.wires.set', net: 'ACROSS', wires: [{ from: pin('U1.RA'), to: pin('U2.LA'), via: [] }] });
    t.run({ type: 'schematic.wires.set', net: 'DOWN', wires: [{ from: pin('U1.RB'), to: pin('U3.LB'), via: [[400, 160], [400, 0], [450, 0], [450, 560]] }] });
    const { nets } = drawn(t.project);
    const across = nets.find((view) => view.net.name === 'ACROSS')!;
    const down = nets.find((view) => view.net.name === 'DOWN')!;
    expect(across.hops.length).toBeGreaterThan(0);
    expect(across.paths.some((d) => d.includes('A5,5 0 0 1'))).toBe(true);
    expect(across.junctions).toEqual([]);
    expect(down.junctions).toEqual([]);
  });

  it('gives a module box with a picture a band at its top, with its pins lower by the band', () => {
    const plain = symbolLayout(BOX), pictured = symbolLayout(BOX, undefined, true);
    expect(pictured.picture).toBeDefined();
    expect(plain.picture).toBeUndefined();
    expect(pictured.byId.LA.y - plain.byId.LA.y).toBe(PICTURE_BAND);
    expect(pictured.byId.LA.y % 20).toBe(0);
    const t = sheet();
    t.run({ type: 'schematic.appearance.set', target: { kind: 'part', id: 'U2' }, appearance: { imageDataUrl: PNG } });
    const symbols = sheetSymbols(t.project, lookup, true, null);
    expect(symbols.find((sym) => sym.part.id === 'U2')).toMatchObject({ picture: PNG });
    expect(symbols.find((sym) => sym.part.id === 'U1')!.picture).toBeUndefined();
  });
});
