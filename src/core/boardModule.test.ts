import { describe, expect, it } from 'vitest';
import { boardCarriers, boardModuleId, boardPart, boardSpec, holePort, robotBoards, sitePort, staleBoards, storedBoardModule } from './boardModule';
import { applyCommand, type Command } from './commands';
import { createProject, makeLookup } from './project';
import type { ModuleDef, ModuleLookup, Project, Vec3 } from './types';

/** A module on headers 3 mm above its board, with a seat to be held by, two drilled pads and an unplated hole. */
const MODULE: ModuleDef = {
  id: 'test.module', name: 'Module', domain: 'electronic', category: 'controller', specs: { carrier_gap_mm: 3 }, geometry: { primitives: [{ shape: { type: 'box', size: [10, 6, 1] }, position: [0, 0, 0.5] }] },
  pins: [{ id: 'A', name: 'A', kind: 'passive', pos: [-2.54, 0] }, { id: 'B', name: 'B', kind: 'passive', pos: [2.54, 0] }],
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
  footprint: { width: 10, height: 6, pads: [{ number: '1', pinId: 'A', at: [-2.54, 0], size: [1.7, 1.7], drill: 1, shape: 'circle' }, { number: '2', pinId: 'B', at: [2.54, 0], size: [1.7, 1.7], drill: 1, shape: 'circle' }], holes: [{ id: 'M1', at: [0, 2], diameter: 2.2 }] },
} as ModuleDef;
/** A surface-mount part with nothing to be held by. */
const CHIP: ModuleDef = {
  id: 'test.chip', name: 'Chip', domain: 'electronic', category: 'passive', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [2, 1, 0.5] }, position: [0, 0, 0.25] }] },
  pins: [{ id: '1', name: '1', kind: 'passive', pos: [-0.8, 0] }, { id: '2', name: '2', kind: 'passive', pos: [0.8, 0] }],
  footprint: { width: 2, height: 1, pads: [{ number: '1', pinId: '1', at: [-0.8, 0], size: [0.8, 0.9], drill: 0, shape: 'rect' }, { number: '2', pinId: '2', at: [0.8, 0], size: [0.8, 0.9], drill: 0, shape: 'rect' }] },
} as ModuleDef;
/** Something that stands on a board's hole. */
const POST: ModuleDef = { id: 'test.post', name: 'Post', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [{ shape: { type: 'cylinder', radius: 3, height: 10 }, position: [0, 0, 5] }] }, ports: [{ id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }] } as ModuleDef;
/** A board modelled by hand, 60 × 40 × 1.6, as the sample used to have one. */
const BY_HAND: ModuleDef = {
  id: 'test.carrier', name: 'Carrier by hand', domain: 'mechanical', category: 'custom', specs: {}, manufacturing: { process: 'pcb', material: 'FR-4' },
  geometry: { primitives: [{ shape: { type: 'box', size: [60, 40, 1.6] }, position: [0, 0, 0.8] }] },
  ports: [{ id: 'post_1', kind: 'face', position: [-25, 15, 0], axis: [0, 0, -1] }, { id: 'cover_1', kind: 'face', position: [-25, 15, 1.6], axis: [0, 0, 1] }, { id: 'site_main', kind: 'face', position: [-10, 10, 1.6], axis: [0, 0, 1] }, { id: 'lost', kind: 'face', position: [3, 3, 1.6], axis: [0, 0, 1] }],
} as ModuleDef;

const MEASURED = { hash: 'abc', bounds: { min: [-30, -20, 0] as Vec3, max: [30, 20, 1.6] as Vec3 }, volume_mm3: 3800, centerOfMass: [0, 0, 0.8] as Vec3, triangles: 12 };

const library: ModuleLookup = (id) => [MODULE, CHIP, POST].find((def) => def.id === id);

class Bench {
  project: Project = createProject('Board in the robot');
  run(cmd: Command): Record<string, unknown> {
    const out = applyCommand(this.project, cmd, library);
    this.project = out.project;
    return out.result;
  }
  get lookup(): ModuleLookup { return makeLookup(this.project, library); }
  /** What a kernel would have measured of the board as its PCB is now. */
  built(boardId = 'PCB1') { return [{ boardId, source: boardSpec(this.project, this.lookup, boardId).source, derived: MEASURED }]; }
  sync() { return this.run({ type: 'board.sync', built: this.built() }) as { changed: boolean; boards: { changed: boolean; moved: string[]; dropped: string[] }[] }; }
  part(id: string) { return this.project.parts.find((part) => part.id === id)!; }
  at(id: string): Vec3 { return this.part(id).position; }
}

