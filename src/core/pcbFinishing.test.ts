import { describe, expect, it } from 'vitest';
import { routeRequest } from './boardCircuit';
import { applyCommand } from './commands';
import { createProject, makeLookup, normalizeProject } from './project';
import { normalizePcbStitching, stitchingJob, stitchingVias } from './pcbStitching';
import { normalizePcbTeardrops, PCB_TEARDROP_DEFAULTS } from './pcbTeardrops';
import { attachPcbZoneFill, normalizePcbZone, normalizePcbZoneFill, pcbZoneFillSource, pcbZoneFillStatus, type PcbZoneFill } from './pcbZones';
import type { ModuleDef, Project, Vec2 } from './types';

const rectangle = (x: number, y: number, width: number, height: number): Vec2[] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
const module: ModuleDef = { id: 'test.finish.header', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [2, 2, 1] } }] }, pins: [{ id: '1', name: 'Signal', kind: 'passive', pos: [0, 0] }], footprint: { width: 2, height: 2 } };
const lookup = (project: Project) => makeLookup(project, () => undefined);
const run = (project: Project, command: Parameters<typeof applyCommand>[1]) => applyCommand(project, command, () => undefined);

/** Two pads of GND, poured on both sides; a third part on a signal net. */
function board(): Project {
  const project = createProject('Finishing fixture');
  project.customModules = [structuredClone(module)];
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ id, name: id, moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'G', name: 'GND', nodes: [{ partId: 'J1', pinId: '1' }, { partId: 'J2', pinId: '1' }] }, { id: 'S', name: 'SIG', nodes: [{ partId: 'J3', pinId: '1' }, { partId: 'J4', pinId: '1' }] }];
  project.pcb.placements = { J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' }, J3: { x: 10, y: 60, rotation: 0, side: 'top' }, J4: { x: 40, y: 60, rotation: 0, side: 'top' } };
  project.pcb.traces = [{ id: 'T1', netId: 'S', layer: 'top', width: .25, points: [[10, 60], [40, 60]] }];
  project.pcb.zones = (['top', 'bottom'] as const).map((layer) => normalizePcbZone({ id: 'Z' + layer, netId: 'G', layer, polygon: { outer: rectangle(2, 2, 90, 40) } }, project.pcb));
  return project;
}
const stitched = (project: Project, vias: Vec2[] = [[25, 10], [25, 30]]) => run(project, { type: 'pcb.stitching.set', stitching: { id: 'SG', netId: 'G', pitch: 5 }, vias }).project;

describe('teardrops', () => {
  it('complete a partial setting from KiCad\'s defaults and refuse what KiCad would not take', () => {
    expect(normalizePcbTeardrops({})).toEqual(PCB_TEARDROP_DEFAULTS);
    expect(normalizePcbTeardrops({ vias: false, lengthRatio: .8 })).toEqual({ ...PCB_TEARDROP_DEFAULTS, vias: false, lengthRatio: .8 });
    expect(() => normalizePcbTeardrops({ vias: false, pads: false })).toThrow(/vias, pads or both/);
    expect(() => normalizePcbTeardrops({ widthRatio: 3 })).toThrow(/width/);
    expect(() => normalizePcbTeardrops({ shape: 'round' })).toThrow(/take only/);
  });

  it('are a board setting with one Undo step that makes the fill stale, and survive a save', () => {
    const project = board(), source = pcbZoneFillSource(project, lookup(project));
    const on = run(project, { type: 'pcb.teardrops.set', teardrops: { curved: false } }).project;
    expect(on.pcb.teardrops).toEqual({ ...PCB_TEARDROP_DEFAULTS, curved: false });
    expect(pcbZoneFillSource(on, lookup(on))).not.toBe(source);
    expect(normalizeProject(JSON.parse(JSON.stringify(on))).pcb.teardrops).toEqual(on.pcb.teardrops);
    const patched = run(on, { type: 'pcb.teardrops.set', teardrops: { maxWidth: 1.5 } }).project;
    expect(patched.pcb.teardrops).toEqual({ ...PCB_TEARDROP_DEFAULTS, curved: false, maxWidth: 1.5 });
    const off = run(patched, { type: 'pcb.teardrops.set', teardrops: null }).project;
    expect(off.pcb.teardrops).toBeUndefined();
    // A board without teardrops keeps the source it always had.
    expect(pcbZoneFillSource(off, lookup(off))).toBe(source);
  });

  it('are copper only from a current fill, on the board\'s nets, and only where the board has them', () => {
    const project = run(board(), { type: 'pcb.teardrops.set', teardrops: {} }).project, source = pcbZoneFillSource(project, lookup(project));
    const drop = { outer: [[10.5, 59.8], [11.5, 59.9], [11.5, 60.1], [10.5, 60.2]] as Vec2[], holes: [] };
    const fill: PcbZoneFill = { source, engine: 'kicad', version: '10.0.8', zones: project.pcb.zones!.map((zone) => ({ zoneId: zone.id, netId: zone.netId, layer: zone.layer, polygons: [] })), teardrops: [{ netId: 'S', layer: 'top', polygons: [drop] }] };
    expect(normalizePcbZoneFill(fill).teardrops![0].polygons[0].outer).toHaveLength(4);
    attachPcbZoneFill(project, lookup(project), fill, source);
    expect(pcbZoneFillStatus(project, lookup(project))).toBe('current');
    expect(() => attachPcbZoneFill(structuredClone(project), lookup(project), { ...fill, teardrops: [{ ...fill.teardrops![0], netId: 'X' }] }, source)).toThrow(/outside this board/);
    const plain = board(), plainSource = pcbZoneFillSource(plain, lookup(plain));
    expect(() => attachPcbZoneFill(plain, lookup(plain), { ...fill, source: plainSource }, plainSource)).toThrow(/has none/);
  });
});

