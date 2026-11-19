import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '../commands';
import { BUILTIN_CATALOG } from '../catalog';
import { createProject, makeLookup } from '../project';
import type { ModuleLookup, Project } from '../types';
import { assemblyText, boardPhases, boardProblems, bringUp, buildPlan, controllersOf, plannedFiles, readmeText, refRanges, shoppingCsv, shoppingPdf, stepStatus } from '.';
import { fitText, textWidth } from './pdf';

const catalogLookup: ModuleLookup = (id) => BUILTIN_CATALOG.find((m) => m.id === id);

/** A small robot with something of every kind: a printed part, servos, screws, a wire, a controller on a board, a Pi. */
function robot(): Project {
  let project = createProject('Test Bot');
  const run = (cmd: Command) => {
    const out = applyCommand(project, cmd, catalogLookup);
    project = out.project;
    return out.result;
  };
  run({ type: 'module.define', module: { id: 'test.bracket', name: 'Bracket', geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 4] } }] }, manufacturing: { process: '3d-print', material: 'PETG', note: 'Flat.' }, mass_g: 5 } });
  for (let i = 0; i < 3; i++) run({ type: 'part.add', moduleId: 'test.bracket' });
  for (let i = 0; i < 2; i++) run({ type: 'part.add', moduleId: 'motor.servo.ds3218' });
  for (let i = 0; i < 4; i++) run({ type: 'part.add', moduleId: 'fastener.screw.shcs-m3x10' });
  const esp = run({ type: 'part.add', moduleId: 'controller.esp32-devkit-v1' }).id as string;
  run({ type: 'part.add', moduleId: 'controller.raspberry-pi-zero-2w' });
  run({ type: 'firmware.write', partId: esp, path: 'main.ino', content: 'void setup() {}\nvoid loop() {}\n' });
  return project;
}

