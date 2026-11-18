import { describe, expect, it } from 'vitest';
import { runChecks } from './checks';
import { applyCommand, type Command } from './commands';
import { BUILTIN_CATALOG as CATALOG } from './catalog';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { canMirror, partSymbolLayout, symbolLayout } from './schematic';
import { groupTouches, sheetFindings } from './schematicConnect';
import { pinKey, sheetNets, sheetSymbols } from './schematicDrawing';
import { standardModule } from './library/standard';
import type { ModuleDef, Project } from './types';

/** A box with four pins on each side, a supply in and a ground. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: [
    ...['A', 'B', 'C'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io' as const, side: 'left' as const }, { id: `R${name}`, name: `R${name}`, kind: 'io' as const, side: 'right' as const }]),
    { id: 'VIN', name: 'VIN', kind: 'power_in', side: 'left' }, { id: 'VCC', name: 'VCC', kind: 'power_in', side: 'left' }, { id: 'GND', name: 'GND', kind: 'ground', side: 'right' },
  ],
};
const RESISTOR = 'std.r.0603.10k.1pct';
const catalog = new Map(CATALOG.map((def) => [def.id, def]));
const lookup = (id: string) => (id === BOX.id ? BOX : standardModule(id) ?? catalog.get(id));

function sheet() {
  let project: Project = createProject('Editing');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  const add = (moduleId: string, x: number, y: number) => {
    const id = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y } } });
    return id;
  };
  return { get project() { return project; }, run, add, part: (id: string) => project.parts.find((part) => part.id === id)! };
}
const drawn = (project: Project) => {
  const symbols = sheetSymbols(project, lookup, true, null);
  return { symbols, nets: sheetNets(project, lookup, symbols) };
};

describe('a mirrored symbol', () => {
  it('flips a box left for right: its pins change sides, its header stays', () => {
    const upright = symbolLayout(BOX), mirrored = symbolLayout(BOX, undefined, false, 0, true);
    expect(mirrored.width).toBe(upright.width);
    for (const pin of upright.pins) {
      const other = mirrored.byId[pin.pin.id];
      expect(other.x).toBe(upright.width - pin.x);
      expect(other.y).toBe(pin.y);
      expect(other.side).toBe(pin.side === 'left' ? 'right' : 'left');
    }
    expect(mirrored.mirrored).toBe(true);
    expect(mirrored.bounds).toEqual({ ...upright.bounds, x0: upright.width - upright.bounds.x1, x1: upright.width - upright.bounds.x0 });
  });

  it('puts a connector\'s pins on its right, and swaps the ends of a resistor laid flat', () => {
    const header = catalog.get('connector.header.wr-phd-1x2')!;
    expect(symbolLayout(header, undefined, false, 0, true).pins.map((pin) => [pin.x, pin.side])).toEqual([[60, 'right'], [60, 'right']]);
    const resistor = standardModule(RESISTOR)!;
    const flat = symbolLayout(resistor, undefined, false, 90), flipped = symbolLayout(resistor, undefined, false, 90, true);
    expect(flipped.byId['1'].x).toBe(flat.byId['2'].x);
    expect(flipped.byId['2'].x).toBe(flat.byId['1'].x);
    // Its writing stays where it was: under and above it.
    expect(flipped.text).toEqual(flat.text);
  });

  it('is stored with the symbol, kept by a move and a turn, and refused for a motor', () => {
    const s = sheet();
    const r = s.add(RESISTOR, 400, 400);
    s.run({ type: 'schematic.move', id: r, x: 400, y: 400, rotation: 90, mirror: true, connect: [] });
    expect(s.part(r).schematic).toEqual({ x: 400, y: 400, rotation: 90, mirror: true });
    s.run({ type: 'part.update', id: r, patch: { schematic: { x: 420, y: 400 } } });
    expect(s.part(r).schematic).toEqual({ x: 420, y: 400, rotation: 90, mirror: true });
    s.run({ type: 'schematic.move', id: r, x: 420, y: 400, mirror: false, connect: [] });
    expect(s.part(r).schematic).toEqual({ x: 420, y: 400, rotation: 90 });
    const servo = CATALOG.find((def) => def.category === 'motor' && def.pins?.length === 3)!;
    expect(canMirror(servo)).toBe(false);
    const m = String(s.run({ type: 'part.add', moduleId: servo.id }).id);
    expect(() => s.run({ type: 'part.update', id: m, patch: { schematic: { x: 0, y: 0, mirror: true } } })).toThrow(/cannot be mirrored/);
  });
});

describe('several symbols moved together', () => {
  it('moves them as one step and carries the wires drawn between them, not the ones that leave', () => {
    const s = sheet();
    const [u1, u2, u3] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100), s.add(BOX.id, 600, 600)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }] });
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RB' }, { partId: u3, pinId: 'LB' }] });
    const [inside, outside] = s.project.nets;
    s.run({ type: 'schematic.wires.set', net: inside.id, wires: [{ from: { partId: u1, pinId: 'RA' }, to: { partId: u2, pinId: 'LA' }, via: [[400, 150], [400, 160]] }] });
    s.run({ type: 'schematic.wires.set', net: outside.id, wires: [{ from: { partId: u1, pinId: 'RB' }, to: { partId: u3, pinId: 'LB' }, via: [[500, 170]] }] });
    const result = s.run({ type: 'schematic.shift', ids: [u1, u2], dx: 40, dy: -20 });
    expect(result.wiresCarried).toBe(1);
    expect([s.part(u1).schematic, s.part(u2).schematic, s.part(u3).schematic]).toEqual([{ x: 140, y: 80 }, { x: 640, y: 80 }, { x: 600, y: 600 }]);
    expect(s.project.schematicWires![inside.id][0].via).toEqual([[440, 130], [440, 140]]);
    expect(s.project.schematicWires![outside.id][0].via).toEqual([[500, 170]]);
  });

  it('joins what they come to rest on, never what they hold between them', () => {
    const s = sheet();
    const [u1, u2, r] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100), s.add(RESISTOR, 1000, 1000)];
    // R1 stands with its pin 1 on U1.RA: moving the two together leaves that alone.
    const { symbols, nets } = drawn(s.project);
    const box = symbols.find((sym) => sym.part.id === u1)!, res = symbols.find((sym) => sym.part.id === r)!;
    const rest = { ...res, x: box.x + box.layout.byId.RA.x - res.layout.byId['1'].x, y: box.y + box.layout.byId.RA.y - res.layout.byId['1'].y };
    const moved = [box, rest];
    expect(groupTouches(moved, [symbols.find((sym) => sym.part.id === u2)!, ...moved], nets)).toEqual([]);
    // Alone, the resistor laid there joins the pins it rests on: pin 1 on RA, pin 2 three rows lower on GND.
    expect(groupTouches([rest], [...symbols.filter((sym) => sym.part.id !== r), rest], nets).map((touch) => pinKey(touch.to))).toEqual([`${u1}.RA`, `${u1}.GND`]);
  });
});

describe('no-connect flags', () => {
  it('flags an open pin, refuses a connected one, and goes when the pin is connected', () => {
    const s = sheet();
    const [u1, u2] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'RC' }, { partId: u1, pinId: 'LA' }], on: true });
    expect(s.part(u1).schematic!.noConnect).toEqual(['LA', 'RC']);
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RC' }, { partId: u2, pinId: 'LC' }] });
    expect(s.part(u1).schematic!.noConnect).toEqual(['LA']);
    expect(() => s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'RC' }], on: true })).toThrow(/disconnect it/);
    expect(() => s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'XX' }], on: true })).toThrow(/does not exist/);
    // A move keeps them.
    s.run({ type: 'part.update', id: u1, patch: { schematic: { x: 140, y: 100 } } });
    expect(s.part(u1).schematic!.noConnect).toEqual(['LA']);
    s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'LA' }], on: false });
    expect(s.part(u1).schematic!.noConnect).toBeUndefined();
  });

  it('a flagged supply or ground is not asked for by the checks', () => {
    const s = sheet();
    const [u1, u2] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }] });
    const codes = (project: Project) => runChecks(project, lookup).filter((issue) => issue.parts?.includes(u1)).map((issue) => issue.code);
    expect(codes(s.project)).toEqual(expect.arrayContaining(['part.unpowered', 'part.no_ground']));
    s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'VIN' }, { partId: u1, pinId: 'VCC' }, { partId: u1, pinId: 'GND' }], on: true });
    expect(codes(s.project)).not.toContain('part.unpowered');
    expect(codes(s.project)).not.toContain('part.no_ground');
  });
});

describe('a net drawn with labels by choice', () => {
  it('is drawn with a label at each pin, kept through a merge and gone with its net', () => {
    const s = sheet();
    const [u1, u2] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }], name: 'SDA' });
    const net = s.project.nets[0];
    expect(drawn(s.project).nets[0].labelled).toBe(false);
    s.run({ type: 'schematic.labels', net: 'SDA', labels: true });
    const view = drawn(s.project).nets[0];
    expect([view.labelled, view.byChoice, view.labelEnds.length]).toEqual([true, true, 2]);
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RB' }, { partId: u2, pinId: 'LB' }] });
    s.run({ type: 'net.connect', pins: [{ partId: u2, pinId: 'LB' }, { partId: u1, pinId: 'RA' }] });
    expect(s.project.nets).toHaveLength(1);
    expect(s.project.schematicLabels).toEqual([s.project.nets[0].id]);
    s.run({ type: 'schematic.labels', net: s.project.nets[0].id, labels: false });
    expect(s.project.schematicLabels).toBeUndefined();
    s.run({ type: 'schematic.labels', net: s.project.nets[0].id, labels: true });
    s.run({ type: 'net.remove', net: s.project.nets[0].id });
    expect(s.project.schematicLabels).toBeUndefined();
    expect(net.id).toBeTruthy();
  });
});

describe('copying symbols on the sheet', () => {
  it('copies the connections among the copies with their drawn wires, keeps a supply, and leaves out the rest', () => {
    const s = sheet();
    const [u1, u2, r1] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100), s.add(RESISTOR, 400, 400)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: r1, pinId: '1' }], name: 'LED' });
    s.run({ type: 'net.connect', pins: [{ partId: r1, pinId: '2' }, { partId: u2, pinId: 'LB' }] });
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'GND' }, { partId: u2, pinId: 'GND' }] });
    s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'LC' }], on: true });
    s.run({ type: 'schematic.appearance.set', target: { kind: 'part', id: u1 }, appearance: { title: 'Main controller' } });
    const led = s.project.nets.find((net) => net.name === 'LED')!;
    s.run({ type: 'schematic.wires.set', net: led.id, wires: [{ from: { partId: u1, pinId: 'RA' }, to: { partId: r1, pinId: '1' }, via: [[440, 150]] }] });
    const result = s.run({ type: 'schematic.copy', ids: [u1, r1], at: { x: 100, y: 900 } });
    const copies = result.copies as Record<string, string>;
    const [c1, cr] = [copies[u1], copies[r1]];
    expect(result.offset).toEqual([0, 800]);
    expect(s.part(c1).schematic).toEqual({ x: 100, y: 900, noConnect: ['LC'] });
    expect(s.part(cr).schematic).toEqual({ x: 400, y: 1200 });
    expect(s.part(c1).schematicAppearance?.title).toBe('Main controller');
    const netOf = (partId: string, pinId: string) => s.project.nets.find((net) => net.nodes.some((node) => node.partId === partId && node.pinId === pinId));
    // LED among the copies, under a name of its own; drawn as the original, 800 lower.
    const copiedLed = netOf(c1, 'RA')!;
    expect(copiedLed.name).toBe('LED_2');
    expect(copiedLed.nodes.map(pinKey).sort()).toEqual([`${c1}.RA`, `${cr}.1`].sort());
    expect(s.project.schematicWires![copiedLed.id][0].via).toEqual([[440, 950]]);
    // Ground stays ground; the resistor's other end went to a part that was not copied.
    expect(netOf(c1, 'GND')!.id).toBe(netOf(u1, 'GND')!.id);
    expect(netOf(cr, '2')).toBeUndefined();
    expect(netOf(r1, '2')!.nodes).toHaveLength(2);
  });

  it('puts the copies beside the originals where nothing is covered or touched, and onto another sheet', () => {
    const s = sheet();
    const [u1] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    const beside = s.run({ type: 'schematic.copy', ids: [u1] });
    const copy = s.part((beside.ids as string[])[0]);
    const layouts = s.project.parts.map((part) => ({ part, layout: partSymbolLayout(s.project, lookup, part)! }));
    const box = (part: typeof copy) => { const l = layouts.find((item) => item.part.id === part.id)!.layout.bounds; return { x0: part.schematic!.x + l.x0, y0: part.schematic!.y + l.y0, x1: part.schematic!.x + l.x1, y1: part.schematic!.y + l.y1 }; };
    for (const other of s.project.parts.filter((part) => part.id !== copy.id)) {
      const [a, b] = [box(copy), box(other)];
      expect(a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0).toBe(false);
    }
    s.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name: 'Second' });
    const second = s.project.boards![0].sheets!.at(-1)!.id;
    const onto = s.run({ type: 'schematic.copy', ids: [u1], boardId: 'PCB1', sheetId: second, at: { x: 200, y: 200 } });
    expect(s.part((onto.ids as string[])[0]).schematicSheetId).toBe(second);
    expect(() => s.run({ type: 'schematic.copy', ids: [u1], sheetId: second })).toThrow(/with its board/);
  });

  it('repeats a piece of circuit as channels, each with its own nets, a supply shared, one Undo step (brief 166, S3)', () => {
    const s = sheet();
    const [u1, r1] = [s.add(BOX.id, 100, 100), s.add(RESISTOR, 400, 100)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: r1, pinId: '1' }], name: 'PWM' });
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'GND' }, { partId: r1, pinId: '2' }] });
    const before = s.project;
    const result = s.run({ type: 'schematic.repeat', ids: [u1, r1], count: 3, step: { dx: 0, dy: 400 } });
    const channels = result.channels as { ids: string[] }[];
    expect(channels).toHaveLength(3);
    expect(channels.map((channel) => s.part(channel.ids[0]).schematic)).toEqual([{ x: 100, y: 500 }, { x: 100, y: 900 }, { x: 100, y: 1300 }]);
    const netOf = (partId: string, pinId: string) => s.project.nets.find((net) => net.nodes.some((node) => node.partId === partId && node.pinId === pinId))!;
    expect(channels.map((channel) => netOf(channel.ids[0], 'RA').name)).toEqual(['PWM_2', 'PWM_3', 'PWM_4']);
    // Ground is one net for every channel.
    expect(new Set([u1, ...channels.map((channel) => channel.ids[0])].map((id) => netOf(id, 'GND').id)).size).toBe(1);
    // In 3D each channel stands further on than the one before.
    const x = channels.map((channel) => s.part(channel.ids[0]).position[0]);
    expect(x[0] < x[1] && x[1] < x[2]).toBe(true);
    // Without a step they go across, as far apart as the piece is wide and a gap.
    const across = applyCommand(before, { type: 'schematic.repeat', ids: [u1, r1], count: 1 }, lookup).project;
    const copy = across.parts.at(-2)!;
    expect(copy.schematic!.y).toBe(100);
    expect(copy.schematic!.x).toBeGreaterThan(400);
    expect(() => s.run({ type: 'schematic.repeat', ids: [u1], count: 0 })).toThrow(/1 to 31/);
    expect(() => s.run({ type: 'schematic.repeat', ids: [u1], count: 2, step: { dx: 0, dy: 0 } })).toThrow(/not both 0/);
  });
});

describe('what a sheet shows that it is not', () => {
  it('finds a pin resting on a wire or a pin it is not connected to, once', () => {
    const s = sheet();
    const [u1, u2, r] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100), s.add(RESISTOR, 1000, 1000)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }] });
    // Drawn by hand, straight: the router would go round a symbol laid on it.
    s.run({ type: 'schematic.wires.set', net: s.project.nets[0].id, wires: [{ from: { partId: u1, pinId: 'RA' }, to: { partId: u2, pinId: 'LA' }, via: [] }] });
    expect(sheetFindings(drawn(s.project).symbols, drawn(s.project).nets)).toEqual([]);
    const { symbols, nets } = drawn(s.project);
    const box = symbols.find((sym) => sym.part.id === u1)!, res = symbols.find((sym) => sym.part.id === r)!;
    // Pin 1 of R on U1.RB (open): one finding, told once.
    const at = { x: box.x + box.layout.byId.RB.x - res.layout.byId['1'].x, y: box.y + box.layout.byId.RB.y - res.layout.byId['1'].y };
    s.run({ type: 'part.update', id: r, patch: { schematic: at } });
    const found = sheetFindings(drawn(s.project).symbols, drawn(s.project).nets);
    expect(found.map((f) => [f.code, pinKey(f.pin)])).toEqual([['sch.looks_connected', `${r}.1`]]);
    // On the middle of the RA wire.
    const wire = nets[0].segments.find(([a, b]) => a.y === b.y && Math.abs(a.x - b.x) > 100)!;
    const mid = { x: Math.round((wire[0].x + wire[1].x) / 40) * 20, y: wire[0].y };
    // Laid flat on the run, its pin 1 at the middle of it.
    s.run({ type: 'schematic.move', id: r, x: 0, y: 0, rotation: 90, connect: [] });
    const flat = drawn(s.project).symbols.find((sym) => sym.part.id === r)!;
    s.run({ type: 'schematic.move', id: r, x: mid.x - flat.layout.byId['1'].x, y: mid.y - 200 - flat.layout.byId['1'].y, connect: [] });
    expect(sheetFindings(drawn(s.project).symbols, drawn(s.project).nets)).toEqual([]);
    s.run({ type: 'schematic.move', id: r, x: mid.x - flat.layout.byId['1'].x, y: mid.y - flat.layout.byId['1'].y, connect: [] });
    expect(sheetFindings(drawn(s.project).symbols, drawn(s.project).nets).map((f) => [f.code, pinKey(f.pin)])).toEqual([['sch.looks_connected', `${r}.1`], ['sch.looks_connected', `${r}.2`]]);
  });

  it('finds a pin flagged not connected that is on a net (a file edited by hand)', () => {
    const s = sheet();
    const [u1, u2] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }] });
    const edited = structuredClone(s.project);
    edited.parts.find((part) => part.id === u1)!.schematic!.noConnect = ['RA'];
    const { symbols, nets } = drawn(edited);
    expect(sheetFindings(symbols, nets).map((f) => f.code)).toEqual(['sch.nc_connected']);
  });
});

describe('the package', () => {
  it('keeps mirrors, flags and nets drawn with labels', () => {
    const s = sheet();
    const [u1, u2] = [s.add(BOX.id, 100, 100), s.add(BOX.id, 600, 100)];
    s.run({ type: 'net.connect', pins: [{ partId: u1, pinId: 'RA' }, { partId: u2, pinId: 'LA' }], name: 'SDA' });
    s.run({ type: 'schematic.labels', net: 'SDA', labels: true });
    s.run({ type: 'schematic.move', id: u2, x: 600, y: 100, mirror: true, connect: [] });
    s.run({ type: 'schematic.noConnect', pins: [{ partId: u1, pinId: 'LB' }], on: true });
    const pkg = packProject({ project: s.project, library: [], generator: 'test' });
    const back = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]).project);
    expect(back.schematicLabels).toEqual(s.project.schematicLabels);
    expect(back.parts.find((part) => part.id === u2)!.schematic).toEqual({ x: 600, y: 100, mirror: true });
    expect(back.parts.find((part) => part.id === u1)!.schematic!.noConnect).toEqual(['LB']);
    // A file that says something else of them is cleaned.
    const raw = JSON.parse(JSON.stringify(s.project));
    raw.parts[0].schematic.mirror = 'yes';
    raw.parts[0].schematic.noConnect = ['LB', 'LB', 4];
    raw.schematicLabels = ['SDA-gone', s.project.nets[0].id];
    const clean = normalizeProject(raw);
    expect(clean.parts[0].schematic).toEqual({ x: 100, y: 100, noConnect: ['LB'] });
    expect(clean.schematicLabels).toEqual([s.project.nets[0].id]);
  });
});
