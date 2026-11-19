import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { componentModule, readPinList } from './componentSpec';
import { createProject, makeLookup, normalizeModule } from './project';
import { BUNDLE, partSymbolLayout, symbolLayout } from './schematic';
import { sheetFindings } from './schematicConnect';
import { sheetNets, sheetSymbols } from './schematicDrawing';
import { suggestedUnits, unitsOf } from './schematicUnits';
import type { ModuleLookup, Project } from './types';

const library: ModuleLookup = () => undefined;
/** A microcontroller of 24 pins: two ports of eight, supplies and a few others. */
const mcu = componentModule({
  name: 'Test MCU', prefix: 'U', category: 'controller', description: '', footprint: null,
  pins: readPinList([...Array.from({ length: 8 }, (_, i) => `${i + 1} PA${i}`), ...Array.from({ length: 8 }, (_, i) => `${i + 9} PB${i}`), '17 VDD', '18 VSS', '19 VDDA', '20 VSSA', '21 NRST input', '22 BOOT0 input', '23 OSC_IN input', '24 OSC_OUT output'].join('\n')),
}, 'component.test-mcu');

function placed(): Project {
  let project = createProject();
  project = applyCommand(project, { type: 'component.define', module: mcu, place: { boardId: 'PCB1', schematic: { x: 200, y: 200 } } }, library).project;
  return project;
}

describe('a part drawn as sub-components (brief 166, S3g)', () => {
  it('suggests a split: supplies apart, or ports by the letters their names begin with', () => {
    expect(suggestedUnits(mcu, 'power')).toEqual({ names: ['Signals', 'Power'], of: { 17: 2, 18: 2, 19: 2, 20: 2 } });
    const byPrefix = suggestedUnits(mcu, 'prefix')!;
    expect(byPrefix.names).toEqual(['PA', 'PB', 'Other', 'Power']);
    expect(byPrefix.of).toMatchObject({ 9: 2, 16: 2, 21: 3, 24: 3, 17: 4, 20: 4 });
    expect(byPrefix.of[1]).toBeUndefined();
  });

  it('draws each sub-component as a box of its pins, in a row, inside one bundle; every pin once, where its box puts it', () => {
    const split = normalizeModule({ ...mcu, units: ['PA', 'PB', 'Power'], pins: mcu.pins!.map((pin) => ({ ...pin, unit: /^PB/.test(pin.name) ? 2 : /^V/.test(pin.name) ? 3 : undefined })) }, 'project');
    const layout = symbolLayout(split);
    expect(layout.units!.map((unit) => [unit.name, unit.layout.pins.length])).toEqual([['PA', 12], ['PB', 8], ['Power', 4]]);
    expect(layout.pins).toHaveLength(24);
    expect(Object.keys(layout.byId)).toHaveLength(24);
    // In a row: each to the right of the one before, clear of it; the bundle around them all with its band for the name.
    const [a, b, c] = layout.units!;
    expect(b.dx).toBeGreaterThan(a.layout.bounds.x1);
    expect(c.dx).toBeGreaterThan(b.dx + b.layout.body.x1);
    expect(layout.bundle!.y0).toBeLessThan(-BUNDLE.label);
    expect(layout.bundle!.x1).toBeGreaterThan(c.dx + c.layout.body.x1);
    const pb0 = split.pins!.find((pin) => pin.name === 'PB0')!.id;
    expect(layout.byId[pb0].x).toBe(b.layout.byId[pb0].x + b.dx);
    // Placed where the part says, from the first.
    expect(symbolLayout(split, undefined, false, 0, false, { 3: { dx: 0, dy: 600 } }).units![2]).toMatchObject({ dx: 0, dy: 600 });
  });

  it('is split by the project\'s symbol edit, one step, every part following; a sub-component moved alone, the others kept', () => {
    let project = placed();
    const run = (command: Parameters<typeof applyCommand>[1]) => { const outcome = applyCommand(project, command, library); project = outcome.project; return outcome.result; };
    run({ type: 'net.connect', name: 'RESET', pins: [{ partId: 'U1', pinId: '21' }, { partId: 'U1', pinId: '1' }] });
    expect(run({ type: 'schematic.symbol.units', moduleId: mcu.id, units: suggestedUnits(mcu, 'prefix') })).toMatchObject({ units: ['PA', 'PB', 'Other', 'Power'], parts: ['U1'] });
    const lookup = () => makeLookup(project, library);
    const layout = partSymbolLayout(project, lookup(), project.parts[0])!;
    expect(layout.units).toHaveLength(4);
    // The PB box moved down on its own: PA stays, the part's place is the PA box's.
    const pb = layout.units![1];
    run({ type: 'schematic.unit.move', id: 'U1', unit: 2, x: 200, y: 800 });
    const after = partSymbolLayout(project, lookup(), project.parts[0])!;
    expect(project.parts[0].schematic).toMatchObject({ x: 200, y: 200, units: { 2: { dx: 0, dy: 600 }, 3: { dx: layout.units![2].dx, dy: 0 } } });
    expect(after.units![1]).toMatchObject({ dx: 0, dy: 600 });
    expect(after.units![1].dx).not.toBe(pb.dx);
    // Moving the first moves the part, and the others stay where they stood on the sheet.
    run({ type: 'schematic.unit.move', id: 'U1', unit: 1, x: 100, y: 200 });
    expect(project.parts[0].schematic).toMatchObject({ x: 100, units: { 2: { dx: 100, dy: 600 } } });
    // A copy stands as the original: its sub-components where the original's are, from its own first box.
    const copied = run({ type: 'schematic.copy', ids: ['U1'], at: { x: 3000, y: 200 } }) as { ids: string[] };
    expect(project.parts.find((part) => part.id === copied.ids[0])!.schematic!.units).toEqual(project.parts[0].schematic!.units);
    run({ type: 'part.remove', ids: copied.ids } as Parameters<typeof applyCommand>[1]);
    // Nothing a box shows rests on another's pins or wires.
    const symbols = sheetSymbols(project, lookup(), true, null);
    expect(sheetFindings(symbols, sheetNets(project, lookup(), symbols))).toEqual([]);
    // A symbol edit of sides keeps the split; one box again, and the places of the sub-components go with it on the next split.
    run({ type: 'schematic.symbol.set', moduleId: mcu.id, pins: mcu.pins!.map((pin) => ({ id: pin.id, side: 'left' as const })) });
    expect(project.symbolEdits?.[mcu.id]?.units?.names).toHaveLength(4);
    run({ type: 'schematic.symbol.units', moduleId: mcu.id, units: { names: [], of: {} } });
    expect(partSymbolLayout(project, lookup(), project.parts[0])!.units).toBeUndefined();
    expect(unitsOf(lookup()(mcu.id)!)).toEqual({ names: [], of: {} });
  });

  it('refuses a split that is not one, with why', () => {
    const project = placed();
    expect(() => applyCommand(project, { type: 'schematic.symbol.units', moduleId: mcu.id, units: { names: ['A', 'B', 'C'], of: { 1: 2 } } }, library)).toThrow(/C has no pin/);
    expect(() => applyCommand(project, { type: 'schematic.symbol.units', moduleId: mcu.id, units: { names: ['A', 'B'], of: { 99: 2 } } }, library)).toThrow(/no pin 99/);
    expect(() => applyCommand(project, { type: 'schematic.symbol.units', moduleId: mcu.id, units: { names: ['A'], of: {} } }, library)).toThrow(/2 to 32 names/);
    expect(() => applyCommand(project, { type: 'schematic.unit.move', id: 'U1', unit: 2, x: 0, y: 0 }, library)).toThrow(/one box/);
  });
});
