import { describe, expect, it } from 'vitest';
import { PASSIVES } from './catalog/passives';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import { pinTouches } from './schematicConnect';
import { pinKey, sheetNets, sheetSymbols } from './schematicDrawing';
import type { ModuleDef, Project } from './types';

/** A small module box: four pins on its left, four on its right. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: ['A', 'B', 'C', 'D'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io' as const, side: 'left' as const }, { id: `R${name}`, name: `R${name}`, kind: 'io' as const, side: 'right' as const }]),
};
const RESISTOR = PASSIVES.find((def) => def.schematicSymbol?.kind === 'resistor')!;
const lookup = (id: string) => [BOX, RESISTOR].find((def) => def.id === id);

/** U1 left of U2 with a wire between them, and a resistor R1 standing free below. */
function sheet() {
  let project: Project = createProject('Touching pins');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  for (const [moduleId, x, y] of [[BOX.id, 100, 100], [BOX.id, 600, 100], [RESISTOR.id, 300, 500]] as const) {
    const id = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y } } });
  }
  run({ type: 'net.connect', name: 'LINK', pins: [{ partId: 'U1', pinId: 'RA' }, { partId: 'U2', pinId: 'LA' }] });
  return { get project() { return project; }, run };
}
const drawn = (project: Project, moved: { id: string; x: number; y: number } | null = null) => {
  const symbols = sheetSymbols(project, lookup, true, moved && { [moved.id]: moved });
  return { symbols, nets: sheetNets(project, lookup, symbols) };
};

describe('a pin that comes to rest on a pin or a wire (brief 136)', () => {
  it('touches nothing where it stands free', () => {
    const { symbols, nets } = drawn(sheet().project);
    expect(pinTouches(symbols.find((sym) => sym.part.id === 'R1')!, symbols, nets)).toEqual([]);
  });

  it('joins the wire it is rested on, in the middle of its run, and the move with the connection is one step', () => {
    const s = sheet();
    const before = drawn(s.project);
    const link = before.nets.find((view) => view.net.name === 'LINK')!;
    const run = link.segments.find(([a, b]) => a.y === b.y && Math.abs(a.x - b.x) >= 80)!;
    // The resistor's upper pin is 40 to the right of its corner: put it on the wire, well inside the run.
    const at = { id: 'R1', x: Math.round((run[0].x + run[1].x) / 40) * 20 - 40, y: run[0].y };
    const after = drawn(s.project, at);
    const touches = pinTouches(after.symbols.find((sym) => sym.part.id === 'R1')!, after.symbols, before.nets);
    expect(touches.map((touch) => [pinKey(touch.pin), touch.on, touch.label])).toEqual([['R1.1', 'wire', 'LINK']]);

    s.run({ type: 'schematic.move', id: 'R1', x: at.x, y: at.y, connect: touches.map((touch) => [touch.pin, touch.to]) });
    expect(s.project.parts.find((part) => part.id === 'R1')!.schematic).toEqual({ x: at.x, y: at.y });
    expect(s.project.nets.find((net) => net.name === 'LINK')!.nodes.map(pinKey).sort()).toEqual(['R1.1', 'U1.RA', 'U2.LA']);
    // Once it is on the net it no longer counts as touching it.
    const joined = drawn(s.project);
    expect(pinTouches(joined.symbols.find((sym) => sym.part.id === 'R1')!, joined.symbols, joined.nets)).toEqual([]);
  });

  it('joins the pin it is rested on, wired or not', () => {
    const s = sheet();
    const before = drawn(s.project);
    const u1 = before.symbols.find((sym) => sym.part.id === 'U1')!;
    // The resistor stands upright, 60 from pin to pin: its lower pin on U1's first pin from above, its upper pin on U1's last from below.
    for (const [mine, dy, pinId, label] of [['2', -60, 'RA', 'LINK'], ['1', 0, 'RD', 'U1.RD']] as const) {
      const target = u1.layout.byId[pinId];
      const at = { id: 'R1', x: u1.x + target.x - 40, y: u1.y + target.y + dy };
      const after = drawn(s.project, at);
      const touches = pinTouches(after.symbols.find((sym) => sym.part.id === 'R1')!, after.symbols, before.nets);
      expect(touches.map((touch) => [pinKey(touch.pin), pinKey(touch.to), touch.on, touch.label])).toEqual([[`R1.${mine}`, `U1.${pinId}`, 'pin', label]]);
    }
  });

  it('never merges two nets by a touch: a wired pin laid on another net stays on its own', () => {
    const s = sheet();
    s.run({ type: 'net.connect', name: 'OTHER', pins: [{ partId: 'R1', pinId: '1' }, { partId: 'U1', pinId: 'RD' }] });
    const before = drawn(s.project);
    const link = before.nets.find((view) => view.net.name === 'LINK')!;
    const run = link.segments.find(([a, b]) => a.y === b.y && Math.abs(a.x - b.x) >= 80)!;
    const u1 = before.symbols.find((sym) => sym.part.id === 'U1')!;
    // R1.1 is on OTHER: on the wire of LINK, and on the wired pin U1.RA, it joins nothing.
    for (const at of [{ id: 'R1', x: Math.round((run[0].x + run[1].x) / 40) * 20 - 40, y: run[0].y }, { id: 'R1', x: u1.x + u1.layout.byId.RA.x - 40, y: u1.y + u1.layout.byId.RA.y }]) {
      const after = drawn(s.project, at);
      expect(pinTouches(after.symbols.find((sym) => sym.part.id === 'R1')!, after.symbols, before.nets).filter((touch) => touch.pin.pinId === '1')).toEqual([]);
    }
    // On a free pin it takes that pin into its own net.
    const at = { id: 'R1', x: u1.x + u1.layout.byId.RB.x - 40, y: u1.y + u1.layout.byId.RB.y };
    const after = drawn(s.project, at);
    expect(pinTouches(after.symbols.find((sym) => sym.part.id === 'R1')!, after.symbols, before.nets).map((touch) => [pinKey(touch.pin), pinKey(touch.to), touch.label])).toContainEqual(['R1.1', 'U1.RB', 'OTHER']);
  });

  it('refuses a move to nowhere and leaves the project as it was', () => {
    const s = sheet();
    expect(() => s.run({ type: 'schematic.move', id: 'R1', x: NaN, y: 0, connect: [] })).toThrow('finite');
    expect(() => s.run({ type: 'schematic.move', id: 'R1', x: 0, y: 0, connect: [[{ partId: 'R1', pinId: '1' }, { partId: 'U9', pinId: 'X' }]] })).toThrow();
    expect(s.project.parts.find((part) => part.id === 'R1')!.schematic).toEqual({ x: 300, y: 500 });
  });
});
