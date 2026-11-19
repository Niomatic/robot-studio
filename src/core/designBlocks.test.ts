import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { componentModule, readPinList } from './componentSpec';
import { blockSummary, designBlockOf, readDesignBlock, type DesignBlock } from './designBlocks';
import { createProject, makeLookup } from './project';
import type { ModuleLookup, Project } from './types';

const library: ModuleLookup = () => undefined;
const sensor = componentModule({ name: 'Light sensor', prefix: 'U', category: 'sensor', description: '', footprint: null, pins: readPinList('1 VCC\n2 GND\n3 OUT output\n4 EN input') }, 'component.light-sensor');

/** A sensor with a pull-up on its output and its ground, drawn by hand, on a fresh project. */
function source(): { project: Project; ids: string[] } {
  let project = createProject('Source robot');
  const run = (command: Command) => { const outcome = applyCommand(project, command, library); project = outcome.project; return outcome.result; };
  run({ type: 'component.define', module: sensor, place: { boardId: 'PCB1', schematic: { x: 400, y: 300 } } });
  run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1', schematic: { x: 700, y: 300 } });
  run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1', schematic: { x: 900, y: 300 } });
  run({ type: 'net.connect', name: 'LIGHT', pins: [{ partId: 'U1', pinId: '3' }, { partId: 'R1', pinId: '1' }], via: [[600, 260]] });
  run({ type: 'net.connect', pins: [{ partId: 'U1', pinId: '4' }, { partId: 'R2', pinId: '1' }] });
  // Ground for the sensor only, and a net to a part left out of the block.
  run({ type: 'net.connect', pins: [{ partId: 'U1', pinId: '2' }, { partId: 'R2', pinId: '2' }] });
  run({ type: 'part.update', id: 'R1', patch: { schematic: { x: 700, y: 300, rotation: 90 } } });
  return { project, ids: ['U1', 'R1'] };
}