describe('the build plan', () => {
  const project = robot();
  const lookup = makeLookup(project, catalogLookup);
  const plan = buildPlan(project, lookup);

  it('sorts made parts by process and names their files after the part and how many', () => {
    expect(plan.make).toHaveLength(1);
    expect(plan.make[0]).toMatchObject({ shop: '3d-print', process: '3d-print', material: 'PETG', pieces: 3, mass_g: 15 });
    // No solid: drawn from simple shapes, so nothing exact to export — and the step says so.
    expect(plan.make[0].items[0]).toMatchObject({ file: 'bracket_x3', formats: [] });
    expect(stepStatus('make', plan, [], null).state).toBe('todo');
  });

  it('buys by standard group, electronics first, and counts pieces', () => {
    expect(plan.buy.map((l) => l.group)).toEqual(['electronics', 'electronics', 'motion', 'structure']);
    expect(plan.buy.find((l) => l.moduleId === 'motor.servo.ds3218')?.quantity).toBe(2);
    expect(stepStatus('buy', plan, [], null)).toMatchObject({ state: 'ready', summary: '4 kinds · 8 pieces' });
  });

  it('knows how each controller is programmed', () => {
    // Neither sits on a board of the robot: they are bought boards, only programmed.
    expect(plan.boards.flatMap((b) => b.controllers)).toEqual([]);
    const [esp, pi] = controllersOf(plan);
    expect(esp).toMatchObject({ route: 'built-in', uploader: 'esptool', sketch: 'main', pinMap: 'pins.h' });
    expect(pi).toMatchObject({ route: 'copy', pinMap: 'pins.py' });
    expect(pi.sketch).toBeUndefined();
    expect(stepStatus('boards', plan, [], null)).toMatchObject({ state: 'todo', summary: '2 controllers · to program' });
    const flashed = { toolchain: {} as never, job: null, results: { [esp.partId]: { action: 'upload', ok: true } as never } };
    expect(stepStatus('boards', plan, [], flashed).state).toBe('ready');
  });

  it('hands a chip it cannot write to its maker\'s tool, and says why', () => {
    const bare = { id: 'test.bare-avr', name: 'Bare ATmega', category: 'controller', geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] }, programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:uno', logicVoltage: 5, upload: { via: 'programmer', note: 'ISP header' } } };
    const other = { ...bare, id: 'test.mystery', name: 'Mystery MCU', programmable: { platform: 'pic', logicVoltage: 3.3 } };
    let p = project;
    for (const module of [bare, other]) {
      p = applyCommand(p, { type: 'module.define', module }, catalogLookup).project;
      p = applyCommand(p, { type: 'part.add', moduleId: module.id }, catalogLookup).project;
    }
    const routes = controllersOf(buildPlan(p, makeLookup(p, catalogLookup))).filter((i) => i.board !== 'ESP32 DevKit V1 (30-pin)' && i.route !== 'copy');
    expect(routes.map((i) => i.route)).toEqual(['vendor', 'vendor']);
    expect(routes[0].how).toMatch(/external programmer/);
    expect(routes[1].how).toMatch(/no board name/);
  });

  it('lays the build folder out in numbered steps', () => {
    const paths = plannedFiles(plan).map((f) => f.path);
    expect(paths).toContain('1-buy/shopping-list.pdf');
    expect(paths).toContain(`3-boards/bought-boards/${plan.controllers[0].folder}/main/main.ino`);
    expect(paths).toContain(`3-boards/bought-boards/${plan.controllers[0].folder}/main/pins.h`);
    expect(paths.some((p) => p.includes('/fabrication/'))).toBe(false); // nothing on the board
    expect(paths).toContain('4-assemble/assembly.txt');
    // The steps are numbered in the order they are done: buy, make, boards, assemble, apps.
    expect(readmeText(plan, '2026-11-19').match(/^\d\. .*$/gm)!.map((l) => l.slice(0, 12))).toEqual(['1. Buy the s', '2. Make the ', '3. The circu', '4. Assemble ', '5. Apps and ']);
  });

  it('writes the shopping list as CSV and as a PDF a reader can parse', () => {
    const csv = shoppingCsv(plan);
    expect(csv.split('\n')[0]).toMatch(/^Group,Quantity,Part/);
    expect(csv).toContain('M3×10');
    const pdf = shoppingPdf(plan, '2026-11-14');
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(pdf)).toBe(true); // plain ASCII: the × is an octal code
    // Every object sits where the cross-reference table says it does.
    const xref = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(pdf.slice(o, o + 12)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
  });
});

describe('small helpers', () => {
  it('counts board problems as a floor once diagnostics stops listing them', () => {
    const error = (code: string) => ({ severity: 'error' as const, code, message: '' });
    expect(boardProblems([error('pcb.clearance'), error('pcb.clearance')]).text).toBe('2');
    expect(boardProblems([...Array.from({ length: 8 }, () => error('pcb.clearance')), error('pcb.more')]).text).toBe('more than 8');
    expect(boardProblems([{ ...error('pcb.unplaced'), severity: 'info' }]).count).toBe(0);
  });

  it('writes designators in runs', () => {
    expect(refRanges(['M1', 'M2', 'M3', 'M4'])).toBe('M1–M4');
    expect(refRanges(['B1', 'B2', 'F5'])).toBe('B1, B2, F5');
    expect(refRanges(Array.from({ length: 40 }, (_, i) => `F${i * 2 + 1}`), 30)).toMatch(/… 40 in all$/);
  });

  it('measures and cuts text in Helvetica', () => {
    expect(textWidth('0000', 10)).toBeCloseTo(22.24);
    expect(textWidth('W', 10, true)).toBeCloseTo(9.44);
    const cut = fitText('A very long name of a part that does not fit', 60, 9);
    expect(cut.endsWith('…')).toBe(true);
    expect(textWidth(cut, 9)).toBeLessThanOrEqual(60);
  });
});
