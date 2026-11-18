import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { emptyBoardLayout, projectForBoard } from './boards';
import { connectedPcbPads, ratsnest } from './pcb';
import { createProject, makeLookup, normalizeProject } from './project';
import { attachPcbZoneFill, currentPcbZoneFill, normalizePcbKeepout, normalizePcbPolygon, normalizePcbZone, normalizePcbZoneFill, pcbZoneFillSource, pcbZoneFillStatus, PCB_ZONE_DEFAULTS, type PcbPolygon, type PcbZoneFill } from './pcbZones';
import { pcbPolygonTouchesStroke, pcbPolygonsTouch, pointInPcbPolygon } from './pcbZoneGeometry';
import type { ModuleDef, Project, Vec2 } from './types';

const rectangle = (x: number, y: number, width: number, height: number): Vec2[] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
const module: ModuleDef = { id: 'test.zone.header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [2, 2, 1] } }] }, pins: [{ id: '1', name: 'Signal', kind: 'passive', pos: [0, 0] }], footprint: { width: 2, height: 2 } };
const lookup = (project: Project) => makeLookup(project, () => undefined);
function fixture(): Project {
  const project = createProject('Polygon geometry unit fixture');
  project.customModules = [structuredClone(module)];
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'SIGNAL', nodes: project.parts.map((part) => ({ partId: part.id, pinId: '1' })) }];
  project.pcb.placements = { J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' } };
  project.pcb.zones = [normalizePcbZone({ id: 'Z1', netId: 'N1', layer: 'top', polygon: { outer: rectangle(5, 5, 40, 25) } }, project.pcb)];
  return project;
}
// Synthetic rings test core geometry/cache invariants; these are not native filling evidence.
function cacheGeometry(project: Project, polygons?: PcbPolygon[]): PcbZoneFill {
  const source = pcbZoneFillSource(project, lookup(project));
  const fill: PcbZoneFill = { source, engine: 'kicad', version: '10.0.8', zones: project.pcb.zones!.map((zone) => ({ zoneId: zone.id, netId: zone.netId, layer: zone.layer, polygons: polygons ?? [zone.polygon] })) };
  attachPcbZoneFill(project, lookup(project), fill, source);
  return fill;
}

