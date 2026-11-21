import { describe, expect, it } from 'vitest';
import { buildPlan } from './build';
import { applyCommand, type Command } from './commands';
import { boresOf } from './drawing/bores';
import { describeGroup, holeGroups } from './drawing/holes';
import { parseThread } from './drawing/thread';
import type { CylinderFace } from './drawing/types';
import { makingIssues, normalizeManufacturing, stockText } from './making';
import { manufacturingProcesses, outlineUnavailable } from './makingProcesses';
import { createProject, makeLookup, normalizeProject } from './project';
import { buildTemplateModule } from './templates';
import type { Project } from './types';

const none = () => undefined;
const run = (project: Project, ...cmds: Command[]): Project => cmds.reduce((p, cmd) => applyCommand(p, cmd, none).project, project);
const made = (project: Project) => project.customModules[0].manufacturing!;
const codes = (project: Project) => makingIssues(project, makeLookup(project, none)).map((i) => i.code);

describe('making: metric threads', () => {
  it('knows the coarse pitch and the tap drill of the usual sizes', () => {
    expect(parseThread('M3')).toEqual({ name: 'M3', nominal: 3, pitch: 0.5, tap_drill: 2.5, coarse: true });
    expect(parseThread('m8')).toMatchObject({ name: 'M8', pitch: 1.25, tap_drill: 6.8 });
    expect(parseThread('M12')).toMatchObject({ pitch: 1.75, tap_drill: 10.2 });
  });

  it('takes a fine thread by its pitch, and guesses nothing', () => {
    expect(parseThread('M8x1')).toEqual({ name: 'M8x1', nominal: 8, pitch: 1, tap_drill: 7, coarse: false });
    // Written with its coarse pitch it is the coarse thread.
    expect(parseThread('M6 x 1').name).toBe('M6');
    expect(() => parseThread('M7')).toThrow(/give its pitch/);
    expect(() => parseThread('3 mm')).toThrow(/not a metric thread/);
    expect(() => parseThread('M3x2')).toThrow(/not one an M3 thread can have/);
  });
});

