import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, makeLookup, normalizeProject } from './project';
import { SCH, symbolLayout } from './schematic';
import { withSymbolEdit } from './schematicSymbolEdits';
import { standardModule } from './library/standard';
import type { ModuleDef } from './types';

const CHIP: ModuleDef = {
  id: 'test.chip', name: 'Test chip', domain: 'electronic', category: 'controller', specs: {}, geometry: { primitives: [] },
  pins: [
    { id: 'VCC', name: 'VCC', kind: 'power_in', side: 'left' }, { id: 'GND', name: 'GND', kind: 'ground', side: 'left' },
    { id: 'A', name: 'A', kind: 'io', side: 'left' }, { id: 'B', name: 'B', kind: 'io', side: 'right' }, { id: 'C', name: 'C', kind: 'io', side: 'right' },
  ],
};
const library = (id: string) => (id === CHIP.id ? CHIP : standardModule(id));

describe('a box symbol drawn the project\'s way (brief 166, S3c)', () => {
  it('stands pins on top and at the bottom a grid step apart, on the grid, their names down the box, in the order given', () => {
    const def = withSymbolEdit(CHIP, { pins: [{ id: 'VCC', side: 'top' }, { id: 'GND', side: 'bottom' }, { id: 'C', side: 'left' }, { id: 'A', side: 'left' }, { id: 'B', side: 'right' }] });
    const layout = symbolLayout(def);
    const at = (id: string) => layout.byId[id];
    expect(at('VCC')).toMatchObject({ side: 'top', y: -SCH.stub });
    expect(at('GND')).toMatchObject({ side: 'bottom', y: layout.height + SCH.stub });
    for (const id of ['VCC', 'GND', 'A', 'B', 'C']) { expect(Math.abs(at(id).x % SCH.grid)).toBe(0); expect(Math.abs(at(id).y % SCH.grid)).toBe(0); }
    // C before A on the left, as listed; the left pins start under the room the top pin's name takes.
    expect(at('C').y).toBeLessThan(at('A').y);
    expect(at('C').y).toBeGreaterThan(SCH.header);
    // The same edit gives the same module: its layout is kept.
    const edit = { pins: [{ id: 'VCC', side: 'top' as const }] };
    expect(withSymbolEdit(CHIP, edit)).toBe(withSymbolEdit(CHIP, edit));
    expect(withSymbolEdit(CHIP, undefined)).toBe(CHIP);
  });

  it('is one Undo step, lists every pin once, keeps standard symbols their own, travels in the package, and goes back on null', () => {
    const project = createProject('Symbols');
    const lookup = makeLookup(project, library);
    const pins = [{ id: 'VCC', side: 'top' as const }, { id: 'GND', side: 'bottom' as const }, { id: 'A', side: 'left' as const }, { id: 'B', side: 'right' as const }, { id: 'C', side: 'right' as const }];
    const set = applyCommand(project, { type: 'schematic.symbol.set', moduleId: CHIP.id, pins }, lookup);
    expect(set.result).toMatchObject({ sides: { top: 1, bottom: 1, left: 1, right: 2 } });
    const edited = makeLookup(set.project, library)(CHIP.id)!;
    expect(edited.pins!.find((pin) => pin.id === 'VCC')!.side).toBe('top');
    expect(edited.pins!.map((pin) => pin.id)).toEqual(CHIP.pins!.map((pin) => pin.id));
    expect(() => applyCommand(project, { type: 'schematic.symbol.set', moduleId: CHIP.id, pins: pins.slice(1) }, lookup)).toThrow(/VCC is missing/);
    expect(() => applyCommand(project, { type: 'schematic.symbol.set', moduleId: CHIP.id, pins: [...pins, { id: 'Z', side: 'left' }] }, lookup)).toThrow(/no pin Z/);
    expect(() => applyCommand(project, { type: 'schematic.symbol.set', moduleId: 'std.r.0603.10k.1pct', pins: [] }, lookup)).toThrow(/not drawn as a box/);
    const pkg = packProject({ project: set.project, library: [], generator: 'test' });
    const back = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]).project);
    expect(back.symbolEdits).toEqual(set.project.symbolEdits);
    expect(applyCommand(set.project, { type: 'schematic.symbol.set', moduleId: CHIP.id, pins: null }, lookup).project.symbolEdits).toBeUndefined();
  });
});
