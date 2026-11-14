import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { runChecks } from './checks';
import { applyCommand, type Command } from './commands';
import { groupCounts } from './groups';
import { createProject, makeLookup, normalizeProject } from './project';
import { isRouted, routeLine, routeWorld } from './routes';
import type { ModuleLookup, Project, RoutePoint } from './types';
import { wireLine } from './wires';

const library: ModuleLookup = (id) => BUILTIN_CATALOG.find((m) => m.id === id);
const LEAD = 'wire.servo-lead.22awg';
const block = { id: 'test.block', name: 'Block', geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 10] } }] }, ports: [{ id: 'top', kind: 'face', position: [0, 0, 5], axis: [0, 0, 1] }] };

/** Two blocks 100 mm apart along X, and whatever else the commands add. */
function build(...cmds: Command[]): { project: Project; lookup: ModuleLookup } {
  let project = createProject('Wires');
  const all: Command[] = [{ type: 'module.define', module: block }, { type: 'part.add', moduleId: 'test.block', position: [0, 0, 0] }, { type: 'part.add', moduleId: 'test.block', position: [100, 0, 0] }, ...cmds];
  for (const cmd of all) project = applyCommand(project, cmd, library).project;
  return { project, lookup: makeLookup(project, library) };
}
const ids = (project: Project) => project.parts.map((p) => p.id);
const lead = (route: RoutePoint[]): Command => ({ type: 'part.add', moduleId: LEAD, route });

describe('the line of a wire', () => {
  it('is straight between two points', () => {
    const line = routeLine([[0, 0, 0], [100, 0, 0]], 8);
    expect(line.length_mm).toBe(100);
    expect(line.tightest_bend_mm).toBeNull();
    expect(line.samples).toHaveLength(2);
  });

  it('turns a corner as an arc of the radius it is laid with', () => {
    const line = routeLine([[0, 0, 0], [50, 0, 0], [50, 50, 0]], 10);
    expect(line.tightest_bend_mm).toBe(10);
    // Two runs of 40 mm and a quarter circle of radius 10.
    expect(line.length_mm).toBeCloseTo(80 + (Math.PI * 10) / 2, 0);
    // The arc touches neither the corner point nor leaves the plane.
    expect(line.samples.every((p) => Math.hypot(p[0] - 50, p[1]) > 4 && p[2] === 0)).toBe(true);
  });

  it('bends tighter where the runs are too short for the arc, and says so', () => {
    // 6 mm of run on one side of a right angle: the arc cannot be wider than that.
    const line = routeLine([[0, 0, 0], [6, 0, 0], [6, 50, 0]], 10);
    expect(line.tightest_bend_mm).toBe(6);
    // A run between two corners is shared by both.
    expect(routeLine([[0, 0, 0], [50, 0, 0], [50, 8, 0], [100, 8, 0]], 10).tightest_bend_mm).toBe(4);
  });
});

