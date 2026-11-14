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
    expect(svg).toContain('Ø8 H7 (+0.015 / 0) through');
    expect(svg).toContain('>B1</text>');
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
});
