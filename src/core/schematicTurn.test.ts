import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { createProject, normalizeProject } from './project';
import { SCH, canTurn, partSymbolLayout, symbolLayout, symbolTurn } from './schematic';
import { pinTouches } from './schematicConnect';
import { pinKey, sheetNets, sheetSymbols } from './schematicDrawing';
import { standardModule } from './library/standard';
import { SYMBOL_TURNS, symbolGraphic, turnedGraphic, type SchematicSymbolKind } from './symbols';
import type { ModuleDef, Project } from './types';

/** A small module box: four pins on its left, four on its right. */
const BOX: ModuleDef = {
  id: 'test.box', name: 'Test box', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: ['A', 'B', 'C', 'D'].flatMap((name) => [{ id: `L${name}`, name: `L${name}`, kind: 'io' as const, side: 'left' as const }, { id: `R${name}`, name: `R${name}`, kind: 'io' as const, side: 'right' as const }]),
};
const RESISTOR = 'std.r.0603.10k.1pct', TANTALUM = 'std.c.tant-b.10u.16v';
const lookup = (id: string) => (id === BOX.id ? BOX : standardModule(id));

/** U1 left of U2, and a resistor R1 standing free between and below them. */
function sheet() {
  let project: Project = createProject('Turned symbols');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  for (const [moduleId, x, y] of [[BOX.id, 100, 100], [BOX.id, 600, 100], [RESISTOR, 400, 400]] as const) {
    const id = String(run({ type: 'part.add', moduleId, boardId: 'PCB1' }).id);
    run({ type: 'part.update', id, patch: { schematic: { x, y } } });
  }
  return { get project() { return project; }, run, part: (id: string) => project.parts.find((part) => part.id === id)! };
}
const drawn = (project: Project) => {
  const symbols = sheetSymbols(project, lookup, true, null);
  return { symbols, nets: sheetNets(project, lookup, symbols) };
};