describe('via stitching', () => {
  it('takes the board via rule and refuses a stitching that cannot be built', () => {
    const project = board();
    expect(normalizePcbStitching({ id: 'SG', netId: 'G' }, project.pcb)).toMatchObject({ pitch: 5, margin: .5, pattern: 'staggered', diameter: .8, drill: .4 });
    expect(() => normalizePcbStitching({ id: 'SG', netId: 'G', drill: .2 }, project.pcb)).toThrow(/via drill rule/);
    expect(() => normalizePcbStitching({ id: 'SG', netId: 'G', pitch: 1 }, project.pcb)).toThrow(/room between/);
    expect(() => normalizePcbStitching({ id: '1x', netId: 'G' }, project.pcb)).toThrow(/starts with a letter/);
    expect(stitchingJob(project, { id: 'SG', netId: 'G' })).toMatchObject({ netName: 'GND', layers: ['top', 'bottom'], clearance: .2 });
    expect(() => stitchingJob(project, { id: 'SS', netId: 'S' })).toThrow(/SIG has a copper pour on no layer/);
    const saved = stitched(board());
    expect(stitchingJob(saved, { id: 'SG', netId: 'G', pitch: 8 }).stitching).toEqual({ ...saved.pcb.stitching![0], pitch: 8 });
  });

  it('places marked free vias of the net as one step and replaces them when stitched again', () => {
    const project = stitched(board());
    expect(stitchingVias(project.pcb, 'SG').map((via) => [via.id, via.netId, via.at, via.drill, via.diameter])).toEqual([['SG.1', 'G', [25, 10], .4, .8], ['SG.2', 'G', [25, 30], .4, .8]]);
    expect(project.pcb.stitching).toEqual([normalizePcbStitching({ id: 'SG', netId: 'G', pitch: 5 }, project.pcb)]);
    const again = stitched(project, [[30, 20]]);
    expect(stitchingVias(again.pcb, 'SG').map((via) => via.at)).toEqual([[30, 20]]);
    expect(normalizeProject(JSON.parse(JSON.stringify(again))).pcb.vias).toEqual(again.pcb.vias);
    const removed = run(again, { type: 'pcb.stitching.remove', id: 'SG' }).project;
    expect(removed.pcb.vias).toEqual([]);
    expect(removed.pcb.stitching).toBeUndefined();
  });

  it('refuses a net poured on one layer, a via off the board and a stale native result', () => {
    const one = board();
    one.pcb.zones = one.pcb.zones!.slice(0, 1);
    expect(() => stitched(one)).toThrow(/two or more copper layers/);
    expect(() => stitched(board(), [[200, 10]])).toThrow(/must lie on the board/);
    const project = board(), source = pcbZoneFillSource(project, lookup(project));
    const moved = structuredClone(project);
    moved.pcb.placements.J2.x += 1;
    expect(() => run(moved, { type: 'pcb.stitching.set', stitching: { id: 'SG', netId: 'G' }, vias: [[25, 10]], expectedSource: source })).toThrow(/changed while/);
  });

  it('keeps a via\'s mark through a route that left it in place, and keeps the mark out of the fill source', () => {
    const project = stitched(board());
    const withoutMarks = structuredClone(project);
    for (const via of withoutMarks.pcb.vias) delete via.stitch;
    expect(pcbZoneFillSource(project, lookup(project))).toBe(pcbZoneFillSource(withoutMarks, lookup(withoutMarks)));
    // A native router hands every via back unmarked; the one it moved becomes an ordinary via.
    const routed = run(project, { type: 'pcb.route.set', traces: [{ net: 'SIG', layer: 'top', width: .25, points: [[10, 60], [40, 60]] }], vias: [{ net: 'GND', at: [25, 10], drill: .4, diameter: .8 }, { net: 'GND', at: [26, 30], drill: .4, diameter: .8 }] }).project;
    expect(routed.pcb.vias.map((via) => via.stitch)).toEqual(['SG', undefined]);
  });

  it('is an obstacle the autorouter keeps clear of, never a via it may move', () => {
    const project = stitched(board()), request = routeRequest(project, lookup(project));
    expect(request.stitchVias).toEqual([{ at: [25, 10], diameter: .8, clearance: .2 }, { at: [25, 30], diameter: .8, clearance: .2 }]);
    expect(routeRequest(board(), lookup(board())).stitchVias).toBeUndefined();
  });

  it('goes with its net', () => {
    const project = stitched(board());
    const gone = run(project, { type: 'net.remove', net: 'G' } as Parameters<typeof applyCommand>[1]).project;
    expect(gone.pcb.stitching).toBeUndefined();
    expect(gone.pcb.vias).toEqual([]);
  });
});