describe('a design block (brief 166, S3f)', () => {
  it('holds its symbols where they stand to each other, the connections among them, its supplies by name and the modules a project may lack', () => {
    const { project, ids } = source();
    const block = designBlockOf(project, makeLookup(project, library), ids, { name: 'Light sensor with pull-up', description: 'A sensor and its pull-up.' });
    expect(block.id).toBe('light-sensor-with-pull-up');
    expect(block.modules.map((def) => def.id)).toEqual(['component.light-sensor']);
    expect(block.parts.map((part) => [part.id, part.moduleId])).toEqual([['U1', 'component.light-sensor'], ['R1', 'std.r.0603.10k.1pct']]);
    expect(block.parts[1].schematic.rotation).toBe(90);
    expect(Math.min(...block.parts.map((part) => part.schematic.x))).toBeGreaterThanOrEqual(0);
    const light = block.nets.find((net) => net.name === 'LIGHT')!;
    expect(light.pins).toEqual([{ partId: 'U1', pinId: '3' }, { partId: 'R1', pinId: '1' }]);
    expect(light.wires).toHaveLength(1);
    // The ground is a supply joined by name; the connection to R2, left out, is not kept.
    expect(block.nets.filter((net) => net.supply).map((net) => [net.name, net.pins])).toEqual([['GND', [{ partId: 'U1', pinId: '2' }]]]);
    expect(block.nets).toHaveLength(2);
    expect(blockSummary(block)).toMatchObject({ parts: 2, connections: 1, supplies: ['GND'], carries: 1 });
    // A block read back from a file is the same block.
    expect(readDesignBlock(JSON.parse(JSON.stringify(block)))).toEqual(block);
  });

  it('is placed in another project as one step: new designators, its connections and drawn wires, its modules, its supplies joined by name', () => {
    const { project: from, ids } = source();
    const block = designBlockOf(from, makeLookup(from, library), ids, { name: 'Light sensor with pull-up' });
    let target = createProject('Another robot');
    target = applyCommand(target, { type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1', schematic: { x: 100, y: 100 } }, library).project;
    const placed = applyCommand(target, { type: 'schematic.block.place', block, boardId: 'PCB1', sheetId: 'SCH1', at: { x: 1000, y: 600 } }, library);
    expect(placed.result).toMatchObject({ ids: ['U1', 'R2'], parts: { U1: 'U1', R1: 'R2' }, nets: ['LIGHT'], unjoined: ['U1.2 (GND)'], defined: ['component.light-sensor'], at: [1000, 600] });
    const p = placed.project;
    expect(p.customModules.map((def) => def.id)).toEqual(['component.light-sensor']);
    const light = p.nets.find((net) => net.name === 'LIGHT')!;
    expect(light.nodes).toEqual([{ partId: 'U1', pinId: '3' }, { partId: 'R2', pinId: '1' }]);
    // The drawn run moved with the block: its bend is as far from the symbols as it was.
    const bendBefore = from.schematicWires![from.nets.find((net) => net.name === 'LIGHT')!.id][0].via[0];
    const bendAfter = p.schematicWires![light.id][0].via[0];
    const u1 = (q: Project) => q.parts.find((part) => part.moduleId === 'component.light-sensor')!.schematic!;
    expect([bendAfter[0] - u1(p).x, bendAfter[1] - u1(p).y]).toEqual([bendBefore[0] - u1(from).x, bendBefore[1] - u1(from).y]);
    expect(p.parts.find((part) => part.id === 'R2')!.schematic!.rotation).toBe(90);

    // Placed again where there is a ground: its pin joins that ground, its own net is named anew, the module is the same one.
    const grounded = applyCommand(p, { type: 'net.connect', name: 'GND', pins: [{ partId: 'U1', pinId: '2' }, { partId: 'R1', pinId: '2' }] }, library).project;
    const again = applyCommand(grounded, { type: 'schematic.block.place', block, boardId: 'PCB1', sheetId: 'SCH1' }, library);
    expect(again.result).toMatchObject({ ids: ['U2', 'R3'], nets: ['LIGHT_2'], joined: ['GND'] });
    expect(again.result.defined).toBeUndefined();
    expect(again.project.nets.find((net) => net.name === 'GND')!.nodes).toContainEqual({ partId: 'U2', pinId: '2' });
    expect(again.project.customModules).toHaveLength(1);
  });

  it('keeps a different module of the same id apart, and refuses a part whose module no one has', () => {
    const { project: from, ids } = source();
    const block = designBlockOf(from, makeLookup(from, library), ids, { name: 'Light sensor' });
    const other = componentModule({ name: 'Light sensor', prefix: 'U', category: 'sensor', description: 'Another one.', footprint: null, pins: readPinList('1 A\n2 B') }, 'component.light-sensor');
    const target = applyCommand(createProject(), { type: 'module.define', module: other }, library).project;
    const placed = applyCommand(target, { type: 'schematic.block.place', block, boardId: 'PCB1', sheetId: 'SCH1' }, library);
    expect(placed.result.renamed).toEqual({ 'component.light-sensor': 'component.light-sensor-2' });
    expect(placed.project.parts.find((part) => part.id === 'U1')!.moduleId).toBe('component.light-sensor-2');
    const lacking: DesignBlock = { ...block, modules: [] };
    expect(() => applyCommand(createProject(), { type: 'schematic.block.place', block: lacking, boardId: 'PCB1' }, library)).toThrow(/component\.light-sensor, which this project and the libraries here do not have/);
  });

  it('refuses a block that is not one, with why', () => {
    const { project: from, ids } = source();
    const block = designBlockOf(from, makeLookup(from, library), ids, { name: 'x' });
    expect(() => readDesignBlock({ ...block, format: 2 })).toThrow(/format 2/);
    expect(() => readDesignBlock({ ...block, nets: [{ pins: [{ partId: 'Q9', pinId: '1' }, { partId: 'U1', pinId: '1' }] }] })).toThrow(/pin of a part of the block/);
    expect(() => readDesignBlock({ ...block, parts: [] })).toThrow(/1 to 500 parts/);
    expect(() => designBlockOf(from, makeLookup(from, library), ['U1', 'U1'], { name: 'x' })).toThrow(/twice/);
    expect(() => designBlockOf(from, makeLookup(from, library), ['U1'], { name: ' ' })).toThrow(/name/);
  });
});
