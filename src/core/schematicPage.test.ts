import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, normalizeProject } from './project';
import { frameAround, frameGeometry, frameSize, SHEET_MM } from './schematicFrame';
import { arrowHead } from './schematicShapes';
import { boardSheets } from './schematicSheets';
import { standardModule } from './library/standard';
import { ercGroups, ercSourceKey } from './schematicErc';
import type { Project } from './types';

/** Brief 166, step S2: a page's frame and title block, its lines, arrows and rectangles, the order of pages, the ERC's words. */

const lookup = (id: string) => standardModule(id);
function sheet() {
  let project: Project = createProject('Page');
  const run = (command: Command) => {
    const outcome = applyCommand(project, command, lookup);
    project = outcome.project;
    return outcome.result;
  };
  return { get project() { return project; }, run };
}
const page = (project: Project, id = 'SCH1') => boardSheets(project, 'PCB1').find((item) => item.id === id)!;

describe('a page\'s frame', () => {
  it('is as large as its paper, its title block at the bottom right of the border', () => {
    const [w, h] = frameSize({ paper: 'A4' });
    expect(w * SHEET_MM).toBeCloseTo(297);
    expect(h * SHEET_MM).toBeCloseTo(210);
    expect(frameSize({ paper: 'A4', portrait: true })[0] * SHEET_MM).toBeCloseTo(210);
    const g = frameGeometry({ paper: 'A3', x: 0, y: 0 });
    expect(g.title.x1).toBe(g.inner.x1);
    expect(g.title.y1).toBe(g.inner.y1);
    expect(g.columns.map((column) => column.label)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(g.rows.map((row) => row.label)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('is placed round what the page draws, on the smallest paper that holds it', () => {
    const small = frameAround({ x0: 0, y0: 0, x1: 800, y1: 600 });
    expect(small.paper).toBe('A4');
    const g = frameGeometry(small);
    expect(g.inner.x0).toBeLessThanOrEqual(0);
    expect(g.inner.x1).toBeGreaterThanOrEqual(800);
    expect(g.title.y0).toBeGreaterThanOrEqual(600);
    expect(frameAround({ x0: 0, y0: 0, x1: 3000, y1: 1500 }).paper).toBe('A3');
    expect(frameAround({ x0: 0, y0: 0, x1: 1e5, y1: 1e5 }).paper).toBe('A0');
  });

  it('is set, moved, taken away, and the title block with it, each one step', () => {
    const t = sheet();
    t.run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1', schematic: { x: 100, y: 100 } });
    t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: {}, titleBlock: { company: ' Robot lab ', revision: 'B', drawnBy: '' } });
    expect(page(t.project).frame?.paper).toBe('A4');
    expect(t.project.titleBlock).toEqual({ company: 'Robot lab', revision: 'B' });
    expect(page(t.project).editedAt).toBeTruthy();
    t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: { paper: 'A2', portrait: true, x: -400, y: -200 } });
    expect(page(t.project).frame).toEqual({ paper: 'A2', portrait: true, x: -400, y: -200 });
    expect(t.project.titleBlock?.company).toBe('Robot lab');
    expect(() => t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: { paper: 'B5' as never } })).toThrow(/A4/);
    expect(() => t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: { x: 10 } })).toThrow(/both x and y/);
    t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: null, titleBlock: null });
    expect(page(t.project).frame).toBeUndefined();
    expect(t.project.titleBlock).toBeUndefined();
  });
});

