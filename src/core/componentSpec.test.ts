import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { componentId, componentModule, componentOf, isComponent, componentProblems, KEEP_FOOTPRINT, padMatch, readPinList, type ComponentFootprint, type ComponentSpec } from './componentSpec';
import { makeLookup, createProject, normalizeModule } from './project';
import type { ModuleLookup } from './types';

const nothing: ModuleLookup = () => undefined;

/** An 8-pin chip with an exposed pad (pad 9, in two pieces) as KiCad's footprints read: pads named by their numbers. */
const soic: ComponentFootprint = {
  id: 'Package_SO:Test-8-1EP', mount: 'smd',
  footprint: {
    width: 6, height: 5, name: 'Test-8-1EP',
    pads: [...[1, 2, 3, 4].map((n) => ({ number: String(n), pinId: String(n), at: [-2.7, 2.6 - n * 1.27] as [number, number], size: [1.5, .6] as [number, number], drill: 0, shape: 'rect' as const })),
      ...[5, 6, 7, 8].map((n) => ({ number: String(n), pinId: String(n), at: [2.7, (n - 4) * 1.27 - 2.6] as [number, number], size: [1.5, .6] as [number, number], drill: 0, shape: 'rect' as const })),
      { number: '9', pinId: '9', at: [0, .5] as [number, number], size: [2, 1] as [number, number], drill: 0, shape: 'rect' as const },
      { number: '9_2', pinId: '9', at: [0, -.5] as [number, number], size: [2, 1] as [number, number], drill: 0, shape: 'rect' as const }],
  },
};

const sensor = (): ComponentSpec => ({
  name: 'TMP117 breakout', prefix: 'U', category: 'sensor', description: 'Temperature sensor on I2C.',
  pins: readPinList('Pin\tName\tType\n1\tSCL\tinput\n2\tGND\n3\tALERT\toutput\n4\tADD0\tinput\n5\tV+\tpower\n6\tSDA\tio\n7\tNC\tpassive\n8\tNC2\tpassive'),
  footprint: 'Package_SO:Test-8-1EP',
});

