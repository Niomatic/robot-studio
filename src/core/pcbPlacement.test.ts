import { expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { emptyBoardLayout } from './boards';
import { createProject, normalizeProject } from './project';
import { samePcbPlacement } from './pcbPlacement';
import { packProject, unpackProject } from './package';
import { attachPcbZoneFill, currentPcbZoneFill, normalizePcbZone, pcbZoneFillSource, pcbZoneFillStatus, type PcbZoneFill } from './pcbZones';
import type { ModuleDef } from './types';

const module: ModuleDef = { id: 'test.header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: 'Signal', kind: 'passive', pos: [0, 0] }], footprint: { width: 5, height: 5 } };
const lookup = () => module;
function fixture() {
  const project = createProject('Position lock');
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'SIGNAL', nodes: project.parts.map((part) => ({ partId: part.id, pinId: '1' })) }];
  project.pcb.placements = { J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' } };
  return project;
}

it('requires an explicit unlock before moving, rotating, flipping or unplacing a locked component', () => {
  const source = fixture(), locked = applyCommand(source, { type: 'pcb.placement.lock', partId: 'J1', locked: true, expected: source.pcb.placements.J1 }, lookup).project;
  const before = structuredClone(locked), placement = locked.pcb.placements.J1;
  const changes: Command[] = [
    { type: 'pcb.place', partId: 'J1', ...placement, x: 11 },
    { type: 'pcb.place', partId: 'J1', ...placement, rotation: 90 },
    { type: 'pcb.place', partId: 'J1', ...placement, side: 'bottom' },
    { type: 'pcb.unplace', partId: 'J1' },
  ];
  for (const command of changes) expect(() => applyCommand(locked, command, lookup)).toThrow(/locked/);
  expect(locked).toEqual(before);
  expect(applyCommand(locked, { type: 'pcb.place', partId: 'J1', x: 10, y: 20 }, lookup).project.pcb.placements.J1).toEqual(placement);
  const unlocked = applyCommand(locked, { type: 'pcb.placement.lock', partId: 'J1', locked: false, expected: placement }, lookup).project;
  expect(unlocked.pcb.placements.J1.locked).toBeUndefined();
  expect(applyCommand(unlocked, { type: 'pcb.place', partId: 'J1', x: 11, y: 20, rotation: 90, side: 'bottom' }, lookup).project.pcb.placements.J1).toEqual({ x: 11, y: 20, rotation: 90, side: 'bottom' });
});

it('invalidates a captured drag or lock edit after another actor changes the placement lock or pose', () => {
  const source = fixture(), expected = source.pcb.placements.J1;
  const locked = applyCommand(source, { type: 'pcb.placement.lock', partId: 'J1', locked: true }, lookup).project;
  expect(() => applyCommand(locked, { type: 'pcb.place', partId: 'J1', x: 11, y: 20, expected }, lookup)).toThrow(/lock changed/);
  expect(() => applyCommand(locked, { type: 'pcb.placement.lock', partId: 'J1', locked: false, expected }, lookup)).toThrow(/lock changed/);
  const moved = applyCommand(source, { type: 'pcb.place', partId: 'J1', x: 12, y: 20 }, lookup).project;
  expect(() => applyCommand(moved, { type: 'pcb.placement.lock', partId: 'J1', locked: true, expected }, lookup)).toThrow(/moved/);
  expect(samePcbPlacement(expected, { ...expected, locked: false })).toBe(true);
  expect(samePcbPlacement(expected, { ...expected, locked: true })).toBe(false);
});

it('retains a locked pose through bulk autoplace and complete copper replacement', () => {
  const source = fixture();
  source.parts.push({ id: 'J3', name: 'New', moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] });
  const locked = applyCommand(source, { type: 'pcb.placement.lock', partId: 'J1', locked: true }, lookup).project;
  const placed = applyCommand(locked, { type: 'pcb.autoplace' }, lookup).project;
  expect(placed.pcb.placements.J1).toEqual(locked.pcb.placements.J1);
  expect(placed.pcb.placements.J3).toBeDefined();
  const routed = applyCommand(placed, { type: 'pcb.route.set', traces: [{ net: 'SIGNAL', layer: 'top', width: .25, points: [[10, 20], [40, 20]] }], vias: [] }, lookup).project;
  expect(routed.pcb.placements).toEqual(placed.pcb.placements);
});

