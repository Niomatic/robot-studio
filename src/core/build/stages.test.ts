import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from '../catalog';
import { applyCommand, type Command } from '../commands';
import { packProject, readManifest, toJson, unpackProject } from '../package';
import { processGuide, insertHole, GUIDED_SHOPS } from '../processGuides';
import { processIssues } from '../processChecks';
import { createProject, makeLookup, normalizeProject } from '../project';
import { shopOf } from '../shops';
import type { ModuleLookup, Project } from '../types';
import { assemblyText, benchText, benchTools, boardGuideHtml, boardMap, boardMapSvg, boardPhases, bringUp, buildPlan, mapSides, plannedFiles, stepNow, stepStatus, unfitted } from '.';

const catalog: ModuleLookup = (id) => BUILTIN_CATALOG.find((m) => m.id === id);

function build(...cmds: Command[]): { project: Project; lookup: ModuleLookup; ids: string[] } {
  let project = createProject('Stage Bot');
  const ids: string[] = [];
  for (const cmd of cmds) {
    const out = applyCommand(project, cmd, catalog);
    project = out.project;
    if (typeof out.result.id === 'string') ids.push(out.result.id);
  }
  return { project, lookup: makeLookup(project, catalog), ids };
}

const box = { primitives: [{ shape: { type: 'box' as const, size: [20, 20, 4] as [number, number, number] } }] };
const made = (id: string, name: string, manufacturing: Record<string, unknown>) => ({ type: 'module.define' as const, module: { id, name, geometry: box, manufacturing } });
const codes = (project: Project, lookup: ModuleLookup) => processIssues(project, lookup).map((i) => i.code).sort();

describe('make: every part goes to the shop its shape comes from', () => {
  const { project, lookup } = build(
    made('t.bracket', 'Bracket', { process: '3d-print', material: 'PETG', tolerance: 'c', steps: [{ op: 'print', note: 'Flat on the bed.' }, { op: 'insert', note: 'M3 × 5.7 heat-set insert', on: [{ feature: 'hole', diameter: 4 }] }] }),
    made('t.hub', 'Hub', { process: 'cnc', material: 'Aluminium 6061', stock: { form: 'rod', size: [30] }, tolerances: [{ feature: 'hole', diameter: 8, fit: 'H7' }, { feature: 'hole', diameter: 3, thread: 'M3' }], steps: [{ op: 'turn' }, { op: 'ream', on: [{ feature: 'hole', diameter: 8 }] }, { op: 'thread', on: [{ feature: 'hole', diameter: 3 }] }] }),
    made('t.plate', 'Plate', { process: 'cnc', material: 'Aluminium 6061', stock: { form: 'sheet', size: [4] }, steps: [{ op: 'mill' }, { op: 'deburr' }] }),
    { type: 'part.add', moduleId: 't.bracket' },
    { type: 'part.add', moduleId: 't.bracket' },
    { type: 'part.add', moduleId: 't.hub' },
    { type: 'part.add', moduleId: 't.plate' },
  );
  const plan = buildPlan(project, lookup);

  it('tells a turned part from a milled one, and lists the shops in the order a workshop is walked', () => {
    expect(shopOf({ process: 'cnc' })).toBe('cnc');
    expect(plan.make.map((g) => [g.shop, g.material, g.pieces])).toEqual([
      ['3d-print', 'PETG', 2],
      ['cnc-mill', 'Aluminium 6061', 1],
      ['cnc-turn', 'Aluminium 6061', 1],
    ]);
    const hub = plan.make[2].items[0];
    expect(hub).toMatchObject({ stock: 'round rod Ø30 mm', threads: ['M3'], fits: ['Ø8 H7'] });
    expect(hub.steps.map((s) => [s.op, s.on])).toEqual([['turn', undefined], ['ream', 'hole Ø8'], ['thread', 'hole Ø3']]);
    expect(plannedFiles(plan).map((f) => f.path)).toContain('2-make/bench-work.txt');
  });

  it('gathers what is done after the machines, with the tools it takes', () => {
    expect(plan.bench.map((b) => [b.op, b.part, b.quantity, b.tool])).toEqual([
      ['ream', 'Hub', 1, 'reamer Ø8 H7'],
      ['thread', 'Hub', 1, 'M3 tap · tap drill Ø2.5'],
      ['insert', 'Bracket', 2, undefined],
      ['deburr', 'Plate', 1, undefined],
    ]);
    expect(benchTools(plan.bench)).toEqual(['reamer Ø8 H7', 'M3 tap · tap drill Ø2.5']);
    expect(benchText('Stage Bot', plan.bench)).toMatch(/Press in\n +2 × Bracket — hole Ø4 — M3 × 5\.7 heat-set insert/);
  });

  it('reopens a grouped metric tap and shaft thread from a project package with the correct bench tools', () => {
    const part = { ...made('t.stem', 'Stem', { process: 'cnc', steps: [{ op: 'turn' }, { op: 'thread' }] }).module,
      solid: { features: [
        { op: 'box', size: [24, 16, 6] },
        { op: 'cylinder', radius: 3, height: 5, base: [0, 0, 3] },
        { op: 'hole', at: [6, 0, 3], positions: [{ at: [-6, 0, 3] }], diameter: 3, preset: { kind: 'tapped', size: 'M3' },
          profile: { type: 'tapped', thread: 'M3', representation: 'tap-drill' } },
        { op: 'externalThread', thread: 'M6', at: [0, 0, 8], axis: [0, 0, -1], length: 3, representation: 'modeled' },
      ] },
    };
    const fixture = build({ type: 'module.define', module: part }, { type: 'part.add', moduleId: 't.stem' });
    const written = packProject({ project: fixture.project, library: [], generator: 'test' });
    const reopened = normalizeProject(unpackProject(readManifest(toJson(written.manifest)), path => written.texts[path]).project);
    const lookup = makeLookup(reopened, catalog);
    expect(lookup('t.stem')?.solid?.features).toEqual(part.solid.features);
    expect(benchTools(buildPlan(reopened, lookup).bench)).toEqual(['M3 tap · tap drill Ø2.5', 'M6 die']);
  });

  it('is not ready while a workshop would have to ask', () => {
    expect(stepStatus('make', plan, [], null).state).toBe('todo'); // no exact solid
    const unsaid = [{ severity: 'warning' as const, code: 'make.no_route', message: 'x' }];
    expect(stepStatus('make', { ...plan, make: plan.make.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, formats: ['step' as const] })) })) }, unsaid, null)).toMatchObject({ state: 'todo', summary: expect.stringContaining('1 thing unsaid') });
  });
});