it('normalizes explicit closed boundaries/cutouts and winding without changing their coordinates', () => {
  const outer = rectangle(0, 0, 20, 20).reverse(), hole = rectangle(5, 5, 4, 4), raw = { outer: [...outer, outer[0]], holes: [hole] };
  const before = structuredClone(raw), polygon = normalizePcbPolygon(raw);
  const area = (ring: Vec2[]) => ring.reduce((sum, at, i) => sum + at[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * at[1], 0);
  expect(polygon.outer).toHaveLength(4); expect(area(polygon.outer)).toBeGreaterThan(0); expect(area(polygon.holes[0])).toBeLessThan(0);
  expect(new Set(polygon.outer.map(String))).toEqual(new Set(outer.map(String))); expect(raw).toEqual(before);
  expect(pointInPcbPolygon([1, 1], polygon)).toBe(true); expect(pointInPcbPolygon([6, 6], polygon)).toBe(false);
});

it('rejects crossing, repeated, doubled-back and degenerate boundaries and invalid cutout topology', () => {
  const invalid = [
    { outer: [[0, 0], [10, 10], [0, 10], [10, 0]] },
    { outer: [[0, 0], [10, 10], [0, 10], [8, 0]] },
    { outer: [[0, 0], [10, 0], [10, 10], [5, 0], [0, 10]] },
    { outer: [[0, 0], [10, 0], [5, 0], [10, 10], [0, 10]] },
    { outer: [[0, 0], [1, 1], [2, 2]] },
    { outer: [[0, 0], [10, 0], [10, 10], [0, 0], [0, 10]] },
    { outer: rectangle(0, 0, 10, 10), holes: [rectangle(8, 8, 4, 4)] },
    { outer: rectangle(0, 0, 10, 10), holes: [rectangle(0, 2, 2, 2)] },
    { outer: rectangle(0, 0, 20, 20), holes: [rectangle(2, 2, 10, 10), rectangle(4, 4, 2, 2)] },
    { outer: rectangle(0, 0, 20, 20), holes: [rectangle(2, 2, 5, 5), rectangle(6, 6, 5, 5)] },
    { outer: [[0, 0], [Infinity, 0], [0, 5]] },
  ];
  for (const polygon of invalid) expect(() => normalizePcbPolygon(polygon)).toThrow();
  expect(() => normalizePcbPolygon({ outer: rectangle(0, 0, 10, 10), surprise: true })).toThrow(/unsupported|outer and holes/);
  expect(() => normalizePcbPolygon({ outer: rectangle(-1, 0, 5, 5) }, { width: 10, height: 10 })).toThrow(/inside the board/);
});

it('respects concave boundaries when a cutout or copper island lies inside only the bounding rectangle', () => {
  const outer: Vec2[] = [[0, 0], [20, 0], [20, 5], [5, 5], [5, 20], [0, 20]];
  const polygon = normalizePcbPolygon({ outer, holes: [rectangle(1, 10, 2, 3)] });
  expect(pointInPcbPolygon([10, 10], polygon)).toBe(false);
  expect(pointInPcbPolygon([2, 11], polygon)).toBe(false);
  expect(pointInPcbPolygon([10, 2], polygon)).toBe(true);
  expect(pcbPolygonsTouch(polygon, normalizePcbPolygon({ outer: rectangle(8, 8, 2, 2) }))).toBe(false);
  expect(() => normalizePcbPolygon({ outer, holes: [rectangle(3, 3, 7, 7)] })).toThrow(/strictly inside/);
});

it('preserves the actual three-nanometre bent corner emitted by native H1 filling', () => {
  const outer: Vec2[] = [[78, 51], [80, 51], [80, 54], [79, 54], [79.119407, 52.687828], [79.119410, 52.687828], [79.117524, 52.687530], [78, 52]];
  const polygon = normalizePcbPolygon({ outer });
  expect(polygon.outer).toEqual(outer);
  expect(() => normalizePcbPolygon({ outer: [[0, 0], [10, 0], [5, 0], [10, 10], [0, 10]] })).toThrow(/doubles back/);
});

it('uses physical stroke widths and empty cutouts for contact rather than polygon bounds', () => {
  const polygon = normalizePcbPolygon({ outer: rectangle(0, 0, 20, 20), holes: [rectangle(5, 5, 10, 10)] });
  expect(pcbPolygonTouchesStroke(polygon, [[7, 10], [13, 10]], .25)).toBe(false);
  expect(pcbPolygonTouchesStroke(polygon, [[5.1, 8], [5.1, 12]], .25)).toBe(true);
  expect(pcbPolygonTouchesStroke(polygon, [[-2, -1], [22, -1]], 1.9)).toBe(false);
  expect(pcbPolygonTouchesStroke(polygon, [[-2, -1], [22, -1]], 2)).toBe(true);
  expect(pcbPolygonsTouch(polygon, normalizePcbPolygon({ outer: rectangle(7, 7, 3, 3) }))).toBe(false);
  expect(pcbPolygonsTouch(polygon, normalizePcbPolygon({ outer: rectangle(18, 18, 3, 3) }))).toBe(true);
});

it('applies bounded defaults, enabled layers and independent keepout restrictions', () => {
  const project = fixture(), zone = project.pcb.zones![0];
  expect(zone).toMatchObject(PCB_ZONE_DEFAULTS);
  expect(normalizePcbKeepout({ id: 'K1', layers: ['bottom', 'top'], polygon: zone.polygon, vias: false }, project.pcb)).toMatchObject({ layers: ['top', 'bottom'], tracks: true, vias: false, pads: true, pours: true });
  expect(() => normalizePcbZone({ ...zone, layer: 'inner2' }, project.pcb)).toThrow(/enabled copper/);
  expect(() => normalizePcbZone({ ...zone, priority: .5 }, project.pcb)).toThrow(/integer/);
  expect(() => normalizePcbZone({ ...zone, thermalGap: NaN }, project.pcb)).toThrow();
  expect(() => normalizePcbKeepout({ id: 'K1', layers: ['top', 'top'], polygon: zone.polygon })).toThrow(/unique/);
  expect(() => normalizePcbKeepout({ id: 'K1', layers: ['top'], polygon: zone.polygon, tracks: false, vias: false, pads: false, pours: false })).toThrow(/must restrict/);
});

it('guards region CAS and locks before edits/removal and keeps the original project immutable', () => {
  const original = fixture(), zone = original.pcb.zones![0], lib = lookup(original);
  const locked = applyCommand(original, { type: 'pcb.zone.lock', id: zone.id, locked: true, expected: zone }, lib).project;
  expect(original.pcb.zones![0].locked).toBeUndefined();
  expect(() => applyCommand(locked, { type: 'pcb.zone.set', zone: { ...zone, name: 'Changed' }, expected: zone }, lib)).toThrow(/changed since/);
  expect(() => applyCommand(locked, { type: 'pcb.zone.set', zone: { ...zone, locked: false } }, lib)).toThrow(/locked/);
  expect(() => applyCommand(locked, { type: 'pcb.zone.remove', id: zone.id }, lib)).toThrow(/locked/);
  const unlocked = applyCommand(locked, { type: 'pcb.zone.lock', id: zone.id, locked: false, expected: locked.pcb.zones![0] }, lib).project;
  expect(applyCommand(unlocked, { type: 'pcb.zone.remove', id: zone.id, expected: zone }, lib).project.pcb.zones).toEqual([]);
  expect(() => applyCommand(original, { type: 'pcb.zone.set', zone, expected: null }, lib)).toThrow(/changed since/);
  expect(() => applyCommand(original, { type: 'pcb.zone.set', zone, projectId: 'different' }, lib)).toThrow(/project changed/);
  expect(() => applyCommand(original, { type: 'pcb.zone.set', zone: { ...zone, netId: 'OTHER' } }, lib)).toThrow(/existing net/);
});

it('rejects cross-kind duplicate IDs and keeps keepout locks independent of placement locks', () => {
  const project = fixture(), polygon = project.pcb.zones![0].polygon;
  expect(() => applyCommand(project, { type: 'pcb.keepout.set', keepout: { id: 'Z1', polygon, layers: ['top'] } }, lookup(project))).toThrow(/already used/);
  const added = applyCommand(project, { type: 'pcb.keepout.set', keepout: { id: 'K1', polygon, layers: ['top'] }, expected: null }, lookup(project)).project;
  const locked = applyCommand(added, { type: 'pcb.keepout.lock', id: 'K1', locked: true, expected: added.pcb.keepouts![0] }, lookup(added)).project;
  expect(() => applyCommand(locked, { type: 'pcb.keepout.remove', id: 'K1' }, lookup(locked))).toThrow(/locked/);
  expect(locked.pcb.placements).toEqual(project.pcb.placements);
});

it('binds fills to copper, pads, nets, region rules and board configuration, while exact project copies reuse them', () => {
  const project = fixture(); cacheGeometry(project);
  const source = pcbZoneFillSource(project, lookup(project)), copy = structuredClone(project);
  copy.id = 'new-copy'; copy.createdAt = 'later'; copy.parts[0].position = [20, 30, 40];
  copy.pcb.placements.J1 = { side: 'top', rotation: 0, y: 20, x: 10 };
  copy.customModules[0].footprint = { height: 2, width: 2 };
  expect(pcbZoneFillSource(copy, lookup(copy))).toBe(source); expect(pcbZoneFillStatus(copy, lookup(copy))).toBe('current');
  const changes = [
    (p: Project) => { p.pcb.placements.J1.x += 1; },
    (p: Project) => { p.pcb.traces.push({ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[10, 20], [20, 20]] }); },
    (p: Project) => { p.nets[0].name = 'Changed'; },
    (p: Project) => { p.customModules[0].footprint!.width = 3; },
    (p: Project) => { p.pcb.zones![0].thermalGap = .4; },
    (p: Project) => { p.pcb.rules = { clearance: .3 }; },
    (p: Project) => { p.pcb.keepouts = [normalizePcbKeepout({ id: 'K1', layers: ['top'], polygon: { outer: rectangle(30, 30, 5, 5) } })]; },
  ];
  for (const change of changes) { const changed = structuredClone(project); change(changed); expect(pcbZoneFillStatus(changed, lookup(changed))).toBe('stale'); expect(currentPcbZoneFill(changed, lookup(changed))).toBeNull(); }
});