it('scopes a lock to its placed board and rejects invalid lock input or stale project identities', () => {
  const project = fixture(), auxiliary = emptyBoardLayout();
  auxiliary.placements.J2 = project.pcb.placements.J2; delete project.pcb.placements.J2;
  project.parts[1].boardId = 'PCB2';
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Auxiliary', pcb: auxiliary }];
  expect(() => applyCommand(project, { type: 'pcb.placement.lock', boardId: 'PCB1', partId: 'J2', locked: true }, lookup)).toThrow(/must be placed/);
  expect(() => applyCommand(project, { type: 'pcb.placement.lock', projectId: 'stale', boardId: 'PCB2', partId: 'J2', locked: true }, lookup)).toThrow(/project changed/);
  expect(() => applyCommand(project, { type: 'pcb.placement.lock', boardId: 'PCB2', partId: 'J2', locked: 'true' as never }, lookup)).toThrow(/true or false/);
  const locked = applyCommand(project, { type: 'pcb.placement.lock', boardId: 'PCB2', partId: 'J2', locked: true }, lookup).project;
  expect(locked.boards![1].pcb!.placements.J2.locked).toBe(true);
  expect(locked.pcb.placements.J1.locked).toBeUndefined();
  expect(normalizeProject(structuredClone(locked)).boards![1].pcb!.placements.J2.locked).toBe(true);
});

it('preserves durable lock data in packages and leaves older placements unlocked', () => {
  const old = fixture();
  expect(normalizeProject(structuredClone(old)).pcb.placements.J1.locked).toBeUndefined();
  const locked = applyCommand(old, { type: 'pcb.placement.lock', partId: 'J1', locked: true }, lookup).project;
  const pkg = packProject({ project: locked, library: [module], generator: 'lock-test' });
  const loaded = normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project);
  expect(loaded.pcb.placements.J1.locked).toBe(true);
  expect(loaded.pcb.placements.J2.locked).toBeUndefined();
  const invalid = structuredClone(old); invalid.pcb.placements.J1.locked = 'true' as never;
  expect(() => normalizeProject(invalid)).toThrow(/invalid PCB layout/);
});

it('atomically locks and unlocks every placed component while keeping its pose and all copper', () => {
  const source = fixture(); source.pcb.placements.J1.locked = true;
  source.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[10, 20], [40, 20]] }];
  source.pcb.vias = [{ id: 'V1', netId: 'N1', at: [20, 20], drill: .4, diameter: .8 }];
  source.parts.push({ ...source.parts[0], id: 'J3', name: 'Unplaced' });
  const before = structuredClone(source), expected = structuredClone(source.pcb.placements);
  const result = applyCommand(source, { type: 'pcb.placements.lock', locked: true, expected }, lookup), locked = result.project;
  expect(result.result).toMatchObject({ boardId: 'PCB1', count: 2, partIds: ['J1', 'J2'], locked: true });
  expect(locked.pcb.placements).toEqual({ J1: { ...expected.J1, locked: true }, J2: { ...expected.J2, locked: true } });
  expect(locked.pcb.placements.J3).toBeUndefined(); expect(locked.pcb.traces).toEqual(source.pcb.traces); expect(locked.pcb.vias).toEqual(source.pcb.vias); expect(source).toEqual(before);
  expect(() => applyCommand(locked, { type: 'pcb.place', partId: 'J2', x: 41, y: 20 }, lookup)).toThrow(/locked/);
  const unlocked = applyCommand(locked, { type: 'pcb.placements.lock', locked: false, expected: locked.pcb.placements }, lookup).project;
  expect(unlocked.pcb.placements).toEqual({ J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' } });
  expect(unlocked.pcb.traces).toEqual(source.pcb.traces); expect(unlocked.pcb.vias).toEqual(source.pcb.vias);
});

it('rejects stale complete-placement snapshots and malformed bulk lock input without partial changes', () => {
  const source = fixture(), before = structuredClone(source), snapshot = source.pcb.placements;
  const stale = [
    {}, { J1: snapshot.J1 }, { ...snapshot, J3: snapshot.J1 }, { J1: snapshot.J1, J3: snapshot.J2 },
    ...([{ x: 11 }, { rotation: 90 }, { side: 'bottom' }, { locked: true }] as const).map((change) => ({ ...snapshot, J2: { ...snapshot.J2, ...change } })),
  ];
  for (const expected of stale) expect(() => applyCommand(source, { type: 'pcb.placements.lock', locked: true, expected: expected as typeof snapshot }, lookup)).toThrow(/changed since/);
  const malformed = [null, [], 'placements', { ...snapshot, J2: null }, { ...snapshot, J2: { x: 40, y: 20, side: 'top' } }, { ...snapshot, J2: { ...snapshot.J2, locked: 'true' } }, { ...snapshot, J2: { ...snapshot.J2, x: Infinity } }, { ...snapshot, J2: { ...snapshot.J2, extra: true } }];
  for (const expected of malformed) expect(() => applyCommand(source, { type: 'pcb.placements.lock', locked: true, expected: expected as never }, lookup)).toThrow(/Expected placements/);
  expect(() => applyCommand(source, { type: 'pcb.placements.lock', locked: 'true' as never }, lookup)).toThrow(/true or false/);
  expect(source).toEqual(before);
});

