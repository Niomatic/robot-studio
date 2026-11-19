import { describe, expect, it } from 'vitest';
import { BOARD_FORMATS, formatsFor } from '../build';
import { applyCommand, type Command } from '../commands';
import { isHistoryScope, scopeOfCommand } from '../history';
import { meshOfStl, threeMfFiles } from '../mesh3mf';
import { createProject } from '../project';
import { buildTemplateModule } from '../templates';
import type { Project } from '../types';
import { nextItemId, normalizeItem, normalizeSetup } from './setup';

/** What a person or an agent lays over a made part's drawing (brief 211): checked whole, one command at a time. */

describe('a drawing setup as it is kept', () => {
  it('keeps what it says and nothing when it says nothing', () => {
    expect(normalizeSetup(undefined)).toBeUndefined();
    expect(normalizeSetup({ hide: [], at: { plan: null }, title: {} })).toBeUndefined();
    expect(normalizeSetup({ paper: 'A2', scale: 0.5, hide: ['iso', 'iso', 'side'], at: { plan: [40, 120] }, holes: 'table', moved: { 'callout:A': [3, 4] }, title: { drawn: 'MP' }, extra: 1 })).toEqual({
      paper: 'A2',
      scale: 0.5,
      hide: ['iso', 'side'],
      at: { plan: [40, 120] },
      holes: 'table',
      moved: { 'callout:A': [3, 4] },
      title: { drawn: 'MP' },
    });
  });

  it('refuses what no drawing can be', () => {
    expect(() => normalizeSetup({ paper: 'B5' })).toThrow(/paper/);
    expect(() => normalizeSetup({ scale: 3 })).toThrow(/standard scale/);
    expect(() => normalizeSetup({ hide: ['main'] })).toThrow(/hide/);
    expect(() => normalizeSetup({ at: { top: [0, 0] } })).toThrow(/no view/);
    expect(() => normalizeSetup({ items: [{ id: 'D1', kind: 'line', a: [0, 0], b: [1, 1] }, { id: 'D1', kind: 'line', a: [0, 0], b: [2, 2] }] })).toThrow(/ids of their own/);
  });

  it('checks every item, and names a new one by its kind', () => {
    expect(normalizeItem({ id: 'D1', kind: 'distance', view: 'main', a: [0, 0], b: [10, 0], along: 'x', upper: 0.1, lower: -0.1 })).toMatchObject({ offset: 10, upper: 0.1, lower: -0.1 });
    expect(() => normalizeItem({ id: 'D1', kind: 'distance', view: 'main', a: [1, 1], b: [1, 1], along: 'x' })).toThrow(/two different points/);
    expect(() => normalizeItem({ id: 'D1', kind: 'diameter', view: 'top', c: [0, 0], r: 2 })).toThrow(/view/);
    expect(() => normalizeItem({ id: 'N1', kind: 'note', at: [0, 0], text: '  ' })).toThrow(/text/);
    expect(() => normalizeItem({ id: 'X1', kind: 'arrow' })).toThrow(/kind must be/);
    const items = [normalizeItem({ id: 'D1', kind: 'radius', view: 'main', c: [0, 0], r: 3 }), normalizeItem({ id: 'N1', kind: 'note', at: [5, 5], text: 'Deburr' })];
    expect([nextItemId(items, 'angle'), nextItemId(items, 'note'), nextItemId(items, 'centre'), nextItemId(items, 'rect')]).toEqual(['D2', 'N2', 'C1', 'L1']);
  });
});