describe('make: what a part asks of its shop that the shop cannot do', () => {
  it('refuses a small thread tapped into a print, and names the insert hole', () => {
    const tapped = build(made('t.p', 'Printed', { process: '3d-print', material: 'PETG', tolerances: [{ feature: 'hole', diameter: 3, thread: 'M3' }], steps: [{ op: 'print' }, { op: 'thread' }] }), { type: 'part.add', moduleId: 't.p' });
    const issue = processIssues(tapped.project, tapped.lookup)[0];
    expect(issue).toMatchObject({ code: 'make.print_thread', severity: 'warning', parts: tapped.ids.slice(-1) });
    expect(issue.message).toMatch(/heat-set insert.*M3: a Ø4 hole/);
    // M8 holds in plastic; an insert named for the hole is the thread.
    const big = build(made('t.p', 'Printed', { process: '3d-print', material: 'PETG', tolerances: [{ feature: 'hole', diameter: 8, thread: 'M8' }], steps: [{ op: 'print' }, { op: 'thread' }] }), { type: 'part.add', moduleId: 't.p' });
    expect(codes(big.project, big.lookup)).toEqual([]);
    expect(insertHole('M4')).toBe(5.7);
    expect(insertHole('M12')).toBeUndefined();
  });

  it('asks for the step that makes a close fit, and for a tolerance a printer holds', () => {
    const fit = { feature: 'hole', diameter: 8, fit: 'H7' };
    const left = build(made('t.p', 'Printed', { process: '3d-print', material: 'PETG', tolerance: 'f', tolerances: [fit], steps: [{ op: 'print' }] }), { type: 'part.add', moduleId: 't.p' });
    expect(codes(left.project, left.lookup)).toEqual(['make.fit_step', 'make.print_tolerance']);
    const reamed = build(made('t.p', 'Printed', { process: '3d-print', material: 'PETG', tolerance: 'c', tolerances: [fit, { feature: 'hole', diameter: 3.4, fit: 'H13' }], steps: [{ op: 'print' }, { op: 'ream', on: [{ feature: 'hole', diameter: 8 }] }] }), { type: 'part.add', moduleId: 't.p' });
    expect(codes(reamed.project, reamed.lookup)).toEqual([]);
    // A mill cuts to size by itself.
    const milled = build(made('t.m', 'Milled', { process: 'cnc', material: 'Aluminium 6061', tolerance: 'f', tolerances: [fit], steps: [{ op: 'mill' }] }), { type: 'part.add', moduleId: 't.m' });
    expect(codes(milled.project, milled.lookup)).toEqual([]);
  });

  it('knows a laser cuts no hole smaller than its sheet is thick', () => {
    const sheet = { process: 'laser-cut', material: 'Acrylic', stock: { form: 'sheet', size: [5] }, tolerances: [{ feature: 'hole', diameter: 3, fit: 'H13' }] };
    const cut = build(made('t.l', 'Panel', { ...sheet, steps: [{ op: 'laser' }] }), { type: 'part.add', moduleId: 't.l' });
    expect(codes(cut.project, cut.lookup)).toEqual(['make.laser_hole']);
    const drilled = build(made('t.l', 'Panel', { ...sheet, steps: [{ op: 'laser' }, { op: 'drill', on: [{ feature: 'hole', diameter: 3 }] }] }), { type: 'part.add', moduleId: 't.l' });
    expect(codes(drilled.project, drilled.lookup)).toEqual([]);
  });

  it('has rules for every shop a part can be designed for, each with its sources', () => {
    expect(GUIDED_SHOPS).toEqual(['3d-print', 'laser-cut', 'cnc-mill', 'cnc-turn', 'sheet-metal']);
    for (const shop of GUIDED_SHOPS) {
      const guide = processGuide(shop)!;
      expect(guide.rules.length, shop).toBeGreaterThanOrEqual(6);
      expect(guide.rules.some((r) => r.id === 'threads'), shop).toBe(true);
      expect(new Set(guide.rules.map((r) => r.id)).size, shop).toBe(guide.rules.length);
      expect(guide.sources.length, shop).toBeGreaterThan(0);
    }
    // A machined part that does not say yet whether it is milled or turned is given the mill's rules.
    expect(processGuide('cnc')).toBe(processGuide('cnc-mill'));
    expect(processGuide('pcb')).toBeUndefined();
  });
});