it('validates fill provenance, complete identities and exact source before accepting provider geometry', () => {
  const project = fixture(), fill = cacheGeometry(project), before = structuredClone(project.pcb.zoneFill);
  expect(() => attachPcbZoneFill(project, lookup(project), { ...fill, engine: 'other' }, fill.source)).toThrow(/pinned/);
  expect(() => attachPcbZoneFill(project, lookup(project), { ...fill, version: '9.0.0' }, fill.source)).toThrow(/pinned/);
  expect(() => attachPcbZoneFill(project, lookup(project), fill, 'stale')).toThrow(/PCB changed/);
  expect(() => attachPcbZoneFill(project, lookup(project), { ...fill, source: 'another' }, fill.source)).toThrow(/another PCB source/);
  expect(() => attachPcbZoneFill(project, lookup(project), { ...fill, zones: [] }, fill.source)).toThrow(/every copper zone/);
  expect(() => attachPcbZoneFill(project, lookup(project), { ...fill, zones: [{ ...fill.zones[0], netId: 'FOREIGN' }] }, fill.source)).toThrow(/identity, net or layer/);
  expect(() => normalizePcbZoneFill({ ...fill, zones: [...fill.zones, ...fill.zones] })).toThrow(/unique/);
  expect(project.pcb.zoneFill).toEqual(before);
});