it('scopes bulk locks and their snapshot guards to one independent physical board', () => {
  const source = fixture(), auxiliary = emptyBoardLayout();
  auxiliary.placements.J2 = source.pcb.placements.J2; delete source.pcb.placements.J2; source.parts[1].boardId = 'PCB2';
  source.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Auxiliary', pcb: auxiliary }];
  auxiliary.zones = [normalizePcbZone({ id: 'Z2', netId: 'N1', layer: 'top', polygon: { outer: [[35, 15], [45, 15], [45, 25], [35, 25]] } }, auxiliary)];
  const stamp = pcbZoneFillSource(source, lookup, 'PCB2');
  attachPcbZoneFill(source, lookup, { source: stamp, engine: 'kicad', version: '10.0.8', zones: [{ zoneId: 'Z2', netId: 'N1', layer: 'top', polygons: [auxiliary.zones[0].polygon] }] }, stamp, 'PCB2');
  const primary = structuredClone(source.pcb);
  const locked = applyCommand(source, { type: 'pcb.placements.lock', boardId: 'PCB2', locked: true, expected: auxiliary.placements }, lookup).project;
  expect(locked.boards![1].pcb!.placements.J2.locked).toBe(true); expect(locked.pcb).toEqual(primary);
  expect(currentPcbZoneFill(locked, lookup, 'PCB2')).not.toBeNull();
  expect(() => applyCommand(source, { type: 'pcb.placements.lock', boardId: 'PCB2', locked: true, expected: source.pcb.placements }, lookup)).toThrow(/changed since/);
  expect(() => applyCommand(source, { type: 'pcb.placements.lock', projectId: 'stale', boardId: 'PCB2', locked: true }, lookup)).toThrow(/project changed/);
  expect(normalizeProject(structuredClone(locked)).boards![1].pcb!.placements.J2.locked).toBe(true);
});

it('carries fresh native fill geometry through single/bulk lock changes and never revives a stale cache', () => {
  const source = fixture();
  source.pcb.zones = [normalizePcbZone({ id: 'Z1', netId: 'N1', layer: 'top', polygon: { outer: [[5, 5], [60, 5], [60, 30], [5, 30]] } }, source.pcb)];
  const stamp = pcbZoneFillSource(source, lookup);
  // Existing geometry-only cache fixture; this tests lock metadata, not native filling.
  const fill: PcbZoneFill = { source: stamp, engine: 'kicad', version: '10.0.8', zones: [{ zoneId: 'Z1', netId: 'N1', layer: 'top', polygons: [source.pcb.zones[0].polygon] }] };
  attachPcbZoneFill(source, lookup, fill, stamp);
  const commands: Command[] = [{ type: 'pcb.placement.lock', partId: 'J1', locked: true }, { type: 'pcb.placement.lock', partId: 'J1', locked: false }, { type: 'pcb.placements.lock', locked: true }, { type: 'pcb.placements.lock', locked: false }];
  let current = source;
  for (const command of commands) {
    current = applyCommand(current, command, lookup).project;
    expect(pcbZoneFillStatus(current, lookup)).toBe('current');
    expect(currentPcbZoneFill(current, lookup)).toMatchObject({ engine: fill.engine, version: fill.version, zones: fill.zones });
  }
  const physicallyStale = structuredClone(source); physicallyStale.pcb.placements.J2.x += 1;
  const stillStale = applyCommand(physicallyStale, { type: 'pcb.placements.lock', locked: true }, lookup).project;
  expect(pcbZoneFillStatus(stillStale, lookup)).toBe('stale'); expect(stillStale.pcb.zoneFill).toEqual(fill);
  for (const command of [{ type: 'pcb.placement.lock', partId: 'J1', locked: false }, { type: 'pcb.placements.lock', locked: false }] as Command[]) {
    const legacyStale = structuredClone(source); legacyStale.pcb.placements.J1.locked = true;
    expect(pcbZoneFillStatus(legacyStale, lookup)).toBe('stale');
    const unlatched = applyCommand(legacyStale, command, lookup).project;
    expect(pcbZoneFillStatus(unlatched, lookup)).toBe('stale'); expect(unlatched.pcb.zoneFill).toEqual({ ...fill, source: 'stale:placement-lock' });
  }
});