describe('lines, arrows and rectangles on a page', () => {
  it('are drawn, changed, kept in the package and removed', () => {
    const t = sheet();
    t.run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1' });
    expect(t.run({ type: 'schematic.shape.set', boardId: 'PCB1', sheetId: 'SCH1', kind: 'rect', from: [0, 0], to: [200, 120], dashed: true }).id).toBe('G1');
    t.run({ type: 'schematic.shape.set', boardId: 'PCB1', sheetId: 'SCH1', kind: 'arrow', from: [300, 40], to: [220, 40] });
    t.run({ type: 'schematic.shape.set', boardId: 'PCB1', sheetId: 'SCH1', id: 'G2', kind: 'line', to: [220, 60] });
    t.run({ type: 'schematic.frame.set', boardId: 'PCB1', sheetId: 'SCH1', frame: { paper: 'A3', x: 0, y: 0 }, titleBlock: { revision: 'C' } });
    expect(page(t.project).shapes).toEqual([{ id: 'G1', kind: 'rect', from: [0, 0], to: [200, 120], dashed: true }, { id: 'G2', kind: 'line', from: [300, 40], to: [220, 60] }]);
    expect(() => t.run({ type: 'schematic.shape.set', boardId: 'PCB1', sheetId: 'SCH1', kind: 'line', from: [5, 5], to: [5, 5] })).toThrow(/two different points/);
    expect(() => t.run({ type: 'schematic.shape.set', boardId: 'PCB1', sheetId: 'SCH1', kind: 'circle' as never, from: [0, 0], to: [1, 1] })).toThrow(/line, arrow, rect/);
    const again = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(page(again).shapes).toEqual(page(t.project).shapes);
    const pkg = packProject({ project: t.project, library: [], generator: 'test' });
    const read = normalizeProject(unpackProject(readManifest(toJson(pkg.manifest)), (path) => pkg.texts[path], (path) => pkg.binaries[path]).project);
    expect(page(read).shapes).toEqual(page(t.project).shapes);
    expect(page(read).frame).toEqual({ paper: 'A3', x: 0, y: 0 });
    expect(read.titleBlock).toEqual({ revision: 'C' });
    t.run({ type: 'schematic.shape.remove', boardId: 'PCB1', sheetId: 'SCH1', ids: ['G1', 'G2'] });
    expect(page(t.project).shapes).toBeUndefined();
  });

  it('draws an arrow\'s head back from its tip, on both sides', () => {
    const [left, right] = arrowHead([0, 0], [100, 0]);
    expect(left[0]).toBeCloseTo(86);
    expect(right[0]).toBeCloseTo(86);
    expect(left[1]).toBeCloseTo(6);
    expect(right[1]).toBeCloseTo(-6);
  });
});

describe('the order of a board\'s pages', () => {
  it('moves a page, and keeps the first page first', () => {
    const t = sheet();
    for (const name of ['Power', 'Sensors', 'Motors']) t.run({ type: 'schematic.sheet.create', boardId: 'PCB1', name });
    t.run({ type: 'schematic.sheet.move', boardId: 'PCB1', id: 'SCH4', to: 1 });
    expect(boardSheets(t.project, 'PCB1').map((item) => item.name)).toEqual(['Main schematic', 'Motors', 'Power', 'Sensors']);
    t.run({ type: 'schematic.sheet.move', boardId: 'PCB1', id: 'SCH4', to: 0 });
    expect(boardSheets(t.project, 'PCB1')[0].id).toBe('SCH1');
    expect(() => t.run({ type: 'schematic.sheet.move', boardId: 'PCB1', id: 'SCH1', to: 2 })).toThrow(/stays first/);
    expect(boardSheets(normalizeProject(JSON.parse(JSON.stringify(t.project))), 'PCB1').map((item) => item.id)).toEqual(boardSheets(t.project, 'PCB1').map((item) => item.id));
  });
});

describe('KiCad\'s rule check, as the window reads it', () => {
  it('knows when the schematic changed since, and groups errors first', () => {
    const t = sheet();
    const r = String(t.run({ type: 'part.add', moduleId: 'std.r.0603.10k.1pct', boardId: 'PCB1' }).id);
    const key = ercSourceKey(t.project, lookup);
    t.run({ type: 'schematic.note.set', boardId: 'PCB1', sheetId: 'SCH1', x: 0, y: 0, text: 'A note changes no rule' });
    expect(ercSourceKey(t.project, lookup)).toBe(key);
    t.run({ type: 'schematic.noConnect', pins: [{ partId: r, pinId: '1' }], on: true });
    expect(ercSourceKey(t.project, lookup)).not.toBe(key);
    const v = (id: string, rule: string, severity: 'error' | 'warning') => ({ id, rule, severity, message: '', excluded: false, parts: [], nets: [], pins: [] });
    expect(ercGroups([v('1', 'similar_labels', 'warning'), v('2', 'pin_to_pin', 'error'), v('3', 'pin_to_pin', 'warning')]).map((group) => [group.rule, group.severity, group.violations.length])).toEqual([['pin_to_pin', 'error', 2], ['similar_labels', 'warning', 1]]);
  });
});