/** A 60 × 40 board with two mounting holes, a module at (20, 10) and a chip at (40, 30), placed in the robot 100 mm up. */
function bench(): { b: Bench; module: string; chip: string; board: string } {
  const b = new Bench();
  b.run({ type: 'pcb.board', width: 60, height: 40 });
  b.run({ type: 'pcb.configure', configuration: { holes: [{ id: 'H1', at: [5, 5], diameter: 3.4 }, { id: 'H2', at: [55, 35], diameter: 3.4 }] } });
  const module = b.run({ type: 'part.add', moduleId: MODULE.id, boardId: 'PCB1' }).id as string;
  const chip = b.run({ type: 'part.add', moduleId: CHIP.id, boardId: 'PCB1' }).id as string;
  b.run({ type: 'pcb.place', partId: module, x: 20, y: 10, rotation: 0 });
  b.run({ type: 'pcb.place', partId: chip, x: 40, y: 30, rotation: 0 });
  const board = b.run({ type: 'board.place', position: [0, 0, 100], built: b.built() }).partId as string;
  return { b, module, chip, board };
}

describe('a circuit board in the robot (brief 181)', () => {
  it('is one module made from its PCB: its outline, thickness, drills, a mounting point at each hole and a site for each component', () => {
    const { b, module, chip, board } = bench();
    const def = storedBoardModule(b.project, 'PCB1')!;
    expect(def.id).toBe(boardModuleId('PCB1'));
    expect(def.board).toEqual({ id: 'PCB1', source: boardSpec(b.project, b.lookup, 'PCB1').source });
    expect(def.group).toBe('electronics');
    expect(def.manufacturing?.process).toBe('pcb');
    expect(b.part(board).moduleId).toBe(def.id);
    expect(boardPart(b.project, 'PCB1')?.id).toBe(board);
    const features = def.solid!.features;
    expect(features[0]).toMatchObject({ op: 'extrude', sketch: { type: 'rect', width: 60, height: 40 }, height: 1.6 });
    // Two mounting holes, the module's two drilled pads and its unplated hole; the chip's lands drill nothing.
    const holes = features.filter((feature) => feature.op === 'hole').map((feature) => (feature as { at: Vec3; diameter: number }));
    expect(holes.map((hole) => [hole.at[0], hole.at[1], hole.diameter])).toEqual([[-25, 15, 3.4], [25, -15, 3.4], [-12.54, 10, 1], [-7.46, 10, 1], [-10, 12, 2.2]]);
    expect(def.ports!.map((port) => port.id)).toEqual([holePort('H1', 'bottom'), holePort('H1', 'top'), holePort('H1', 'screw'), holePort('H2', 'bottom'), holePort('H2', 'top'), holePort('H2', 'screw'), sitePort(module), sitePort(chip)]);
    expect(def.ports!.find((port) => port.id === sitePort(module))).toMatchObject({ position: [-10, 10, 1.6], axis: [0, 0, 1] });
  });

  it('seats what is placed on the PCB where the PCB has it, and holds what has a seat', () => {
    const { b, module, chip, board } = bench();
    // The board is at z = 100: the module's seat 3 mm above its top face, the chip on it.
    expect(b.at(module)).toEqual([-10, 10, 104.6]);
    expect(b.at(chip)).toEqual([10, -10, 101.6]);
    expect(b.project.mates.filter((mate) => mate.a.partId === board)).toEqual([expect.objectContaining({ a: { partId: board, portId: sitePort(module) }, b: { partId: module, portId: 'seat' }, offset: 3 })]);
    expect(staleBoards(b.project, b.lookup)).toEqual([]);
    expect(robotBoards(b.project, b.lookup)).toEqual([{ boardId: 'PCB1', name: 'Main board', partId: board, inSync: true, components: 2 }]);
  });

  it('follows the PCB when it is synced: a component moved, turned and put on the bottom, in the frame of a board that is itself turned', () => {
    const { b, module, chip, board } = bench();
    b.run({ type: 'part.update', id: board, patch: { rotation: [0, 0, 90] } });
    // The module is held, so it turned with the board; the chip has no seat and stayed until the next sync.
    expect(b.at(module)).toEqual([-10, -10, 104.6]);
    expect(staleBoards(b.project, b.lookup)).toEqual(['PCB1']);
    b.run({ type: 'pcb.place', partId: module, x: 30, y: 20, rotation: 90, side: 'bottom' });
    const synced = b.sync();
    expect(synced.boards[0].changed).toBe(true);
    expect(synced.boards[0].moved.sort()).toEqual([chip, module].sort());
    // The middle of the board, 3 mm under its bottom face, upside down.
    expect(b.at(module)).toEqual([0, 0, 97]);
    const up = b.lookup(MODULE.id)!.geometry.primitives[0].position!;
    expect(up[2]).toBeGreaterThan(0);
    expect(Math.abs(Math.abs(b.part(module).rotation[0]) + Math.abs(b.part(module).rotation[1]) - 180)).toBeLessThan(0.01);
    // The chip: board (10, -10) turned a quarter about Z.
    expect(b.at(chip)).toEqual([10, 10, 101.6]);
    expect(staleBoards(b.project, b.lookup)).toEqual([]);
    // Synced again, nothing changes.
    expect(b.sync().changed).toBe(false);
  });

  it('is not made stale by copper, only by what gives the board its shape and what sits where', () => {
    const { b, module } = bench();
    b.run({ type: 'net.connect', name: 'SIG', pins: [{ partId: module, pinId: 'A' }, { partId: module, pinId: 'B' }] });
    b.run({ type: 'pcb.trace.add', net: 'SIG', layer: 'top', width: 0.3, points: [[17.46, 10], [22.54, 10]] } as never);
    expect(staleBoards(b.project, b.lookup)).toEqual([]);
    b.run({ type: 'pcb.outline.set', outline: { corner: 4 } });
    expect(staleBoards(b.project, b.lookup)).toEqual(['PCB1']);
    b.sync();
    expect(staleBoards(b.project, b.lookup)).toEqual([]);
    expect(storedBoardModule(b.project, 'PCB1')!.solid!.features[0]).toMatchObject({ sketch: { type: 'rect', radius: 4 } });
    b.run({ type: 'pcb.configure', configuration: { stackup: { thickness: 1 } } });
    b.sync();
    expect(storedBoardModule(b.project, 'PCB1')!.solid!.features[0]).toMatchObject({ height: 1 });
    // The module now sits 3 mm above a 1 mm board.
    expect(b.at(module)[2]).toBe(104);
  });

  it('moves what stands on a hole with the hole, and lets go of what stood on a hole that is gone', () => {
    const { b, board } = bench();
    const post = b.run({ type: 'part.add', moduleId: POST.id }).id as string, other = b.run({ type: 'part.add', moduleId: POST.id }).id as string;
    b.run({ type: 'mate.create', a: { partId: board, portId: holePort('H1', 'top') }, b: { partId: post, portId: 'bottom' } });
    b.run({ type: 'mate.create', a: { partId: board, portId: holePort('H2', 'top') }, b: { partId: other, portId: 'bottom' } });
    expect(b.at(post)).toEqual([-25, 15, 101.6]);
    b.run({ type: 'pcb.configure', configuration: { holes: [{ id: 'H1', at: [10, 8], diameter: 3.4 }] } });
    const synced = b.run({ type: 'board.sync', boardId: 'PCB1' }) as { boards: { dropped: string[]; moved: string[] }[] };
    expect(b.at(post)).toEqual([-20, 12, 101.6]);
    expect(synced.boards[0].moved).toContain(post);
    expect(synced.boards[0].dropped).toHaveLength(1);
    expect(b.project.mates.some((mate) => mate.b.partId === other)).toBe(false);
  });

  it('takes the measured solid only for the PCB it was built from', () => {
    const { b } = bench();
    const source = storedBoardModule(b.project, 'PCB1')!.board!.source;
    const derived = MEASURED;
    expect(storedBoardModule(b.project, 'PCB1')!.solid!.derived?.hash).toBe('abc');
    expect(storedBoardModule(b.project, 'PCB1')!.specs.volume_cm3).toBe(3.8);
    b.run({ type: 'pcb.outline.set', outline: { corner: 2 } });
    expect(() => b.run({ type: 'board.sync', built: [{ boardId: 'PCB1', source, derived }] })).toThrow(/changed while its solid was being built/);
    // Without a measurement the new shape is stored unmeasured, which leaves the board stale for whoever measures.
    b.run({ type: 'board.sync' });
    expect(storedBoardModule(b.project, 'PCB1')!.solid!.derived).toBeUndefined();
    expect(staleBoards(b.project, b.lookup)).toEqual(['PCB1']);
  });

  it('makes a board that was modelled by hand the board its PCB makes, where it stands, with its mates', () => {
    const b = new Bench();
    b.run({ type: 'pcb.board', width: 60, height: 40 });
    b.run({ type: 'pcb.configure', configuration: { holes: [{ id: 'H1', at: [5, 5], diameter: 3.4 }] } });
    b.run({ type: 'module.define', module: BY_HAND });
    const old = b.run({ type: 'part.add', moduleId: BY_HAND.id, position: [10, 20, 50] }).id as string;
    const module = b.run({ type: 'part.add', moduleId: MODULE.id, boardId: 'PCB1', position: [0, 0, 54.6] }).id as string;
    b.run({ type: 'pcb.place', partId: module, x: 20, y: 10, rotation: 0 });
    const post = b.run({ type: 'part.add', moduleId: POST.id }).id as string, stray = b.run({ type: 'part.add', moduleId: POST.id }).id as string;
    b.run({ type: 'mate.create', a: { partId: old, portId: 'site_main' }, b: { partId: module, portId: 'seat' }, offset: 3 });
    b.run({ type: 'mate.create', a: { partId: old, portId: 'cover_1' }, b: { partId: post, portId: 'bottom' } });
    b.run({ type: 'mate.create', a: { partId: old, portId: 'lost' }, b: { partId: stray, portId: 'bottom' } });
    const placed = b.run({ type: 'board.place', replace: old }) as { partId: string; dropped: string[]; moved: string[] };
    expect(placed.partId).toBe(old);
    expect(b.part(old).moduleId).toBe(boardModuleId('PCB1'));
    expect(b.at(old)).toEqual([10, 20, 50]);
    expect(placed.moved).toEqual([]);
    expect(placed.dropped).toHaveLength(1);
    expect(b.project.mates.map((mate) => mate.a.portId).sort()).toEqual([holePort('H1', 'top'), sitePort(module)].sort());
    expect(b.project.customModules.some((def) => def.id === BY_HAND.id)).toBe(false);
    // A part of another shape is not taken for the board.
    const c = new Bench();
    c.run({ type: 'pcb.board', width: 80, height: 40 });
    c.run({ type: 'module.define', module: BY_HAND });
    const wrong = c.run({ type: 'part.add', moduleId: BY_HAND.id }).id as string;
    expect(() => c.run({ type: 'board.place', replace: wrong })).toThrow(/not the shape of this board/);
  });

  it('is in the robot once, is nobody\'s to define, and leaves with its board or its part', () => {
    const { b, board } = bench();
    const id = boardModuleId('PCB1');
    expect(() => b.run({ type: 'board.place' })).toThrow(/already in the robot/);
    expect(() => b.run({ type: 'part.add', moduleId: id })).toThrow(/in the robot once/);
    expect(() => b.run({ type: 'part.duplicate', id: board })).toThrow(/cannot be copied/);
    expect(() => b.run({ type: 'module.define', module: { ...BY_HAND, id } })).toThrow(/as its PCB makes it/);
    expect(() => b.run({ type: 'module.remove', id })).toThrow(/as its PCB makes it/);
    expect(() => b.run({ type: 'module.making', id, material: 'Aluminium 6061' })).toThrow(/as its PCB makes it/);
    b.run({ type: 'part.remove', ids: [board] });
    expect(b.project.customModules.some((def) => def.board)).toBe(false);
    expect(robotBoards(b.project, b.lookup)[0]).toMatchObject({ partId: null, inSync: true });
    // A second board, placed and then removed from the project, takes its part with it.
    const second = b.run({ type: 'board.create', name: 'Second' }).id as string;
    const part = b.run({ type: 'board.place', boardId: second }).partId as string;
    expect(b.part(part).moduleId).toBe(boardModuleId(second));
    b.run({ type: 'board.remove', id: second });
    expect(b.project.parts.some((item) => item.id === part)).toBe(false);
    expect(b.project.customModules.some((def) => def.board)).toBe(false);
  });

  it('carries what is placed on its PCB, held or not, as one component with it — not what something else holds (brief 189)', () => {
    const { b, module, chip, board } = bench();
    // The module is held by its site, the chip only stands there: both are the board's.
    expect([...boardCarriers(b.project)].sort()).toEqual([[chip, board], [module, board]].sort());
    // Held by something else, the chip stands where that puts it: it is its own again.
    const post = b.run({ type: 'part.add', moduleId: POST.id }).id as string;
    b.project.mates.push({ id: 'X1', a: { partId: post, portId: 'bottom' }, b: { partId: chip, portId: 'seat' } } as never);
    expect([...boardCarriers(b.project).keys()]).toEqual([module]);
    // Out of the robot, a board carries nothing.
    b.run({ type: 'part.remove', ids: [board] });
    expect(boardCarriers(b.project).size).toBe(0);
  });
});