describe('the drawing commands', () => {
  const plate = buildTemplateModule({ template: 'plate', material: 'aluminium', name: 'Base plate' });
  const none = () => undefined;
  const run = (project: Project, cmd: Command) => applyCommand(project, cmd, none);
  const setup = (p: Project) => p.customModules[0].manufacturing!.drawing;
  const defined = run(createProject('t'), { type: 'module.define', module: plate }).project;

  it('sets the sheet, adds and replaces items, moves and hides its own dimensions', () => {
    let p = run(defined, { type: 'drawing.sheet', id: plate.id, paper: 'A4', hide: ['iso'], title: { drawn: 'MP' } }).project;
    expect(setup(p)).toEqual({ paper: 'A4', hide: ['iso'], title: { drawn: 'MP' } });
    const added = run(p, { type: 'drawing.item', id: plate.id, item: { kind: 'note', at: [100, 60], text: 'Deburr all edges' } });
    expect(added.result).toMatchObject({ item: { id: 'N1' } });
    p = run(added.project, { type: 'drawing.item', id: plate.id, item: { id: 'N1', kind: 'note', at: [110, 60], text: 'Deburr' } }).project;
    p = run(p, { type: 'drawing.item', id: plate.id, item: { kind: 'line', a: [0, 0], b: [10, 0] } }).project;
    expect(setup(p)!.items!.map((i) => [i.id, i.kind])).toEqual([['N1', 'note'], ['L1', 'line']]);
    p = run(p, { type: 'drawing.remove', id: plate.id, items: ['L1'] }).project;
    p = run(p, { type: 'drawing.annotation', id: plate.id, key: 'callout:A', moved: [5, 6] }).project;
    p = run(p, { type: 'drawing.annotation', id: plate.id, key: 'ord:main:x', hidden: true }).project;
    expect(setup(p)).toMatchObject({ items: [{ id: 'N1', text: 'Deburr' }], moved: { 'callout:A': [5, 6] }, hidden: ['ord:main:x'] });
    // Null puts things back; a setup that says nothing is taken away.
    p = run(p, { type: 'drawing.sheet', id: plate.id, paper: null, hide: null, title: { drawn: null } }).project;
    p = run(p, { type: 'drawing.annotation', id: plate.id, key: 'callout:A', moved: null }).project;
    p = run(p, { type: 'drawing.annotation', id: plate.id, key: 'ord:main:x', hidden: false }).project;
    p = run(p, { type: 'drawing.remove', id: plate.id, items: ['N1'] }).project;
    expect(setup(p)).toBeUndefined();
  });

  it('keeps the drawing when the part is defined again, and refuses what has no drawing', () => {
    const p = run(defined, { type: 'drawing.sheet', id: plate.id, paper: 'A2' }).project;
    const again = run(p, { type: 'module.define', module: { ...plate, name: 'Base plate v2' } }).project;
    expect(setup(again)).toEqual({ paper: 'A2' });
    expect(() => run(p, { type: 'drawing.sheet', id: 'no.such', paper: 'A4' })).toThrow(/not a custom module/);
    expect(() => run(p, { type: 'drawing.remove', id: plate.id, items: ['N9'] })).toThrow(/N9/);
  });

  it('is kept in a history of its own', () => {
    const scope = scopeOfCommand({ type: 'drawing.item', id: plate.id, item: {} });
    expect(scope).toBe(`edit:drawing:${plate.id}`);
    expect(isHistoryScope(scope)).toBe(true);
    expect(isHistoryScope('edit:drawing:')).toBe(false);
  });
});

describe('the files a made thing is handed over as', () => {
  it('follow from how it is made — a board never as a solid', () => {
    expect(formatsFor('3d-print')).toEqual(['stl', '3mf', 'step', 'pdf']);
    expect(formatsFor('laser-cut')).toEqual(['dxf', 'svg', 'pdf', 'drawing-dxf']);
    expect(formatsFor('cnc')).toEqual(['step', 'pdf', 'drawing-dxf']);
    expect(formatsFor('pcb')).toEqual(BOARD_FORMATS);
    expect(BOARD_FORMATS).toEqual(['gerber', 'odb', 'ipc2581', 'netlist', 'kicad', 'assembly']);
  });

  it('writes a mesh as 3MF: each vertex once, triangles without area left out', () => {
    // Three triangles: two sharing an edge, one whose corners meet.
    const tris = [
      [[0, 0, 0], [10, 0, 0], [0, 10, 0]],
      [[10, 0, 0], [10, 10, 0], [0, 10, 0]],
      [[1, 1, 1], [1, 1, 1], [2, 2, 2]],
    ];
    const stl = new Uint8Array(84 + tris.length * 50);
    const view = new DataView(stl.buffer);
    view.setUint32(80, tris.length, true);
    tris.forEach((t, i) => t.flat().forEach((v, j) => view.setFloat32(84 + i * 50 + 12 + j * 4, v, true)));
    const mesh = meshOfStl(stl);
    expect(mesh.vertices).toHaveLength(6);
    expect(mesh.triangles).toEqual([[0, 1, 2], [1, 3, 2]]);
    const files = threeMfFiles(stl, 'Foot & toe');
    expect(Object.keys(files)).toEqual(['[Content_Types].xml', '_rels/.rels', '3D/3dmodel.model']);
    expect(files['3D/3dmodel.model']).toContain('unit="millimeter"');
    expect(files['3D/3dmodel.model']).toContain('name="Foot &amp; toe"');
    expect(files['3D/3dmodel.model'].match(/<triangle /g)).toHaveLength(2);
    expect(() => meshOfStl(new Uint8Array(10))).toThrow(/binary STL/);
  });
});