describe('making: what a part says of how it is made', () => {
  it('holds a route to its process, and stock to its form', () => {
    const laser = { process: 'laser-cut', material: 'Acrylic', stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser', note: ' outline ' }, { op: 'thread', on: [{ feature: 'hole', diameter: 3 }] }] };
    expect(normalizeManufacturing(laser)).toEqual({ process: 'laser-cut', material: 'Acrylic', stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser', note: 'outline' }, { op: 'thread', on: [{ feature: 'hole', diameter: 3 }] }] });
    expect(() => normalizeManufacturing({ ...laser, steps: [{ op: 'drill' }] })).toThrow(/starts with the step that gives it its shape — "laser"/);
    expect(() => normalizeManufacturing({ ...laser, stock: { form: 'tube', size: [20] } })).toThrow(/\[outer diameter, wall\]/);
    expect(() => normalizeManufacturing({ ...laser, steps: [{ op: 'laser' }, { op: 'other' }] })).toThrow(/has to say in its note/);
    expect(() => normalizeManufacturing({ ...laser, steps: [{ op: 'laser' }, { op: 'weld' }] })).toThrow(/op must be one of/);
    expect(() => normalizeManufacturing({ process: 'pcb', steps: [{ op: 'mill' }] })).toThrow(/board house/);
    // A process without a rule of its own may start with anything.
    expect(normalizeManufacturing({ process: 'other', steps: [{ op: 'saw' }] }).steps).toHaveLength(1);
    expect(stockText({ form: 'tube', size: [20, 2], note: 'drawn' })).toBe('tube Ø20 × 2 mm (drawn)');
  });

  it('puts a thread on a feature modelled at its nominal diameter, and on nothing else', () => {
    const feature = (over: object) => normalizeManufacturing({ process: 'cnc', tolerances: [{ feature: 'hole', diameter: 3, ...over }] }).tolerances![0];
    expect(feature({ thread: 'm3', thread_depth: 6 })).toEqual({ feature: 'hole', diameter: 3, thread: 'M3', thread_depth: 6 });
    expect(() => feature({ diameter: 2.5, thread: 'M3' })).toThrow(/modelled at the thread's nominal diameter — M3 is Ø3/);
    expect(() => feature({ thread: 'M3', fit: 'H7' })).toThrow(/takes no fit/);
    expect(() => feature({ thread_depth: 6 })).toThrow(/needs a thread/);
  });

  it('validates typed bends and distinguishes explicit processes from bench work', () => {
    const mixed = normalizeManufacturing({ process: 'laser-cut', steps: [{ op: 'laser' }, { op: 'bend', bend: { angle_deg: -90, inside_radius_mm: 2 } }, { op: 'thread' }] });
    expect(mixed.steps).toHaveLength(3);
    expect(mixed.steps?.[1]).toEqual({ op: 'bend', bend: { angle_deg: -90, inside_radius_mm: 2 } });
    expect(manufacturingProcesses(mixed)).toEqual(['laser-cut', 'sheet-metal']);
    expect(outlineUnavailable(mixed)).toContain('flat pattern');
    expect(outlineUnavailable({ process: 'laser-cut', steps: [{ op: 'laser' }, { op: 'deburr' }] })).toBeUndefined();
    expect(outlineUnavailable({ process: 'cnc', steps: [{ op: 'mill' }, { op: 'laser' }] })).toContain('own cutting profile');
    expect(() => normalizeManufacturing({ process: 'sheet-metal', steps: [{ op: 'laser' }, { op: 'bend', bend: { angle_deg: 180 } }] })).toThrow(/angle_deg/);
    expect(() => normalizeManufacturing({ process: 'laser-cut', steps: [{ op: 'laser', bend: { inside_radius_mm: 2 } }] })).toThrow(/for a bend step/);
  });
});

describe('making: a made part of a project', () => {
  const plate = buildTemplateModule({ template: 'plate', material: 'acrylic', name: 'Side plate' });
  const start = () => run(createProject('t'), { type: 'module.define', module: plate }, { type: 'part.add', moduleId: plate.id });

  it('is told what it leaves unsaid, until it says it', () => {
    let p = start();
    expect(made(p)).toMatchObject({ process: 'laser-cut', material: 'Acrylic' });
    expect(codes(p).sort()).toEqual(['make.no_route', 'make.no_stock']);
    p = run(p, { type: 'module.making', id: plate.id, stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser', note: 'outline and holes' }, { op: 'deburr' }] });
    expect(codes(p)).toEqual([]);
    // A thread that no step cuts.
    p = run(p, { type: 'module.tolerances', id: plate.id, tolerances: [{ feature: 'hole', diameter: 3, thread: 'M3' }] });
    expect(makingIssues(p, makeLookup(p, none))).toMatchObject([{ code: 'make.thread_step', severity: 'warning', message: expect.stringContaining('M3 (hole Ø3) is a thread no step of its route cuts'), parts: [p.parts[0].id] }]);
    p = run(p, { type: 'module.making', id: plate.id, steps: [{ op: 'laser' }, { op: 'thread', on: [{ feature: 'hole', diameter: 3 }] }] });
    expect(codes(p)).toEqual([]);
    // No material at all.
    expect(codes(run(createProject('t'), { type: 'module.define', module: { ...plate, parametric: undefined, manufacturing: { process: '3d-print' } } }, { type: 'part.add', moduleId: plate.id })).sort()).toEqual(['make.no_material', 'make.no_route', 'make.print_face']);
  });

  it('says how a printed part is printed, as numbers', () => {
    const printedPlate = { ...plate, parametric: undefined, manufacturing: { process: '3d-print', material: 'PETG', steps: [{ op: 'print' }] } };
    let p = run(createProject('t'), { type: 'module.define', module: printedPlate }, { type: 'part.add', moduleId: plate.id });
    // Which face lies on the bed is what no slicer profile can know.
    expect(makingIssues(p, makeLookup(p, none))).toMatchObject([{ code: 'make.print_face', severity: 'warning', message: expect.stringContaining('print.down') }]);
    p = run(p, { type: 'module.making', id: plate.id, print: { down: '+z', layer_mm: 0.2, walls: 4, infill: 0.4 } });
    expect(codes(p)).toEqual([]);
    // Settings given one by one are laid over the ones it has; null clears one, and null for all clears all.
    p = run(p, { type: 'module.making', id: plate.id, print: { supports: 'bed', walls: null } });
    expect(made(p).print).toEqual({ down: '+z', layer_mm: 0.2, infill: 0.4, supports: 'bed' });
    // An edit of its shape keeps them while it is still printed …
    p = run(p, { type: 'module.define', module: { ...printedPlate, description: 'Edited' } });
    expect(made(p).print).toEqual({ down: '+z', layer_mm: 0.2, infill: 0.4, supports: 'bed' });
    expect(() => run(p, { type: 'module.making', id: plate.id, print: { down: 'flat' } })).toThrow(/print\.down/);
    // … and a part that is no longer printed has none.
    p = run(p, { type: 'module.making', id: plate.id, process: 'cnc', steps: [{ op: 'mill' }] });
    expect(made(p).print).toBeUndefined();
    p = run(p, { type: 'module.making', id: plate.id, process: '3d-print', steps: [{ op: 'print' }], print: { down: '-z' } });
    expect(made(run(p, { type: 'module.making', id: plate.id, print: null })).print).toBeUndefined();
  });

  it('is as thick as the sheet it is cut from', () => {
    const thick = { ...plate, parametric: undefined, solid: { features: [{ op: 'box', size: [40, 30, 3.2] }], derived: { hash: 'x', bounds: { min: [-20, -15, 0], max: [20, 15, 3.2] }, volume_mm3: 3840, centerOfMass: [0, 0, 1.6], triangles: 12 } } };
    let p = run(createProject('t'), { type: 'module.define', module: thick }, { type: 'part.add', moduleId: plate.id });
    p = run(p, { type: 'module.making', id: plate.id, stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser' }] });
    expect(makingIssues(p, makeLookup(p, none))).toMatchObject([{ code: 'make.stock', severity: 'error', message: expect.stringContaining('3.2 mm thick, and its stock is a 3 mm sheet') }]);
    expect(codes(run(p, { type: 'module.making', id: plate.id, stock: { form: 'sheet', size: [3.2] } }))).toEqual([]);
    // What it is made of sets its mass: acrylic 1.18 g/cm³, then polycarbonate 1.20.
    expect(run(p, { type: 'module.making', id: plate.id, material: 'Polycarbonate' }).customModules[0].mass_g).toBe(4.6);
  });

  it('sets, keeps and clears its making through one command', () => {
    let p = run(start(), { type: 'module.making', id: plate.id, stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser' }, { op: 'finish', note: 'flame polish the edges' }], note: 'Keep the film on.' });
    expect(made(p)).toMatchObject({ process: 'laser-cut', stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser' }, { op: 'finish', note: 'flame polish the edges' }], note: 'Keep the film on.' });
    // A field left out stays; null clears it.
    p = run(p, { type: 'module.making', id: plate.id, note: null });
    expect(made(p).note).toBeUndefined();
    expect(made(p).steps).toHaveLength(2);
    // An edit of its shape keeps its route and stock while it is made the same way …
    p = run(p, { type: 'module.define', module: buildTemplateModule({ template: 'plate', material: 'acrylic', name: 'Side plate', params: { thickness: 5 } }) });
    expect(made(p)).toMatchObject({ stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser' }, { op: 'finish' }] });
    // … and it survives being saved and opened.
    expect(made(normalizeProject(JSON.parse(JSON.stringify(p))))).toEqual(made(p));
    // Made another way, the old route says nothing true any more.
    p = run(p, { type: 'module.define', module: buildTemplateModule({ template: 'plate', material: 'aluminium', name: 'Side plate' }) });
    expect(made(p).process).toBe('cnc');
    expect(made(p).steps).toBeUndefined();
    // A template chooses its own material; a route has to start as the process says.
    expect(() => run(p, { type: 'module.making', id: plate.id, material: 'Brass' })).toThrow(/made from a template/);
    expect(() => run(p, { type: 'module.making', id: plate.id, steps: [{ op: 'print' }] })).toThrow(/"mill" or "turn" or "saw"/);
    expect(() => run(p, { type: 'module.making', id: 'bearing.ball.608zz', steps: [] })).toThrow(/not a custom module/);
  });

  it('gives the build its route as how each part is made, and the drawing with its files', () => {
    const p = run(start(), { type: 'module.making', id: plate.id, stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser', note: 'outline and holes' }, { op: 'deburr' }], note: 'Keep the film on.' });
    const item = buildPlan(p, makeLookup(p, none)).make[0].items[0];
    expect(item).toMatchObject({ note: 'Laser cut — outline and holes\nDeburr\nKeep the film on.', stock: 'sheet 3 mm', formats: ['dxf', 'svg', 'pdf', 'drawing-dxf'] });
    // A circuit board is made from its fabrication files (brief 212): never a solid, and no drawing of this kind.
    const board = { ...plate, id: 'test.board', name: 'Board', parametric: undefined, manufacturing: { process: 'pcb', material: 'FR-4' } };
    const withBoard = run(p, { type: 'module.define', module: board }, { type: 'part.add', moduleId: board.id });
    expect(buildPlan(withBoard, makeLookup(withBoard, none)).make.find((g) => g.process === 'pcb')!.items[0].formats).toEqual(['gerber', 'odb', 'ipc2581', 'netlist', 'kicad', 'assembly']);
    // A step says which holes it works on.
    const reamed = run(p, { type: 'module.making', id: plate.id, steps: [{ op: 'laser' }, { op: 'ream', on: [{ feature: 'hole', diameter: 8 }], note: 'for the bearing' }] });
    expect(buildPlan(reamed, makeLookup(reamed, none)).make[0].items[0].note).toBe('Laser cut\nReam hole Ø8 — for the bearing\nKeep the film on.');
  });

  it('saves a complete edited manufacturing route and permits clearing its steps and stock', () => {
    const manufacturing = { process: 'laser-cut', material: 'Aluminium 5052', tolerance: 'm', stock: { form: 'sheet', size: [3] }, steps: [{ op: 'laser' }, { op: 'bend', bend: { angle_deg: 90, inside_radius_mm: 2 } }] };
    const p = run(start(), { type: 'module.define', module: { ...plate, manufacturing }, replaceManufacturing: true });
    const reopened = normalizeProject(JSON.parse(JSON.stringify(p)));
    expect(made(reopened)).toEqual(manufacturing);
    const item = buildPlan(reopened, makeLookup(reopened, none)).make[0].items[0];
    expect(item).toMatchObject({ note: 'Laser cut\nBend — 90° bend · inside R2 mm', formats: ['step', 'pdf', 'drawing-dxf'] });
    const cleared = run(reopened, { type: 'module.define', module: { ...plate, manufacturing: { process: 'laser-cut', material: 'Aluminium 5052', tolerance: 'm' } }, replaceManufacturing: true });
    expect(made(cleared)).toEqual({ process: 'laser-cut', material: 'Aluminium 5052', tolerance: 'm' });
  });
});

describe('making: the hole table', () => {
  const face = (over: Partial<CylinderFace>): CylinderFace => ({ center: [0, 0, 0], axis: [0, 0, 1], radius: 1.5, hole: true, from: -2, to: 2, sweep: 1, closed: [false, false], ...over });
  const bores = boresOf([face({}), face({ center: [10, 0, 0] }), face({ center: [20, 0, 0], radius: 4 }), face({ center: [30, 0, 0], radius: 4 })]);
  const views = [{ id: 'main', out: [0, 0, 1] as [number, number, number], right: [1, 0, 0] as [number, number, number] }];
  const bounds = { min: [-5, -5, -2] as [number, number, number], max: [35, 5, 2] as [number, number, number] };

  it('says the thread with its tap drill, and the step that works on a hole', () => {
    const { groups } = holeGroups(bores, views, bounds, {
      process: 'laser-cut',
      tolerances: [{ feature: 'hole', diameter: 3, thread: 'M3' }, { feature: 'hole', diameter: 8, fit: 'H7' }],
      // One of the two Ø8 holes is reamed: named by a point on its axis.
      steps: [{ op: 'laser' }, { op: 'ream', on: [{ feature: 'hole', diameter: 8, near: [20, 0, 0] }] }, { op: 'thread', on: [{ feature: 'hole', diameter: 3 }] }],
    });
    expect(groups.map(describeGroup)).toEqual(['2× M3 through · tap drill Ø2.5', 'Ø8 H7 (+0.015 / 0) through', 'Ø8 H7 (+0.015 / 0) through · ream']);
    expect(groups.map((g) => g.made_by)).toEqual([{ step: 3, op: 'thread' }, undefined, { step: 2, op: 'ream' }]);
    expect(groups[0].thread).toEqual({ name: 'M3', pitch: 0.5, tap_drill: 2.5 });
  });
});