describe('boards: made with the parts — ordered, assembled, tested — and their controllers programmed after', () => {
  const { project, lookup, ids } = build(
    { type: 'part.add', moduleId: 'controller.esp32-devkit-v1', boardId: 'PCB1' },
    { type: 'part.add', moduleId: 'power.pololu.d24v50f5-2851', boardId: 'PCB1' },
    { type: 'part.add', moduleId: 'controller.raspberry-pi-zero-2w' },
  );
  const [esp, reg] = ids;
  let p = project;
  const run = (cmd: Command) => (p = applyCommand(p, cmd, catalog).project);
  run({ type: 'pcb.place', partId: esp, x: 30, y: 30 });
  run({ type: 'pcb.place', partId: reg, x: 70, y: 30 });
  run({ type: 'net.connect', pins: [{ partId: reg, pinId: 'OUT+' }, { partId: esp, pinId: 'VIN' }], name: '+5V' });
  run({ type: 'net.connect', pins: [{ partId: reg, pinId: 'GND' }, { partId: esp, pinId: 'GND' }], name: 'GND' });
  const plan = buildPlan(p, makeLookup(p, catalog));
  const [board] = plan.boards;

  it('puts each controller with the board it sits on, and the others among the bought boards', () => {
    expect(board.controllers.map((c) => c.partId)).toEqual([esp]);
    expect(plan.controllers.map((c) => c.board)).toEqual(['Raspberry Pi Zero 2 W']);
    expect(board.parts.map((l) => [l.mount, l.quantity, l.side])).toEqual([['module', 1, 'top'], ['module', 1, 'top']]);
    expect(board.facts).toMatchObject({ layers: 2, placed: 2, traces: 0 });
  });

  it('knows its rails, and says which has no test point', () => {
    expect(board.rails).toEqual([{ net: 'GND', kind: 'ground', at: [] }, { net: '+5V', kind: 'power', at: [] }]);
    const phases = boardPhases(board, []);
    expect(Object.keys(phases)).toEqual(['order', 'assemble', 'test']);
    expect(phases.order).toMatchObject({ state: 'todo', verdict: expect.stringContaining('not routed') });
    expect(phases.assemble).toMatchObject({ state: 'ready', summary: '2 parts to solder' });
    expect(phases.test).toMatchObject({ state: 'todo', verdict: expect.stringContaining('+5V has no test point') });
    // A board that is not ready to order keeps Make to do; its controllers are the program step's.
    expect(stepStatus('make', plan, [], null)).toMatchObject({ state: 'todo', summary: '1 board · board not ready' });
    expect(stepStatus('program', plan, [], null)).toMatchObject({ state: 'todo', summary: '2 controllers · 1 not programmed' });
    const steps = bringUp(board);
    expect(steps[1]).toMatch(/\+5V must not be joined to GND/);
    expect(steps.some((s) => /With the modules still off their headers/.test(s))).toBe(true);
    expect(steps[steps.length - 1]).toContain(`Program ${esp}`);
  });

  it('lays each board out in its own folder of the make step, and every controller in the program step', () => {
    const paths = plannedFiles(plan).map((f) => f.path);
    for (const end of ['fabrication/gerbers/', 'assembly/bom.csv', 'assembly/positions.csv', 'assembly/assembly-guide.html', 'test/bring-up.txt']) expect(paths, end).toContain(`2-make/boards/${board.folder}/${end}`);
    for (const c of [...board.controllers, ...plan.controllers]) expect(paths).toContain(`3-program/${c.folder}/HOW-TO.txt`);
    expect(paths.some((path) => path.startsWith('3-boards'))).toBe(false);
  });

  it('draws the board as a map of what goes where, each side as it is looked at', () => {
    const map = boardMap(p, makeLookup(p, catalog), board.id);
    expect(map.parts.map((m) => [m.ref, m.side])).toEqual([[esp, 'top'], [reg, 'top']]);
    expect(map.parts[0].pads.some((pad) => pad.first)).toBe(true);
    expect(mapSides(map)).toEqual(['top']);
    const svg = boardMapSvg(map, 'top');
    expect(svg).toContain(`data-ref="${esp}"`);
    expect(svg).toContain('class="bm-board"');
    // The bottom is seen from below: the same part stands at the other end of the board.
    const xOf = (side: 'top' | 'bottom') => Number(/<text class="bm-ref" x="([\d.]+)"/.exec(boardMapSvg({ ...map, parts: map.parts.map((m) => ({ ...m, side })) }, side))![1]);
    expect(xOf('top') + xOf('bottom')).toBeCloseTo(map.width, 3);
    const html = boardGuideHtml('Test Bot', board, map, '2026-11-19');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain(`data-refs="${reg}"`);
    expect(html).toContain('1. Module on headers');
    expect(html).not.toMatch(/<script[^>]+src=|<link /);
  });

  it('cleans up a build folder written before: the boards step went into make and program', () => {
    expect(stepNow({ step: 'boards' as never, path: '3-boards/pcb1-x/fabrication/a.zip' })).toBe('make');
    expect(stepNow({ step: 'boards' as never, path: '3-boards/pcb1-x/program/U1-esp32/main.ino' })).toBe('program');
    expect(stepNow({ step: 'boards' as never, path: '3-boards/bought-boards/U2-pi/HOW-TO.txt' })).toBe('program');
    expect(stepNow({ step: 'board' as never, path: '3-board/a.zip' })).toBe('make');
    expect(stepNow({ step: 'buy', path: '1-buy/shopping-list.csv' })).toBe('buy');
    expect(stepNow({ step: null, path: 'README.txt' })).toBeNull();
  });
});