describe('a component defined from nothing (brief 166, S3e)', () => {
  it('reads a pasted pin list: headings skipped, kinds read or worked out from the names, sides as a DIP draws them', () => {
    const pins = readPinList('Pin, Name\n1, VCC\n2, GND\n3, OUT, output\n4, EN\n5, IN, input, top');
    expect(pins.map((pin) => pin.number)).toEqual(['1', '2', '3', '4', '5']);
    expect(pins.map((pin) => pin.kind)).toEqual(['power_in', 'ground', 'output', 'io', 'input']);
    expect(pins.map((pin) => pin.side)).toEqual(['left', 'left', 'left', 'right', 'top']);
    expect(readPinList('1 A\n2 B')).toEqual([{ number: '1', name: 'A', kind: 'io', side: 'left' }, { number: '2', name: 'B', kind: 'io', side: 'right' }]);
  });

  it('becomes a module whose pins are its numbers, joined to the footprint\'s pads of those numbers', () => {
    const def = componentModule(sensor(), 'component.tmp117-breakout', soic);
    expect(() => normalizeModule(def, 'project')).not.toThrow();
    expect(def.pins!.map((pin) => [pin.id, pin.name, pin.kind, pin.side])).toEqual([
      ['1', 'SCL', 'input', 'left'], ['2', 'GND', 'ground', 'left'], ['3', 'ALERT', 'output', 'left'], ['4', 'ADD0', 'input', 'left'],
      ['5', 'V+', 'power_in', 'right'], ['6', 'SDA', 'io', 'right'], ['7', 'NC', 'passive', 'right'], ['8', 'NC2', 'passive', 'right']]);
    expect(def.refPrefix).toBe('U');
    expect(def.schematicPinOrder).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    // The exposed pad has no pin 9: left out, its two pieces with it.
    expect(def.footprint!.pads!.map((pad) => pad.pinId)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(def.pins![0].pos).toEqual([-2.7, 1.33]);
    expect(def.specs.kicad_footprint).toBe('Package_SO:Test-8-1EP');
    expect(padMatch(sensor().pins, ['1', '2', '3', '4', '5', '6', '7', '8', '9'])).toEqual({ bare: [], spare: ['9'] });
  });

  it('says what is wrong in words, and is never made so', () => {
    const bad: ComponentSpec = { ...sensor(), name: ' ', prefix: 'u1', pins: [{ number: '1', name: 'A', kind: 'io', side: 'left' }, { number: '1', name: 'B', kind: 'io', side: 'left' }, { number: 'a b', name: 'C', kind: 'io', side: 'left' }] };
    expect(componentProblems(bad)).toEqual(['It needs a name.', 'Its designator starts with 1 to 4 capital letters (U, J, Q …).', 'Pin 1 is there twice.', 'Pin 3: its number “a b” is letters, digits, _, + or -, at most 16.']);
    expect(() => componentModule(bad, 'component.x')).toThrow(/needs a name/);
    expect(componentProblems({ name: 'x' } as unknown as ComponentSpec)).toHaveLength(1);
  });

  it('is read back as it is drawn, and edited it keeps what else it says', () => {
    const def = { ...componentModule(sensor(), 'component.tmp117-breakout', soic), datasheet: 'https://example.com/tmp117.pdf' };
    def.pins![0].functions = ['I2C_SCL'];
    const back = componentOf(def);
    expect(back).toEqual({ ...sensor(), footprint: KEEP_FOOTPRINT });
    // Pin 8 gone, pin 1 renamed, the footprint kept: its pad 8 goes with the pin; pin 1 keeps its function.
    const edited = componentModule({ ...back, pins: back.pins.filter((pin) => pin.number !== '8').map((pin) => (pin.number === '1' ? { ...pin, name: 'SCK' } : pin)) }, def.id, undefined, def);
    expect(edited.pins!.map((pin) => pin.id)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(edited.pins![0]).toMatchObject({ name: 'SCK', functions: ['I2C_SCL'], pos: [-2.7, 1.33] });
    expect(edited.footprint!.pads!.map((pad) => pad.pinId)).not.toContain('8');
    expect(edited.geometry).toEqual(def.geometry);
    expect((edited as typeof def).datasheet).toBe('https://example.com/tmp117.pdf');
    // Without a footprint: none, and a plain block in 3D.
    expect(componentModule({ ...back, footprint: null }, def.id, undefined, def).footprint).toBeUndefined();
  });

  it('edits as a component only a board component drawn as a box', () => {
    const def = componentModule(sensor(), 'component.tmp117-breakout', soic);
    expect(isComponent(def)).toBe(true);
    expect(isComponent({ ...def, electricalRole: 'module' })).toBe(false);
    expect(isComponent({ ...def, category: 'motor' })).toBe(false);
    expect(isComponent({ ...def, schematicSymbol: { kind: 'resistor' } } as typeof def)).toBe(false);
  });

  it('takes an id of its own', () => {
    const taken = new Set(['component.tmp117-breakout']);
    expect(componentId('TMP117 breakout', (id) => taken.has(id))).toBe('component.tmp117-breakout-2');
    expect(componentId('***', () => false)).toBe('component.part');
  });

  it('is defined, placed and changed as one Undo step each, its symbol edit put away and lost pins taken off their nets', () => {
    const module = componentModule(sensor(), 'component.tmp117-breakout', soic);
    let project = applyCommand(createProject(), { type: 'component.define', module, place: { boardId: 'PCB1', schematic: { x: 400, y: 200 } } }, nothing).project;
    const part = project.parts[0];
    expect(part).toMatchObject({ id: 'U1', moduleId: module.id, boardId: 'PCB1', schematic: { x: 400, y: 200 } });
    project = applyCommand(project, { type: 'net.connect', pins: [{ partId: 'U1', pinId: '8' }, { partId: 'U1', pinId: '7' }] }, nothing).project;
    project = applyCommand(project, { type: 'schematic.symbol.set', moduleId: module.id, pins: module.pins!.map((pin) => ({ id: pin.id, side: 'left' as const })) }, nothing).project;
    expect(project.symbolEdits?.[module.id]).toBeDefined();
    const lookup = makeLookup(project, nothing);
    const spec = componentOf(lookup(module.id)!);
    expect(spec.pins.every((pin) => pin.side === 'left')).toBe(true);
    const edited = componentModule({ ...spec, pins: spec.pins.filter((pin) => pin.number !== '8') }, module.id, undefined, project.customModules[0]);
    const after = applyCommand(project, { type: 'component.define', module: edited }, nothing);
    expect(after.result).toMatchObject({ replaced: true, usedBy: ['U1'] });
    expect(after.project.symbolEdits?.[module.id]).toBeUndefined();
    expect(after.project.customModules[0].pins!.every((pin) => pin.side === 'left')).toBe(true);
    // The net of 7 and 8 had two pins: with 8 gone it is no connection, and goes.
    expect(after.project.nets).toEqual([]);
  });
});