it('joins pads through same-net filled polygons — the last fill until it is rebuilt — and keeps complete cutouts electrically empty', () => {
  const project = fixture(), polygon = project.pcb.zones![0].polygon;
  expect(ratsnest(project, lookup(project))).toHaveLength(1);
  cacheGeometry(project); expect(ratsnest(project, lookup(project))).toEqual([]);
  // Out of date, a region keeps its last fill as copper until it is rebuilt, as in Altium and KiCad (brief 158).
  project.pcb.placements.J2.x = 41;
  expect(pcbZoneFillStatus(project, lookup(project))).toBe('stale'); expect(ratsnest(project, lookup(project))).toEqual([]);
  // A region taken away has no copper at all, its last fill included.
  const zones = project.pcb.zones; project.pcb.zones = []; expect(ratsnest(project, lookup(project))).toHaveLength(1); project.pcb.zones = zones;
  project.pcb.placements.J2.x = 40;
  cacheGeometry(project, [normalizePcbPolygon({ ...polygon, holes: [rectangle(38, 18, 4, 4)] })]);
  expect(connectedPcbPads(project, lookup(project))[0].groups).toEqual([['J1.1'], ['J2.1']]);
});

it('joins plane islands and physical trace widths on one layer, using actual through-vias between layers', () => {
  const project = fixture(); project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  project.pcb.zones = [
    normalizePcbZone({ id: 'Z1', netId: 'N1', layer: 'top', polygon: { outer: rectangle(8, 18, 14, 4) } }, project.pcb),
    normalizePcbZone({ id: 'Z2', netId: 'N1', layer: 'inner1', polygon: { outer: rectangle(20, 18, 22, 4) } }, project.pcb),
  ];
  cacheGeometry(project); expect(ratsnest(project, lookup(project))).toHaveLength(1);
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [21, 20], drill: .4, diameter: .8 }];
  cacheGeometry(project); expect(ratsnest(project, lookup(project))).toEqual([]);
  project.pcb.vias = []; project.pcb.zones = [normalizePcbZone({ id: 'Z1', netId: 'N1', layer: 'top', polygon: { outer: rectangle(25.1, 18, 17, 4) } }, project.pcb)];
  project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[10, 20], [25, 20]] }];
  cacheGeometry(project); expect(ratsnest(project, lookup(project))).toEqual([]);
  project.pcb.traces[0].layer = 'inner1'; cacheGeometry(project); expect(ratsnest(project, lookup(project))).toHaveLength(1);
});

