import { describe, expect, it } from 'vitest';
import { applyCommand } from './commands';
import { boardCircuit } from './boardCircuit';
import { boardShape, normalizePcbOutline, onBoard, roundedRect } from './pcbOutline';
import { pcbZoneFillSource } from './pcbZones';
import { createProject, makeLookup, normalizeProject } from './project';
import type { ModuleDef, Project } from './types';

const def: ModuleDef = { id: 'test.pad', name: 'Pad', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }] };
const board = (): Project => { const project = createProject('Shape'); project.pcb.width = 60; project.pcb.height = 40; return project; };
const configure = (project: Project, configuration: Record<string, unknown>) => applyCommand(project, { type: 'pcb.configure', configuration } as never, makeLookup(project, () => def)).project;

describe('the shape of a board (brief 159)', () => {
  it('rounds a rectangle\'s corners and keeps its box', () => {
    const ring = roundedRect([0, 0], [60, 40], 5), xs = ring.map(([x]) => x), ys = ring.map(([, y]) => y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([0, 60, 0, 40]);
    expect(ring.length).toBeGreaterThan(40);
    expect(roundedRect([0, 0], [60, 40], 0)).toHaveLength(4);
  });

  it('checks an outline against the board\'s box, and cutouts against the outline', () => {
    expect(normalizePcbOutline({ corner: 4, cutouts: [{ kind: 'circle', at: [30, 20], diameter: 6 }, { kind: 'rect', at: [10, 10], size: [8, 3], radius: 1.5 }] }, 60, 40).cutouts).toHaveLength(2);
    const ears = [[0, 0], [60, 0], [60, 30], [40, 40], [20, 40], [0, 30]];
    expect(normalizePcbOutline({ points: ears }, 60, 40).points).toHaveLength(6);
    expect(() => normalizePcbOutline({ points: [[0, 0], [50, 0], [50, 40], [0, 40]] }, 60, 40)).toThrow(/touch every side/);
    expect(() => normalizePcbOutline({ points: [[0, 0], [60, 40], [60, 0], [0, 40]] }, 60, 40)).toThrow(/cross itself/);
    expect(() => normalizePcbOutline({ corner: 25 }, 60, 40)).toThrow(/half its shorter side/);
    expect(() => normalizePcbOutline({ cutouts: [{ kind: 'circle', at: [59, 20], diameter: 6 }] }, 60, 40)).toThrow(/inside the board/);
    expect(() => normalizePcbOutline({ corner: 2, points: ears }, 60, 40)).toThrow(/rounds no corners/);
  });

  it('is set with the board\'s configuration, refused when a new size would not hold it, and saved', () => {
    const shaped = configure(board(), { outline: { corner: 3, cutouts: [{ kind: 'circle', at: [30, 20], diameter: 5 }] } });
    expect(shaped.pcb.outline?.corner).toBe(3);
    expect(onBoard(shaped.pcb, [30, 20])).toBe(false);
    expect(onBoard(shaped.pcb, [0.2, 0.2])).toBe(false);
    expect(onBoard(shaped.pcb, [10, 30])).toBe(true);
    expect(normalizeProject(JSON.parse(JSON.stringify(shaped))).pcb.outline).toEqual(shaped.pcb.outline);
    const own = configure(board(), { outline: { points: [[0, 0], [60, 0], [60, 40], [0, 40], [0, 20]].slice(0, 4) } });
    expect(() => configure(own, { width: 80 })).toThrow(/no longer fits its new size/);
    expect(configure(shaped, { outline: null }).pcb.outline).toBeUndefined();
  });

  it('reaches circuit-json and the fill\'s source only on a board that has it', () => {
    const plain = board(), lookup = makeLookup(plain, () => def);
    const before = pcbZoneFillSource(plain, lookup);
    expect(pcbZoneFillSource(structuredClone(plain), lookup)).toBe(before);
    const shaped = configure(plain, { outline: { corner: 3, cutouts: [{ kind: 'rect', at: [20, 20], size: [6, 2] }, { kind: 'circle', at: [40, 20], diameter: 4 }] } });
    expect(pcbZoneFillSource(shaped, lookup)).not.toBe(before);
    const circuit = boardCircuit(shaped, lookup) as { type: string; outline?: unknown[]; shape?: string }[];
    expect(circuit.find((item) => item.type === 'pcb_board')?.outline?.length).toBe(boardShape(shaped.pcb).outer.length);
    expect(circuit.filter((item) => item.type === 'pcb_cutout').map((item) => item.shape)).toEqual(['polygon', 'circle']);
  });
});

it('adds a test point on a net where it is wanted, as one step, made with the board and never bought (brief 159)', async () => {
  const { BUILTIN_CATALOG } = await import('./catalog');
  const { buildBom } = await import('./checks');
  const { TEST_POINT_SMD, TEST_POINT_THT } = await import('./catalog/testPoints');
  const catalog = new Map(BUILTIN_CATALOG.map((module) => [module.id, module]));
  const project = createProject('Test points'), lookup = makeLookup(project, (id) => catalog.get(id));
  let p = applyCommand(project, { type: 'part.add', moduleId: TEST_POINT_SMD }, lookup).project;
  p = applyCommand(p, { type: 'part.add', moduleId: TEST_POINT_SMD }, lookup).project;
  p = applyCommand(p, { type: 'net.connect', name: 'GND', pins: p.parts.map((part) => ({ partId: part.id, pinId: '1' })) }, lookup).project;
  p = applyCommand(p, { type: 'pcb.place', partId: p.parts[0].id, x: 10, y: 10 }, lookup).project;
  const added = applyCommand(p, { type: 'pcb.testpoint.add', net: 'GND', at: [30, 20], kind: 'tht', side: 'bottom' }, lookup);
  const id = String(added.result.partId), part = added.project.parts.find((item) => item.id === id)!;
  expect(part.moduleId).toBe(TEST_POINT_THT);
  expect(added.project.nets.find((net) => net.name === 'GND')!.nodes).toContainEqual({ partId: id, pinId: '1' });
  expect(added.project.pcb.placements[id]).toMatchObject({ x: 30, y: 20, side: 'bottom' });
  expect(buildBom(added.project, makeLookup(added.project, (moduleId) => catalog.get(moduleId)))).toEqual([]);
  expect(() => applyCommand(p, { type: 'pcb.testpoint.add', net: 'NOPE', at: [1, 1] }, lookup)).toThrow(/No net NOPE/);
});

describe('the outline as a layer of its own (brief 161)', () => {
  const ears: [number, number][] = [[0, 0], [60, 0], [60, 30], [40, 40], [20, 40], [0, 30]];
  const set = (project: Project, outline: unknown) => applyCommand(project, { type: 'pcb.outline.set', outline } as never, makeLookup(project, () => def));

  it('rounds each corner of an outline of its own by its own radius, and refuses radii its sides cannot hold', () => {
    const outline = normalizePcbOutline({ points: ears, radii: [2, 2, 5, 0, 0, 5] }, 60, 40);
    expect(outline.radii).toEqual([2, 2, 5, 0, 0, 5]);
    const ring = boardShape({ width: 60, height: 40, outline }).outer;
    expect(ring.length).toBeGreaterThan(ears.length + 20);
    // A rounded corner is cut off: its point is no longer on the board, the sharp one beside it is.
    expect(onBoard({ width: 60, height: 40, outline }, [.3, .3])).toBe(false);
    expect(onBoard({ width: 60, height: 40, outline }, [21, 39.7])).toBe(true);
    // Every point of an arc lies at its radius from one centre: the corner at [60, 0] is centred on [58, 2].
    const arc = ring.filter(([x, y]) => x > 57.9 && y < 2.1 && Math.hypot(x - 58, y - 2) < 2.1);
    expect(arc.length).toBeGreaterThan(5);
    for (const [x, y] of arc) expect(Math.hypot(x - 58, y - 2)).toBeCloseTo(2, 3);
    expect(() => normalizePcbOutline({ points: ears, radii: [2, 2] }, 60, 40)).toThrow(/one per corner/);
    expect(() => normalizePcbOutline({ points: ears, radii: [0, 30, 30, 0, 0, 0] }, 60, 40)).toThrow(/Corners 2 and 3/);
    expect(() => normalizePcbOutline({ corner: 2, radii: [1, 1, 1, 1] }, 60, 40)).toThrow(/outline of its own/);
  });

  it('takes an outline drawn anywhere: the board takes its box, and everything on it moves with it', () => {
    let project = board();
    project = applyCommand(project, { type: 'part.add', moduleId: 'test.pad' } as never, makeLookup(project, () => def)).project;
    const partId = project.parts[0].id;
    project = applyCommand(project, { type: 'pcb.place', partId, x: 20, y: 15 } as never, makeLookup(project, () => def)).project;
    project = configure(project, { holes: [{ id: 'H1', at: [10, 10], diameter: 3.2 }], outline: { cutouts: [{ kind: 'circle', at: [45, 20], diameter: 4 }] } });
    project = applyCommand(project, { type: 'pcb.graphic.set', graphic: { id: 'T', layer: 'top-silk', kind: 'text', at: [30, 30], text: 'H1' } } as never, makeLookup(project, () => def)).project;
    // Drawn 5 mm further left and 4 mm higher than the board's box, and 10 mm wider.
    const drawn = set(project, { points: [[-5, -4], [70, -4], [70, 40], [-5, 40]], radii: [3, 3, 3, 3], cutouts: [{ kind: 'circle', at: [45, 20], diameter: 4 }] });
    const pcb = drawn.project.pcb;
    expect(drawn.result).toMatchObject({ width: 75, height: 44, shift: [5, 4] });
    expect([pcb.width, pcb.height]).toEqual([75, 44]);
    expect(pcb.outline?.points?.[0]).toEqual([0, 0]);
    expect(pcb.placements[partId]).toMatchObject({ x: 25, y: 19 });
    expect(pcb.holes?.[0].at).toEqual([15, 14]);
    expect(pcb.outline?.cutouts?.[0]).toMatchObject({ at: [50, 24] });
    expect(pcb.graphics?.[0]).toMatchObject({ at: [35, 34] });
    // A rectangle with its corners rounded alike keeps its box; null makes it plain again.
    expect(set(project, { corner: 4 }).project.pcb.outline).toEqual({ corner: 4 });
    expect(set(project, null).project.pcb.outline).toBeUndefined();
    // A shape that leaves a mounting hole off the board is refused whole.
    expect(() => set(project, { points: [[20, 0], [60, 0], [60, 40], [20, 40]] })).toThrow(/cannot take this outline: Mounting hole H1/);
    expect(() => set(project, { points: [[0, 0], [60, 0], [60, 40], [0, 40]] , extra: 1 })).toThrow(/unsupported fields/);
    expect(normalizeProject(JSON.parse(JSON.stringify(drawn.project))).pcb.outline).toEqual(pcb.outline);
  });

  it('makes the box of the cut as routed: a rounded corner at the edge draws that side in', () => {
    // A diamond whose top and bottom tips are rounded: its routed cut does not reach the tips.
    const drawn = set(board(), { points: [[30, 0], [60, 20], [30, 40], [0, 20]], radii: [6, 0, 6, 0] });
    const pcb = drawn.project.pcb, ring = boardShape(pcb).outer, ys = ring.map(([, y]) => y);
    expect(pcb.height).toBeLessThan(40);
    expect(Math.min(...ys)).toBeCloseTo(0, 3);
    expect(Math.max(...ys)).toBeCloseTo(pcb.height, 3);
    // Its tips now lie outside the box: they are where the sides would meet, not where the board is.
    expect(pcb.outline!.points![0][1]).toBeLessThan(0);
    expect(normalizeProject(JSON.parse(JSON.stringify(drawn.project))).pcb.outline).toEqual(pcb.outline);
  });
});
