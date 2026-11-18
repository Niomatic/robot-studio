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