describe('wires as parts', () => {
  it('lays a wire through places on other parts and counts it as wiring', () => {
    const { project, lookup } = build(lead([{ partId: 'P1', port: 'top' }, { partId: 'P1', at: [0, 0, 40] }, { partId: 'P2', at: [0, 0, 40] }, { partId: 'P2', port: 'top' }]));
    const wire = project.parts.find(isRouted)!;
    expect(wire.id).toBe('W1');
    expect(groupCounts(project, lookup).wiring).toBe(1);
    expect(routeWorld(project, lookup, wire)).toEqual([[0, 0, 5], [0, 0, 40], [100, 0, 40], [100, 0, 5]]);
    const line = wireLine(project, lookup, wire, lookup(LEAD)!);
    // Up 35, across 100, down 35, with two corners of the lead's own radius (7.5 mm) cut off.
    expect(line.tightest_bend_mm).toBe(7.5);
    expect(line.length_mm).toBeCloseTo(170 - 4 * 7.5 + Math.PI * 7.5, 0);
    expect(runChecks(project, lookup).filter((i) => i.code.startsWith('wire.'))).toEqual([]);
  });

  it('follows the parts it is tied to', () => {
    const { project, lookup } = build(lead([{ partId: 'P1', port: 'top' }, { partId: 'P2', port: 'top' }]));
    const wire = project.parts.find(isRouted)!;
    expect(wireLine(project, lookup, wire, lookup(LEAD)!).length_mm).toBe(100);
    // The project moves the part…
    const moved = applyCommand(project, { type: 'part.update', id: 'P2', patch: { position: [100, 0, 100] } }, library).project;
    expect(wireLine(moved, lookup, moved.parts.find(isRouted)!, lookup(LEAD)!).length_mm).toBeCloseTo(Math.hypot(100, 100), 1);
    // …or a preview of a pose does, without touching the project.
    const posed = wireLine(project, lookup, wire, lookup(LEAD)!, (id) => (id === 'P2' ? { position: [0, 200, 0], rotation: [0, 0, 0] } : undefined));
    expect(posed.length_mm).toBe(200);
  });

  it('reports a corner tighter than the wire allows', () => {
    const { project, lookup } = build(lead([{ partId: 'P1', at: [0, 0, 0] }, { partId: 'P1', at: [3, 0, 0] }, { partId: 'P1', at: [3, 40, 0] }]));
    const issue = runChecks(project, lookup).find((i) => i.code === 'wire.bend')!;
    expect(issue.parts).toEqual(['W1']);
    expect(issue.message).toMatch(/corner of 3 mm radius.*tighter than 6 mm/);
  });

  it('refuses a route that is not one', () => {
    const { project } = build();
    const add = (cmd: Command) => () => applyCommand(project, cmd, library);
    expect(add(lead([{ partId: 'P1' }]))).toThrow(/at least two points/);
    expect(add(lead([{ partId: 'P1' }, { partId: 'P9' }]))).toThrow(/"P9" does not exist/);
    expect(add(lead([{ partId: 'P1', port: 'side' }, { partId: 'P2' }]))).toThrow(/no port "side"/);
    expect(add(lead([{ partId: 'P1', pin: 'D1' }, { partId: 'P2' }]))).toThrow(/no pin "D1"/);
    expect(add({ type: 'part.add', moduleId: 'test.block', route: [{ partId: 'P1' }, { partId: 'P2' }] })).toThrow(/not a wire/);
  });

  it('cannot be moved like a solid part, only laid along another route', () => {
    const { project, lookup } = build(lead([{ partId: 'P1' }, { partId: 'P2' }]));
    expect(() => applyCommand(project, { type: 'part.update', id: 'W1', patch: { position: [1, 2, 3] } }, library)).toThrow(/is a wire/);
    const { project: relaid, result } = applyCommand(project, { type: 'wire.route', id: 'W1', route: [{ partId: 'P1' }, { partId: 'P1', at: [0, 0, 60] }, { partId: 'P2' }] }, library);
    expect(result).toMatchObject({ id: 'W1', from: 'P1', to: 'P2', ties: 3 });
    expect(wireLine(relaid, lookup, relaid.parts.find(isRouted)!, lookup(LEAD)!).length_mm).toBeGreaterThan(160);
    expect(() => applyCommand(project, { type: 'wire.route', id: 'P1', route: [{ partId: 'P1' }, { partId: 'P2' }] }, library)).toThrow(/not a wire/);
    // A wire is not tied to another wire.
    expect(() => applyCommand(project, lead([{ partId: 'P1' }, { partId: 'W1' }]), library)).toThrow(/is a wire itself/);
  });

  it('goes when the parts it was tied to go, in a command and in a loaded file', () => {
    const { project } = build({ type: 'part.add', moduleId: 'test.block', position: [50, 0, 60] }, lead([{ partId: 'P1' }, { partId: 'P3' }, { partId: 'P2' }]));
    // A part it was only tied to on the way: the wire stays, without that tie.
    const untied = applyCommand(project, { type: 'part.remove', ids: ['P3'] }, library).project;
    expect(untied.parts.find(isRouted)!.route).toEqual([{ partId: 'P1' }, { partId: 'P2' }]);
    // A wire joins two things: with the part at one end gone, so is the wire.
    expect(ids(applyCommand(project, { type: 'part.remove', ids: ['P2'] }, library).project)).toEqual(['P1', 'P3']);
    const file = structuredClone(project) as any;
    file.parts.find((p: any) => p.id === 'W1').route = [{ partId: 'P1' }, { partId: 'ghost' }];
    expect(ids(normalizeProject(file))).toEqual(['P1', 'P2', 'P3']);
  });

  it('is copied with a sub-assembly onto the copies of the parts it was tied to', () => {
    const start = build({ type: 'assembly.create', name: 'Arm', partIds: ['P2'] });
    const armId = start.project.assemblies[0].id;
    const wired = applyCommand(start.project, { type: 'part.add', moduleId: LEAD, assemblyId: armId, route: [{ partId: 'P1' }, { partId: 'P2', port: 'top' }] }, library).project;
    // A wire belongs to no sub-assembly, whatever was asked: it is copied with the one that holds the part it ends on.
    expect(wired.parts.find(isRouted)!.assemblyId).toBeUndefined();
    const copied = applyCommand(wired, { type: 'assembly.duplicate', id: armId, translate: [0, 50, 0] }, library).project;
    const wires = copied.parts.filter(isRouted);
    expect(wires).toHaveLength(2);
    const copyOfP2 = copied.parts.find((p) => p.moduleId === 'test.block' && !['P1', 'P2'].includes(p.id))!;
    // The end on the arm follows the copy; the end on the body, outside the group, stays on the same part.
    expect(wires[1].route).toEqual([{ partId: 'P1' }, { partId: copyOfP2.id, port: 'top' }]);
  });
});