describe('assemble: the order the design gives, and the steps its designer writes', () => {
  const cmds: Command[] = [{ type: 'assembly.create', name: 'Body' }];
  for (const n of [1, 2, 3]) cmds.push({ type: 'assembly.create', name: `Leg ${n}` });
  const base = build(...cmds);
  const [body, ...legs] = base.project.assemblies.map((a) => a.id);
  let p = base.project;
  const add = (moduleId: string, assemblyId?: string) => {
    const out = applyCommand(p, { type: 'part.add', moduleId, ...(assemblyId ? { assemblyId } : {}) }, catalog);
    p = out.project;
    return out.result.id as string;
  };
  const servos = legs.map((leg) => {
    const servo = add('motor.servo.ds3218', leg);
    add('fastener.screw.shcs-m3x10', leg);
    add('fastener.screw.shcs-m3x10', leg);
    return servo;
  });
  const board = add('controller.esp32-devkit-v1', body);
  const lookup = makeLookup(p, catalog);

  it('builds every sub-assembly before the one it goes into, alike ones as one stage', () => {
    const { stages } = buildPlan(p, lookup).assembly;
    expect(stages.map((s) => [s.title, s.count, s.pieces])).toEqual([
      ['Body', 1, 1],
      ['Leg 1 … Leg 3', 3, 3],
      ['Stage Bot', 1, 0],
    ]);
    expect(stages[1].kit.map((k) => [k.quantity, k.fastener])).toEqual([[1, false], [2, true]]);
    expect(stages[2].takes).toEqual(['Body', '3 × Leg']);
    expect(stepStatus('assemble', buildPlan(p, lookup), [], null)).toMatchObject({ state: 'todo', summary: '4 sub-assemblies · steps not written' });
  });

  it('takes the whole sequence at once, each part in one step', () => {
    const set = (steps: unknown) => applyCommand(p, { type: 'assembly.steps.set', steps: steps as never }, catalog);
    expect(() => set([{ title: 'x', parts: ['NOPE'] }])).toThrow(/no part "NOPE"/);
    expect(() => set([{ title: 'a', parts: [servos[0]] }, { title: 'b', parts: [servos[0]] }])).toThrow(/already fitted in step 1/);
    expect(() => set([{ title: ' ' }])).toThrow(/needs a title/);
    expect(() => set([{ title: 'x', assembly: 'Wing' }])).toThrow(/no sub-assembly "Wing"/);
    const written = set([
      { title: 'Centre the servos', text: 'Power each and send it to 90° before its horn goes on.', parts: servos, tools: ['servo tester', 'servo tester'] },
      { title: 'Seat the controller', assembly: 'Body', parts: [board], tools: ['2.5 mm hex key'] },
    ]).project;
    expect(written.assemblySteps).toEqual([
      { id: 'S1', title: 'Centre the servos', text: 'Power each and send it to 90° before its horn goes on.', parts: servos, tools: ['servo tester'] },
      { id: 'S2', title: 'Seat the controller', assemblyId: body, parts: [board], tools: ['2.5 mm hex key'] },
    ]);
    const plan = buildPlan(written, makeLookup(written, catalog));
    expect(plan.assembly.steps[0].kit).toMatchObject([{ quantity: 3, name: expect.stringContaining('DS3218') }]);
    expect(plan.assembly.tools).toEqual(['servo tester', '2.5 mm hex key']);
    expect(stepStatus('assemble', plan, [], null)).toMatchObject({ state: 'ready', summary: '2 steps · 4 sub-assemblies' });
    expect(unfitted(written, makeLookup(written, catalog))).toEqual([]);
    expect(assemblyText('Stage Bot', plan.assembly)).toMatch(/1\. Centre the servos\n {3}Power each/);

    // A part that goes takes its name out of the step; the step stays. The package keeps the steps in a file of their own.
    const less = applyCommand(written, { type: 'part.remove', ids: [board] }, catalog).project;
    expect(less.assemblySteps![1]).toEqual({ id: 'S2', title: 'Seat the controller', assemblyId: body, tools: ['2.5 mm hex key'] });
    const pkg = packProject({ project: written, library: [], generator: 'test' });
    expect(pkg.manifest.files.map((f) => f.path)).toContain('mechanical/assembly-steps.json');
    const back = unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path]).project;
    expect(back.assemblySteps).toEqual(written.assemblySteps);
    expect(applyCommand(written, { type: 'assembly.steps.set', steps: null }, catalog).project.assemblySteps).toBeUndefined();
  });
});

