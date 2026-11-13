import { describe, expect, it } from 'vitest';
import { assemblyPath, partsIn } from './assembly';
import { BUILTIN_CATALOG } from './catalog';
import { buildBom } from './checks';
import { applyCommand, type Command } from './commands';
import { createProject, makeLookup, normalizeProject } from './project';
import { buildTemplateModule } from './templates';
import type { Project } from './types';

const library = (id: string) => BUILTIN_CATALOG.find((m) => m.id === id);

/** Applies commands in order and returns the project plus the result of the last one. */
function build(start: Project, ...cmds: Command[]): { project: Project; result: Record<string, any> } {
  let project = start;
  let result: Record<string, any> = {};
  for (const cmd of cmds) ({ project, result } = applyCommand(project, cmd, library));
  return { project, result };
}

const MOTOR = 'motor.stepper.nema17-40';
const BEARING = 'bearing.ball.608zz';
const DRIVER = 'driver.stepper.a4988';
const BATTERY = 'power.battery.lipo-3s-2200';

/** A "leg" (A1) holding a motor, a bearing mated on its shaft and a driver wired to it; a battery outside. */
function leg(): Project {
  return build(
    createProject('test'),
    { type: 'assembly.create', name: 'Leg' },
    { type: 'part.add', moduleId: MOTOR, assemblyId: 'A1', position: [0, 0, 40] },
    { type: 'part.add', moduleId: BEARING, assemblyId: 'A1' },
    { type: 'part.add', moduleId: DRIVER, assemblyId: 'A1', position: [60, 0, 10] },
    { type: 'part.add', moduleId: BATTERY, position: [0, 200, 0] },
    { type: 'mate.create', a: { partId: 'M1', portId: 'shaft' }, b: { partId: 'B1', portId: 'bore' }, offset: 10 },
    { type: 'net.connect', pins: [{ partId: 'DRV1', pinId: '1A' }, { partId: 'M1', pinId: 'A+' }] },
    { type: 'net.connect', pins: [{ partId: 'DRV1', pinId: '1B' }, { partId: 'M1', pinId: 'A-' }], name: 'COIL_A_MINUS' },
    { type: 'net.connect', pins: [{ partId: 'BT1', pinId: '+' }, { partId: 'DRV1', pinId: 'VMOT' }], name: 'VBAT' },
  ).project;
}

describe('assembly hierarchy', () => {
  it('nests sub-assemblies and finds their parts', () => {
    const { project } = build(
      leg(),
      { type: 'assembly.create', name: 'Foot', parentId: 'A1' },
      { type: 'part.add', moduleId: BEARING, assemblyId: 'A2' },
    );
    expect(partsIn(project, 'A1').map((p) => p.id)).toEqual(['M1', 'B1', 'DRV1', 'B2']);
    expect(partsIn(project, 'A1', false).map((p) => p.id)).toEqual(['M1', 'B1', 'DRV1']);
    expect(assemblyPath(project, 'A2').map((a) => a.name)).toEqual(['Leg', 'Foot']);
  });

  it('groups existing parts into a new sub-assembly', () => {
    const { project, result } = build(leg(), { type: 'assembly.create', name: 'Power', partIds: ['BT1'] });
    expect(result.id).toBe('A2');
    expect(project.parts.find((p) => p.id === 'BT1')?.assemblyId).toBe('A2');
  });

  it('refuses to put a sub-assembly inside itself', () => {
    const { project } = build(leg(), { type: 'assembly.create', name: 'Foot', parentId: 'A1' });
    expect(() => applyCommand(project, { type: 'assembly.update', id: 'A1', parentId: 'A2' }, library)).toThrow(/into itself/);
    expect(() => applyCommand(project, { type: 'part.add', moduleId: MOTOR, assemblyId: 'A9' }, library)).toThrow(/does not exist/);
  });
});

describe('moving a sub-assembly', () => {
  it('rotates every part about the pivot and then translates', () => {
    const { project, result } = build(leg(), { type: 'assembly.transform', id: 'A1', rotate: [0, 0, 90], pivot: [0, 0, 0], translate: [0, 0, 5] });
    const driver = project.parts.find((p) => p.id === 'DRV1')!;
    expect(driver.position).toEqual([0, 60, 15]); // was [60, 0, 10]
    expect(driver.rotation[2]).toBeCloseTo(90);
    expect(result.moved).toEqual(expect.arrayContaining(['M1', 'B1', 'DRV1']));
    expect(project.parts.find((p) => p.id === 'BT1')!.position).toEqual([0, 200, 0]); // outside: untouched
  });

  it('carries a part mated onto a member even when it lives outside', () => {
    const { project } = build(leg(), { type: 'assembly.assign', partIds: ['B1'], assemblyId: null });
    const before = project.parts.find((p) => p.id === 'B1')!.position;
    const after = build(project, { type: 'assembly.transform', id: 'A1', translate: [7, 0, 0] }).project.parts.find((p) => p.id === 'B1')!.position;
    expect(after[0] - before[0]).toBeCloseTo(7);
  });
});

