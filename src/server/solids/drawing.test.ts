import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer, type StudioServer } from '../http';

/**
 * A made part taken from its solid to its manufacturing drawing, through MCP on a private
 * server, the way an agent does it: tolerances set, the drawing read back as data, the
 * sheet and the laser outline written as files.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-drawing-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'drawing', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});

afterAll(async () => {
  await client.close();
  await server.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the folder for a moment */
  }
});

async function call<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string }[] };
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(text);
  return JSON.parse(text) as T;
}

it('carries a standard workshop feature from MCP through the saved solid, drawing and exported sheet', async () => {
  const features = [
    { op: 'box', size: [32, 16, 6], center: [0, 0, 3] },
    { op: 'cylinder', radius: 3, height: 4, base: [0, 0, 6] },
    { op: 'hole', at: [-6, 0, 6], positions: [{ at: [6, 0, 6] }], diameter: 3, preset: { kind: 'tapped', size: 'M3' },
      profile: { type: 'tapped', thread: 'M3', representation: 'tap-drill', depth: 3 } },
    { op: 'hole', at: [12, 0, 6], entry: 'face', depth: 5, diameter: 3.4, preset: { kind: 'counterbore', size: 'M3' }, profile: { type: 'counterbore', diameter: 6.5, depth: 3.4 } },
    { op: 'externalThread', at: [0, 0, 10], axis: [0, 0, -1], length: 2, thread: 'M6', representation: 'modeled' },
  ];
  const made = await call('create_solid_part', { name: 'Thread wizard fixture', features, material: 'aluminium', place: false });
  const moduleId = made.moduleId ?? 'custom.thread-wizard-fixture';
  const stored = await call('get_solid', { moduleId });
  expect(stored.features).toEqual(features);
  const drawing = await call('get_drawing', { moduleId });
  const tap = drawing.holes.find((h: any) => h.thread?.name === 'M3');
  expect(tap).toMatchObject({ diameter: 3, thread: { tap_drill: 2.5, depth: 3 }, places: [{}, {}] });
  expect(tap.callout).toMatch(/2× M3 through, thread 3 deep/);
  expect(drawing.holes.find((h: any) => h.diameter === 3.4)).toMatchObject({ through: false, length: 5, callout: expect.stringContaining('DIN 974-1 M3 · counterbore Ø6.5 × 3.4 deep') });
  expect(drawing.holes.some((h: any) => h.diameter === 6.5)).toBe(false);
  const shaft = drawing.holes.find((h: any) => h.kind === 'shaft' && h.thread);
  expect(shaft.thread).toEqual({ name: 'M6', pitch: 1, depth: 2 });
  expect(shaft.callout).toContain('external thread 2 long');
  expect(drawing.warnings.filter((w: string) => w.includes('applies to nothing'))).toEqual([]);
  const svg = readFileSync((await call('export_drawing', { moduleId, format: 'svg' })).path, 'utf8');
  expect(svg).toContain('M6');
}, 60000);