describe('apps: by where they run', () => {
  it('lists an app under its platform, and a button under what it does', () => {
    let { project } = build();
    const run = (cmd: Command) => (project = applyCommand(project, cmd, catalog).project);
    run({ type: 'extension.set', id: 'panel', title: 'Control panel', files: ['panel.py'], actions: [{ label: 'Open', kind: 'run', file: 'panel.py' }] });
    run({ type: 'extension.set', id: 'fleet', title: 'Fleet site', platform: 'server', files: ['deploy.py', 'index.html'], actions: [{ label: 'Deploy', kind: 'run', file: 'deploy.py', role: 'deploy' }, { label: 'Preview', kind: 'open', file: 'index.html' }] });
    run({ type: 'extension.set', id: 'phone', title: 'Phone remote', platform: 'mobile', files: ['build.py'], actions: [{ label: 'Build the app', kind: 'run', file: 'build.py', role: 'build' }] });
    const plan = buildPlan(project, makeLookup(project, catalog));
    expect(plan.apps.map((g) => [g.platform, g.apps.map((e) => e.id)])).toEqual([['desktop', ['panel']], ['server', ['fleet']], ['mobile', ['phone']]]);
    expect(project.extensions![0].platform).toBeUndefined(); // this computer is the default, and is not written
    expect(project.extensions![1].actions[0]).toMatchObject({ role: 'deploy' });
    expect(() => run({ type: 'extension.set', id: 'fleet', actions: [{ label: 'Preview', kind: 'open', file: 'index.html', role: 'build' }] })).toThrow(/opens a page/);
    expect(() => run({ type: 'extension.set', id: 'fleet', platform: 'cloud' as never })).toThrow(/desktop, server, mobile/);
    expect(plannedFiles(plan).map((f) => f.path)).toContain('5-apps/fleet/deploy.py');
    expect(stepStatus('apps', plan, [], null)).toMatchObject({ state: 'ready', summary: '3 made for this robot' });
  });
});