describe('duplicating a sub-assembly', () => {
  it('copies parts, nested groups, firmware-free wiring and mates that lie inside', () => {
    const src = build(leg(), { type: 'assembly.create', name: 'Foot', parentId: 'A1' }, { type: 'part.add', moduleId: BEARING, assemblyId: 'A2', position: [0, 0, 100] }).project;
    const { project, result } = build(src, { type: 'assembly.duplicate', id: 'A1', translate: [300, 0, 0], name: 'Leg 2' });

    expect(result.id).toBe('A3');
    expect(project.assemblies.find((a) => a.id === 'A3')).toMatchObject({ name: 'Leg 2' });
    expect(project.assemblies.find((a) => a.id === 'A4')).toMatchObject({ name: 'Foot', parentId: 'A3' });
    expect(result.parts).toEqual({ M1: 'M2', B1: 'B3', DRV1: 'DRV2', B2: 'B4' });

    const m1 = project.parts.find((p) => p.id === 'M1')!;
    const m2 = project.parts.find((p) => p.id === 'M2')!;
    expect(m2.position).toEqual([m1.position[0] + 300, m1.position[1], m1.position[2]]);
    expect(m2.assemblyId).toBe('A3');

    // the mate inside the leg is copied, so the copied bearing follows the copied motor
    expect(project.mates).toHaveLength(2);
    expect(project.mates[1]).toMatchObject({ a: { partId: 'M2', portId: 'shaft' }, b: { partId: 'B3', portId: 'bore' } });

    // nets inside the leg are copied under free names; the net that reaches the battery outside is not
    const names = project.nets.map((n) => n.name);
    expect(names).toEqual(['N$1', 'COIL_A_MINUS', 'VBAT', 'N$2', 'COIL_A_MINUS_2']);
    expect(project.nets.find((n) => n.name === 'VBAT')!.nodes).toHaveLength(2);
  });
});

describe('removing a sub-assembly', () => {
  it('dissolves by default: contents move up one level', () => {
    const src = build(leg(), { type: 'assembly.create', name: 'Foot', parentId: 'A1' }, { type: 'part.add', moduleId: BEARING, assemblyId: 'A2' }).project;
    const { project } = build(src, { type: 'assembly.remove', id: 'A2' });
    expect(project.assemblies.map((a) => a.id)).toEqual(['A1']);
    expect(project.parts.find((p) => p.id === 'B2')!.assemblyId).toBe('A1');
    const top = build(project, { type: 'assembly.remove', id: 'A1' }).project;
    expect(top.parts.every((p) => p.assemblyId === undefined)).toBe(true);
  });

  it('deletes the parts and their wiring when asked', () => {
    const { project } = build(leg(), { type: 'assembly.remove', id: 'A1', deleteParts: true });
    expect(project.parts.map((p) => p.id)).toEqual(['BT1']);
    expect(project.assemblies).toEqual([]);
    expect(project.nets).toEqual([]);
    expect(project.mates).toEqual([]);
  });
});

describe('bill of materials', () => {
  it('separates parts to buy from parts to make, and can be limited to a sub-assembly', () => {
    const plate = buildTemplateModule({ template: 'plate', material: 'pla', name: 'Foot plate' });
    const { project } = build(leg(), { type: 'module.define', module: plate }, { type: 'part.add', moduleId: plate.id, assemblyId: 'A1' });
    const lookup = makeLookup(project, library);

    const all = buildBom(project, lookup);
    expect(all.find((l) => l.moduleId === plate.id)).toMatchObject({ sourcing: 'make', manufacturing: { process: '3d-print', material: 'PLA' } });
    expect(all.find((l) => l.moduleId === BEARING)).toMatchObject({ sourcing: 'buy' });
    expect(all.some((l) => l.moduleId === BATTERY)).toBe(true);

    expect(buildBom(project, lookup, 'A1').some((l) => l.moduleId === BATTERY)).toBe(false);
  });
});

describe('loading a project file', () => {
  it('repairs a broken hierarchy instead of failing', () => {
    const raw = JSON.parse(JSON.stringify(leg()));
    raw.assemblies.push({ id: 'A2', name: 'Loop', parentId: 'A3' }, { id: 'A3', name: 'Loop', parentId: 'A2' }, { id: 'A4', name: 'Orphan', parentId: 'A99' });
    raw.parts[0].assemblyId = 'A77';
    const project = normalizeProject(raw);
    expect(project.parts[0].assemblyId).toBeUndefined();
    expect(project.assemblies.find((a) => a.id === 'A4')!.parentId).toBeUndefined();
    // the loop is cut somewhere: walking up from A2 terminates
    expect(assemblyPath(project, 'A2').length).toBeLessThanOrEqual(2);
    expect(project.assemblies.some((a) => (a.id === 'A2' || a.id === 'A3') && a.parentId === undefined)).toBe(true);
  });

  it('gives old files an empty hierarchy', () => {
    const raw = JSON.parse(JSON.stringify(leg()));
    delete raw.assemblies;
    expect(normalizeProject(raw).assemblies).toEqual([]);
  });
});