it('retains zones, keepouts and stale validated fills on reopening and rejects corrupt saved polygons', () => {
  const project = fixture(); cacheGeometry(project);
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'K1', layers: ['top'], polygon: { outer: rectangle(50, 40, 5, 5) } })];
  expect(pcbZoneFillStatus(project, lookup(project))).toBe('stale');
  const reopened = normalizeProject(JSON.parse(JSON.stringify(project)));
  expect(reopened.pcb.zones).toEqual(project.pcb.zones); expect(reopened.pcb.keepouts).toEqual(project.pcb.keepouts); expect(reopened.pcb.zoneFill).toEqual(project.pcb.zoneFill);
  expect(currentPcbZoneFill(reopened, lookup(reopened))).toBeNull();
  const removed = applyCommand(project, { type: 'pcb.zone.remove', id: 'Z1' }, lookup(project)).project;
  expect(() => normalizeProject(JSON.parse(JSON.stringify(removed)))).not.toThrow();
  const bad = structuredClone(project); bad.pcb.zones![0].polygon.outer = [[0, 0], [5, 5], [0, 5], [5, 0]];
  expect(() => normalizeProject(bad)).toThrow(/area|cross/);
  expect(() => normalizeProject({ ...project, pcb: { ...project.pcb, zoneFill: { ...project.pcb.zoneFill, engine: 'unknown' } } })).toThrow(/pinned/);
  expect(normalizeProject(createProject()).pcb.zones).toBeUndefined();
});

it('uses one physical source for secondary-board full and scoped views without mixing primary copper', () => {
  const project = fixture();
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Secondary', pcb: emptyBoardLayout() }];
  project.parts.forEach((part) => { part.boardId = 'PCB2'; });
  project.boards[1].pcb = project.pcb; project.pcb = emptyBoardLayout();
  const scoped = projectForBoard(project, 'PCB2'), source = pcbZoneFillSource(project, lookup(project), 'PCB2');
  expect(pcbZoneFillSource(scoped, lookup(project))).toBe(source);
  cacheGeometry(scoped); expect(currentPcbZoneFill(project, lookup(project), 'PCB2')).not.toBeNull();
  expect(currentPcbZoneFill(project, lookup(project), 'PCB1')).toBeNull();
  const reopened = normalizeProject(JSON.parse(JSON.stringify(project)));
  expect(currentPcbZoneFill(reopened, lookup(reopened), 'PCB2')).not.toBeNull();
});

it('rebuilds regions when asked by default, or after every change, and gives a pour its whole properties (brief 158)', () => {
  const project = fixture(), zone = project.pcb.zones![0];
  expect(project.pcb.regionRebuild).toBeUndefined();
  const auto = applyCommand(project, { type: 'pcb.regions.rebuild', mode: 'auto' }, lookup(project)).project;
  expect(auto.pcb.regionRebuild).toBe('auto');
  expect(normalizeProject(JSON.parse(JSON.stringify(auto))).pcb.regionRebuild).toBe('auto');
  expect(applyCommand(auto, { type: 'pcb.regions.rebuild', mode: 'manual' }, lookup(auto)).project.pcb.regionRebuild).toBeUndefined();
  expect(() => applyCommand(project, { type: 'pcb.regions.rebuild', mode: 'sometimes' as never }, lookup(project))).toThrow(/manual|auto/);
  // A saved pour keeps its identity: nothing new is added to it.
  expect(normalizePcbZone(zone, project.pcb)).toEqual(zone);
  for (const connection of ['thermal', 'solid', 'thermal-tht', 'none'] as const) expect(normalizePcbZone({ ...zone, connection }, project.pcb).connection).toBe(connection);
  expect(normalizePcbZone({ ...zone, smoothing: 'fillet', smoothingRadius: 1.5 }, project.pcb)).toMatchObject({ smoothing: 'fillet', smoothingRadius: 1.5 });
  expect(normalizePcbZone({ ...zone, smoothing: 'chamfer' }, project.pcb).smoothingRadius).toBe(.5);
  expect(() => normalizePcbZone({ ...zone, connection: 'direct' }, project.pcb)).toThrow(/pad connection/);
  expect(() => normalizePcbZone({ ...zone, smoothingRadius: 1 }, project.pcb)).toThrow(/needs a corner smoothing/);
  const ten = { ...project.pcb, stackup: { copperLayers: 10, thickness: 1.6 } };
  const layers = ['top', 'inner1', 'inner2', 'inner3', 'inner4', 'inner5', 'inner6', 'inner7', 'inner8', 'bottom'];
  expect(normalizePcbKeepout({ id: 'K10', layers, polygon: zone.polygon }, ten).layers).toHaveLength(10);
});