/** The open issues of one kind, once the analysis of the last change has settled. */
async function issues(code: string): Promise<{ code: string; message: string }[]> {
  for (;;) {
    const checks = await call('run_checks');
    if (!checks.pending) return checks.issues.filter((i: { code: string }) => i.code === code);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** A 60 × 40 × 10 plate: rounded corners, a bearing seat Ø8 through it, a blind hole Ø4 × 6, a cross hole Ø3 along X. */
const PLATE = [
  { op: 'box', size: [60, 40, 10], center: [0, 0, 5] },
  { op: 'fillet', radius: 5, edges: { direction: 'Z' } },
  { op: 'hole', diameter: 8, at: [10, 5, 10] },
  { op: 'hole', diameter: 4, at: [-20, -10, 10], depth: 6 },
  { op: 'hole', diameter: 3, at: [30, -12, 5], axis: [-1, 0, 0] },
];

describe('drawings: from a solid to a sheet, through MCP', () => {
  let plate: string;

  it('tells the agent that a made part without a tolerance class cannot be drawn exactly', async () => {
    expect((await client.listTools()).tools.map((t) => t.name)).toEqual(expect.arrayContaining(['set_tolerances', 'get_drawing', 'export_drawing']));
    plate = (await call('create_solid_part', { name: 'Bearing plate', material: 'aluminium', features: PLATE })).moduleId;
    expect(await issues('drawing.no_tolerance')).toMatchObject([{ message: expect.stringContaining('Bearing plate is made (CNC machining) but has no general tolerance') }]);
  });

  it('sets tolerances by what a feature is, and reports the one that finds nothing', async () => {
    const set = await call('set_tolerances', {
      moduleId: plate,
      tolerance: 'm',
      ra_um: 3.2,
      revision: 'A',
      tolerances: [
        { feature: 'hole', diameter: 8, near: [10, 5, 0], fit: 'H7', ra_um: 1.6, note: 'bearing seat' },
        { feature: 'hole', diameter: 5, fit: 'H7' },
      ],
    });
    expect(set).toMatchObject({ id: plate, tolerance: 'm', ra_um: 3.2, revision: 'A' });
    expect(await issues('drawing.no_tolerance')).toEqual([]);
    expect(await issues('drawing.unmatched')).toMatchObject([{ message: expect.stringContaining('hole Ø5 H7 applies to nothing') }]);
    await expect(call('set_tolerances', { moduleId: plate, tolerances: [{ feature: 'hole', diameter: 8, fit: 'g6' }] })).rejects.toThrow(/shaft class/);
    await expect(call('set_tolerances', { moduleId: 'bearing.ball.608zz', tolerance: 'm' })).rejects.toThrow(/catalog part/);
  });

  it('gives the drawing as data: sizes with their limits, every hole with its fit and its place', async () => {
    const d = await call('get_drawing', { moduleId: plate });
    expect(d).toMatchObject({ module: plate, sheet: 'A3', scale: '2:1', projection: 'first' });
    expect(d.title).toMatchObject({ title: 'Bearing plate', material: 'Aluminium 6061', process: 'CNC machining', tolerance: 'ISO 2768-m', surface: 'Ra 3.2', revision: 'A', scale: '2:1' });
    expect(d.dimensions).toEqual([
      { view: 'main', what: 'width', value: 60, limits: { upper: 0.3, lower: -0.3 }, basis: 'ISO 2768-m' },
      { view: 'main', what: 'height', value: 40, limits: { upper: 0.3, lower: -0.3 }, basis: 'ISO 2768-m' },
      { view: 'plan', what: 'depth', value: 10, limits: { upper: 0.2, lower: -0.2 }, basis: 'ISO 2768-m' },
    ]);
    // Seen from above: the blind hole and the bearing seat; from the side: the cross hole.
    expect(d.holes.map((h: any) => [h.tag, h.view, h.callout, h.basis])).toEqual([
      ['A', 'main', 'Ø4 × 6 deep', 'ISO 2768-m'],
      ['B', 'main', 'Ø8 H7 (+0.015 / 0) through · Ra 1.6 · bearing seat', 'H7'],
      ['C', 'side', 'Ø3 through', 'ISO 2768-m'],
    ]);
    expect(d.holes[1]).toMatchObject({ limits: { upper: 0.015, lower: 0 }, places: [{ tag: 'B1', x: 40, y: 25, center: [10, 5, 5] }] });
    expect(d.holes[0]).toMatchObject({ through: false, length: 6, limits: { upper: 0.1, lower: -0.1 } });
    // The section goes through the hole that carries a fit.
    expect(d.views.find((v: any) => v.id === 'section')).toMatchObject({ seen_from: [0, 1, 0], cut_at: 5 });
    expect(d.warnings).toEqual([expect.stringContaining('no hole Ø5 H7 was found')]);
    // Without the stray tolerance the sheet has nothing to warn about.
    await call('set_tolerances', { moduleId: plate, tolerances: [{ feature: 'hole', diameter: 8, near: [10, 5, 0], fit: 'H7', ra_um: 1.6, note: 'bearing seat' }] });
    expect((await call('get_drawing', { moduleId: plate })).warnings).toEqual([]);
    expect(await issues('drawing.unmatched')).toEqual([]);
  });

  it('numbers the drawing by the part number when the part has one', async () => {
    expect((await call('get_drawing', { moduleId: plate })).title.number).toBe(plate);
    const specs = (await call('get_module', { moduleId: plate })).specs;
    await call('update_module', { moduleId: plate, changes: { specs: { ...specs, part_number: 'RS-I3-007' } } });
    expect((await call('get_drawing', { moduleId: plate })).title.number).toBe('RS-I3-007');
  });

  it('follows the projection method of the project', async () => {
    await call('set_project_info', { projection: 'third' });
    const third = await call('get_drawing', { moduleId: plate });
    expect(third.projection).toBe('third');
    expect(third.views.find((v: any) => v.id === 'side').seen_from).toEqual([1, 0, 0]);
    await call('set_project_info', { projection: 'first' });
    expect((await call('get_drawing', { moduleId: plate })).views.find((v: any) => v.id === 'side').seen_from).toEqual([-1, 0, 0]);
  });

  it('writes the sheet as PDF, SVG and DXF', async () => {
    const pdf = await call('export_drawing', { moduleId: plate, format: 'pdf' });
    expect(pdf).toMatchObject({ module: plate, scale: '2:1', warnings: [] });
    const bytes = readFileSync(pdf.path, 'latin1');
    expect(bytes.startsWith('%PDF-1.4')).toBe(true);
    expect(bytes).toContain('(Bearing plate) Tj');
    expect(bytes).toContain('(ISO 2768-m) Tj');

    const svg = readFileSync((await call('export_drawing', { moduleId: plate, format: 'svg' })).path, 'utf8');
    expect(svg).toContain('>A–A</text>');
    // Few holes: each group is called out on its view (brief 211), its limits and notes on a second line.
    expect(svg).toContain('>B · Ø8 H7 through</text>');
    expect(svg).toContain('>(+0.015 / 0) · Ra 1.6 · bearing seat</text>');
    expect(svg).toContain('>A · Ø4 × 6 deep</text>');
    expect(svg).toContain('class="hidden"');

    // Every made part the robot uses, in one call.
    const all = await call('export_drawing', { format: 'dxf' });
    expect(all.sheets.map((s: any) => s.module)).toEqual([plate]);
    expect(readFileSync(all.sheets[0].path, 'utf8')).toContain('%%c8 H7');
    await expect(call('export_drawing', { moduleId: 'bearing.ball.608zz', format: 'pdf' })).rejects.toThrow(/drawn from simple shapes/);
  });

  it('writes the outline a laser cuts a sheet part by, and says when a part is more than its outline', async () => {
    const sheet = await call('create_solid_part', {
      name: 'Acrylic window',
      material: 'acrylic',
      tolerance: 'm',
      features: [{ op: 'box', size: [80, 50, 3], center: [0, 0, 1.5] }, { op: 'fillet', radius: 6, edges: { direction: 'Z' } }, { op: 'hole', diameter: 4, at: [30, 15, 3] }, { op: 'hole', diameter: 4, at: [-30, -15, 3] }],
    });
    expect(await issues('drawing.no_tolerance')).toEqual([]);
    const flat = await call('export_part', { moduleId: sheet.moduleId, format: 'dxf' });
    expect(flat).toMatchObject({ thickness_mm: 3, outlines: 3 });
    expect(flat.warning).toBeUndefined();
    const dxf = readFileSync(flat.path, 'utf8');
    // The outline 1 : 1 on one layer: four straight sides, four corner arcs of 6 mm, two circles of 2 mm.
    expect(dxf.match(/\nLINE\n8\nCUT\n/g)).toHaveLength(4);
    expect(dxf.match(/\nARC\n8\nCUT\n/g)).toHaveLength(4);
    expect(dxf).toContain('CIRCLE\n8\nCUT\n10\n30\n20\n15\n40\n2');
    expect(dxf).not.toContain('TEXT');

    const more = await call('export_part', { moduleId: plate, format: 'dxf' });
    expect(more.warning).toMatch(/is not only its outline: 1 face lies between its two sides/);
  });

  it('records bend dimensions in the drawing and keeps laser output guarded', async () => {
    const { moduleId } = await call('create_solid_part', {
      name: 'Folded sheet route', material: 'aluminium', process: 'laser-cut', tolerance: 'm', place: false,
      features: [{ op: 'box', size: [60, 40, 3] }],
    });
    const steps = [{ op: 'laser' }, { op: 'bend', bend: { angle_deg: -90, inside_radius_mm: 2 }, note: 'Along the left flange' }];
    const stored = await call('set_making', { moduleId, stock: { form: 'sheet', size: [3] }, steps });
    expect(stored.manufacturing.steps).toEqual(steps);
    const drawing = await call('get_drawing', { moduleId });
    expect(drawing.route).toEqual([
      { step: 1, op: 'laser', label: 'Laser cut', holes: [] },
      { step: 2, op: 'bend', label: 'Bend', holes: [], note: '-90° bend, inside R2 mm — Along the left flange' },
    ]);
    await expect(call('export_part', { moduleId, format: 'dxf' })).rejects.toThrow(/explicit flat pattern/);

    const pocketed = await call('create_solid_part', {
      name: 'Pocketed laser sheet', material: 'aluminium', process: 'laser-cut', tolerance: 'm', place: false,
      features: [{ op: 'box', size: [60, 40, 3] }, { op: 'hole', diameter: 4, at: [0, 0, 1.5], depth: 1 }],
    });
    await expect(call('export_part', { moduleId: pocketed.moduleId, format: 'svg' })).rejects.toThrow(/flat sheet profile/);
  });
});

describe('a drawing edited through MCP, as the person edits it in its window (brief 211)', () => {
  let part: string;

  it('sets the sheet up: paper, views left out, the hole mode', async () => {
    part = (await call('create_solid_part', { name: 'Edited plate', material: 'aluminium', tolerance: 'm', features: PLATE })).moduleId;
    expect((await call('get_drawing', { moduleId: part })).holes_shown).toBe('dimensioned');
    await call('set_drawing_sheet', { moduleId: part, paper: 'A2', hide: ['iso'], holes: 'table', drawn: 'MP' });
    const d = await call('get_drawing', { moduleId: part });
    expect(d).toMatchObject({ sheet: 'A2', hidden_views: ['iso'], holes_shown: 'table' });
    expect(d.views.map((v: any) => v.id)).not.toContain('iso');
    expect(d.title.drawn).toBe('MP');
    await call('set_drawing_sheet', { moduleId: part, paper: null, hide: null, holes: null });
    expect(await call('get_drawing', { moduleId: part })).toMatchObject({ sheet: 'A3', hidden_views: [], holes_shown: 'dimensioned' });
    await expect(call('set_drawing_sheet', { moduleId: part, scale: 3 })).rejects.toThrow(/scale/);
  });

  it('adds dimensions by what they measure, measured on the solid — never typed', async () => {
    const between = await call('add_drawing_dimension', { moduleId: part, view: 'main', kind: 'distance', from: { hole: 'A1' }, to: { hole: 'B1' }, along: 'x', upper: 0.05, lower: -0.05 });
    expect(between).toMatchObject({ item: { id: 'D1', kind: 'distance', view: 'main', along: 'x', upper: 0.05, lower: -0.05 }, value: 30 });
    const bore = await call('add_drawing_dimension', { moduleId: part, view: 'main', kind: 'diameter', circle: { hole: 'B1' }, fit: 'H7' });
    expect(bore).toMatchObject({ item: { id: 'D2', kind: 'diameter' }, value: 8 });
    const d = await call('get_drawing', { moduleId: part });
    expect(d.items.map((i: any) => [i.item.id, i.label])).toEqual([['D1', '30 ±0.05'], ['D2', 'Ø8 H7']]);
    await expect(call('add_drawing_dimension', { moduleId: part, view: 'main', kind: 'distance', from: { hole: 'Z9' }, to: 'datum' })).rejects.toThrow(/Z9/);
  });

  it('keeps notes, lines and centre marks, replaces one by its id and removes it', async () => {
    const note = await call('set_drawing_item', { moduleId: part, item: { kind: 'note', at: [200, 120], text: 'Break all sharp edges', leader: { view: 'main', p: [10, 5] } } });
    expect(note.item).toMatchObject({ id: 'N1', kind: 'note', text: 'Break all sharp edges' });
    await call('set_drawing_item', { moduleId: part, item: { kind: 'line', a: [200, 100], b: [240, 100] } });
    await call('set_drawing_item', { moduleId: part, item: { id: 'N1', kind: 'note', at: [210, 130], text: 'Break all edges 0.2', leader: { view: 'main', p: [10, 5] } } });
    let d = await call('get_drawing', { moduleId: part });
    expect(d.items.map((i: any) => i.item.id)).toEqual(['D1', 'D2', 'N1', 'L1']);
    expect(d.items.find((i: any) => i.item.id === 'N1').item).toMatchObject({ at: [210, 130], text: 'Break all edges 0.2' });
    const svg = readFileSync((await call('export_drawing', { moduleId: part, format: 'svg' })).path, 'utf8');
    expect(svg).toContain('>Break all edges 0.2</text>');
    expect(svg).toContain('>30 ±0.05</text>');
    await call('remove_drawing_items', { moduleId: part, ids: ['L1'] });
    d = await call('get_drawing', { moduleId: part });
    expect(d.items.map((i: any) => i.item.id)).toEqual(['D1', 'D2', 'N1']);
    await expect(call('set_drawing_item', { moduleId: part, item: { kind: 'note', at: [10, 10] } })).rejects.toThrow(/text/);
  });

  it('moves one of its own call-outs and leaves every other where it was', async () => {
    const callouts = (d: any) => Object.fromEntries(d.annotations.filter((a: any) => a.kind === 'callout').map((a: any) => [a.key, a.elbow]));
    const was = callouts(await call('get_drawing', { moduleId: part }));
    expect(Object.keys(was)).toEqual(expect.arrayContaining(['callout:A', 'callout:B']));
    await call('set_drawing_annotation', { moduleId: part, key: 'callout:A', moved: [-30, 60] });
    const after = callouts(await call('get_drawing', { moduleId: part }));
    expect(after['callout:A']).toEqual([-30, 60]);
    for (const [key, elbow] of Object.entries(was)) if (key !== 'callout:A') expect(after[key]).toEqual(elbow);
    await call('set_drawing_annotation', { moduleId: part, key: 'callout:B', hidden: true });
    expect((await call('get_drawing', { moduleId: part })).annotations.find((a: any) => a.key === 'callout:B').hidden).toBe(true);
  });

  it('keeps its changes in a history of its own', async () => {
    const scope = `edit:drawing:${part}`;
    expect((await call('undo', { scope })).undone).toBe(true);
    expect((await call('get_drawing', { moduleId: part })).annotations.find((a: any) => a.key === 'callout:B').hidden).toBe(false);
    expect((await call('redo', { scope })).redone).toBe(true);
    expect((await call('get_drawing', { moduleId: part })).annotations.find((a: any) => a.key === 'callout:B').hidden).toBe(true);
    // A change of how exact the part is keeps what was set up for its drawing.
    await call('set_tolerances', { moduleId: part, ra_um: 1.6 });
    expect((await call('get_drawing', { moduleId: part })).items.map((i: any) => i.item.id)).toEqual(['D1', 'D2', 'N1']);
    await expect(call('set_drawing_sheet', { moduleId: 'bearing.ball.608zz', paper: 'A4' })).rejects.toThrow();
  });

  it('writes a printed part as 3MF, and the outline of a sheet part as SVG', async () => {
    const printed = await call('create_solid_part', { name: 'Printed block', material: 'petg', process: '3d-print', tolerance: 'c', features: [{ op: 'box', size: [30, 20, 10], center: [0, 0, 5] }] });
    const mf = await call('export_part', { moduleId: printed.moduleId, format: '3mf' });
    const zip = readFileSync(mf.path);
    expect(zip.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(zip.toString('latin1')).toContain('3D/3dmodel.model');
    const window = await call('create_solid_part', { name: 'Thin window', material: 'acrylic', process: 'laser-cut', tolerance: 'm', features: [{ op: 'box', size: [40, 20, 3], center: [0, 0, 1.5] }, { op: 'hole', diameter: 4, at: [10, 0, 3] }] });
    const text = readFileSync((await call('export_part', { moduleId: window.moduleId, format: 'svg' })).path, 'utf8');
    expect(text).toContain('width="40mm"');
    expect(text).toContain('A2 2 0 1 0');
  });
});