describe('a symbol turned on its sheet (brief 138)', () => {
  it('turns a standard graphic in quarter turns: pins stay on the grid, change sides, and four turns are none', () => {
    for (const kind of ['resistor', 'capacitor', 'capacitor-polarized', 'inductor'] as SchematicSymbolKind[]) {
      const upright = symbolGraphic(kind);
      expect(turnedGraphic(kind, 0)).toBe(upright);
      const sides = SYMBOL_TURNS.map((turn) => turnedGraphic(kind, turn).pins.map((pin) => [pin.pinId, pin.x, pin.y, pin.side]));
      expect(sides).toEqual([
        [['1', 40, 0, 'top'], ['2', 40, 60, 'bottom']],
        [['1', 60, 40, 'right'], ['2', 0, 40, 'left']],
        [['1', 40, 60, 'bottom'], ['2', 40, 0, 'top']],
        [['1', 0, 40, 'left'], ['2', 60, 40, 'right']],
      ]);
      for (const turn of SYMBOL_TURNS) {
        const graphic = turnedGraphic(kind, turn);
        expect([graphic.width, graphic.height]).toEqual(turn % 180 ? [60, 80] : [80, 60]);
        expect(graphic.primitives).toHaveLength(upright.primitives.length);
        // Every stroke stays inside what is drawn.
        for (const shape of graphic.primitives) {
          const xs = shape.type === 'line' ? [shape.x1, shape.x2] : shape.type === 'circle' ? [shape.cx] : [shape.x, shape.x + shape.width];
          const ys = shape.type === 'line' ? [shape.y1, shape.y2] : shape.type === 'circle' ? [shape.cy] : [shape.y, shape.y + shape.height];
          expect(Math.min(...xs)).toBeGreaterThanOrEqual(0); expect(Math.max(...xs)).toBeLessThanOrEqual(graphic.width);
          expect(Math.min(...ys)).toBeGreaterThanOrEqual(0); expect(Math.max(...ys)).toBeLessThanOrEqual(graphic.height);
          if (shape.type === 'rect') { expect(shape.width).toBeGreaterThan(0); expect(shape.height).toBeGreaterThan(0); }
        }
      }
    }
  });

  it('lays a two-terminal symbol out turned: its body between its pins, its writing clear of them', () => {
    const def = standardModule(RESISTOR)!;
    expect(canTurn(def)).toBe(true);
    expect(canTurn(BOX)).toBe(false);
    const upright = symbolLayout(def), lying = symbolLayout(def, undefined, false, 90);
    expect(upright.text).toMatchObject({ anchor: 'start', x: 66 });
    expect(lying.text).toMatchObject({ anchor: 'middle', x: 30 });
    expect(lying.body).toEqual({ x0: 10, y0: 32, x1: 50, y1: 48 });
    expect(lying.pins.map((pin) => [pin.pin.id, pin.x, pin.y, pin.side])).toEqual([['1', 60, 40, 'right'], ['2', 0, 40, 'left']]);
    // The designator is above the body, value and picture below it; the pins leave between the two.
    expect(lying.text!.ref).toBeLessThan(lying.body.y0);
    expect(lying.text!.value).toBeGreaterThan(lying.body.y1);
    expect(lying.text!.thumb.y0).toBeGreaterThan(lying.text!.caption + 13);
    for (const turn of SYMBOL_TURNS) for (const pin of symbolLayout(def, undefined, false, turn).pins) expect([pin.x % SCH.grid, pin.y % SCH.grid]).toEqual([0, 0]);
    // A module box does not turn, whatever it is asked.
    expect(symbolLayout(BOX, undefined, false, 90)).toBe(symbolLayout(BOX));
  });

  it('stores a turn with the place, keeps it when the symbol is moved, tidied or copied, and refuses what cannot turn', () => {
    const s = sheet();
    s.run({ type: 'part.update', id: 'R1', patch: { schematic: { x: 400, y: 400, rotation: 90 } } });
    expect(s.part('R1').schematic).toEqual({ x: 400, y: 400, rotation: 90 });
    expect(symbolTurn(s.part('R1'))).toBe(90);
    expect(partSymbolLayout(s.project, lookup, s.part('R1'))!.pins.map((pin) => pin.side)).toEqual(['right', 'left']);
    s.run({ type: 'part.update', id: 'R1', patch: { schematic: { x: 420, y: 380 } } });
    expect(s.part('R1').schematic).toEqual({ x: 420, y: 380, rotation: 90 });
    s.run({ type: 'schematic.move', id: 'R1', x: 400, y: 400, connect: [] });
    expect(s.part('R1').schematic).toEqual({ x: 400, y: 400, rotation: 90 });
    const copy = String(s.run({ type: 'part.duplicate', id: 'R1' }).id);
    expect(s.part(copy).schematic?.rotation).toBe(90);
    s.run({ type: 'schematic.arrange', boardId: 'PCB1' });
    expect(s.part('R1').schematic?.rotation).toBe(90);
    // Upright again is no turn at all.
    s.run({ type: 'schematic.move', id: 'R1', x: 400, y: 400, rotation: 0, connect: [] });
    expect(s.part('R1').schematic).toEqual({ x: 400, y: 400 });
    expect(() => s.run({ type: 'part.update', id: 'R1', patch: { schematic: { x: 0, y: 0, rotation: 45 } } })).toThrow('quarter turns');
    expect(() => s.run({ type: 'part.update', id: 'U1', patch: { schematic: { x: 100, y: 100, rotation: 90 } } })).toThrow('only a two-terminal symbol');
    // A file that says something else is read as upright.
    const loaded = normalizeProject(JSON.parse(JSON.stringify({ ...s.project, parts: s.project.parts.map((part) => part.id === 'R1' ? { ...part, schematic: { x: 1, y: 2, rotation: 33 } } : part) })));
    expect(loaded.parts.find((part) => part.id === 'R1')!.schematic).toEqual({ x: 1, y: 2 });
  });

  it('draws a lying resistor in series between two boxes: a wire to each of its ends', () => {
    const s = sheet();
    const u1 = partSymbolLayout(s.project, lookup, s.part('U1'))!, u2 = partSymbolLayout(s.project, lookup, s.part('U2'))!;
    // Level with U1.RA, between the two boxes; pin 1 towards U1 (rotation 270: pin 1 on the left).
    const y = 100 + u1.byId.RA.y - 40;
    s.run({ type: 'part.update', id: 'R1', patch: { schematic: { x: 400, y, rotation: 270 } } });
    s.run({ type: 'net.connect', name: 'IN', pins: [{ partId: 'U1', pinId: 'RA' }, { partId: 'R1', pinId: '1' }] });
    s.run({ type: 'net.connect', name: 'OUT', pins: [{ partId: 'R1', pinId: '2' }, { partId: 'U2', pinId: 'LA' }] });
    const { nets } = drawn(s.project);
    const [input, output] = ['IN', 'OUT'].map((name) => nets.find((view) => view.net.name === name)!);
    expect(input.labelled).toBe(false);
    expect(output.labelled).toBe(false);
    // Pin 1 is at the symbol's left end, level with U1's pin: one straight wire.
    expect(input.ends.map((end) => [pinKey(end.ref), end.side, end.y])).toEqual([['U1.RA', 'right', 100 + u1.byId.RA.y], ['R1.1', 'left', y + 40]]);
    expect(input.segments).toEqual([[{ x: 100 + u1.byId.RA.x, y: y + 40 }, { x: 400, y: y + 40 }]]);
    expect(output.ends.find((end) => end.ref.partId === 'R1')).toMatchObject({ side: 'right', x: 460, y: y + 40 });
    expect(100 + u2.byId.LA.y).toBe(y + 40);
  });

  it('joins what a pin comes to rest on by the turn, and keeps a polarised capacitor’s plus where it is turned to', () => {
    const s = sheet();
    s.run({ type: 'net.connect', name: 'LINK', pins: [{ partId: 'U1', pinId: 'RA' }, { partId: 'U2', pinId: 'LA' }] });
    const before = drawn(s.project);
    const run = before.nets.find((view) => view.net.name === 'LINK')!.segments.find(([a, b]) => a.y === b.y && Math.abs(a.x - b.x) >= 120)!;
    // Upright under the wire the resistor touches nothing; laid flat with its right end on the wire's level, it does.
    const x = Math.round((run[0].x + run[1].x) / 40) * 20 - 60, y = run[0].y - 40;
    s.run({ type: 'part.update', id: 'R1', patch: { schematic: { x, y: y + 60 } } });
    const standing = drawn(s.project);
    expect(pinTouches(standing.symbols.find((sym) => sym.part.id === 'R1')!, standing.symbols, standing.nets)).toEqual([]);
    const sym = standing.symbols.find((item) => item.part.id === 'R1')!;
    const turned = { ...sym, y, layout: symbolLayout(sym.def, undefined, false, 90) };
    const touches = pinTouches(turned, standing.symbols, standing.nets);
    expect(touches.map((touch) => [pinKey(touch.pin), touch.on, touch.label])).toEqual([['R1.1', 'wire', 'LINK'], ['R1.2', 'wire', 'LINK']]);

    const cap = String(s.run({ type: 'part.add', moduleId: TANTALUM, boardId: 'PCB1' }).id);
    s.run({ type: 'schematic.move', id: cap, x: 300, y: 600, rotation: 180, connect: [] });
    const layout = partSymbolLayout(s.project, lookup, s.part(cap))!;
    expect(layout.byId['1']).toMatchObject({ x: 40, y: 60, side: 'bottom' });
    expect(layout.byId['1'].pin.name).toBe('+');
  });
});
