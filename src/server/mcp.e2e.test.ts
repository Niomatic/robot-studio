import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decodeMesh } from '@core/meshCodec';
import { startServer, type StudioServer } from './http';

/**
 * Drives a private server (temporary data folder, any free port) through MCP exactly as an
 * agent would. Nothing here touches the running app or the user's projects.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-test-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'e2e', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});

afterAll(async () => {
  await client.close();
  await server.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may still hold the watched folder for a moment; the OS cleans temp later */
  }
});

async function raw(name: string, args: Record<string, unknown> = {}) {
  return (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string }[] };
}

async function call<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await raw(name, args);
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text) as T;
}

describe('MCP: building a legged robot out of sub-assemblies', () => {
  it('offers the hierarchy tools', async () => {
    const names = (await client.listTools()).tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['list_assemblies', 'create_assembly', 'move_to_assembly', 'transform_assembly', 'duplicate_assembly', 'remove_assembly']));
    expect(names).toEqual(expect.arrayContaining(['search_code', 'code_references', 'code_symbols', 'code_rename', 'code_format', 'code_actions']));
  });

  it('lets agents replace and reset the portable Project cover', async () => {
    const imageFile = join(dataDir, 'cover.png');
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=';
    writeFileSync(imageFile, Buffer.from(png, 'base64'));
    try {
      expect(await call('set_project_cover', { imageFile })).toMatchObject({ hasCustomCover: true });
      expect(await call('get_project_cover')).toEqual({ hasCustomCover: true });
      expect(await call('get_project_cover', { includeImageData: true })).toEqual({ hasCustomCover: true, imageDataUrl: `data:image/png;base64,${png}` });
      expect((await raw('set_project_cover', { imageFile, imageDataUrl: null })).isError).toBe(true);
      expect(await call('set_project_cover', { imageDataUrl: null })).toMatchObject({ hasCustomCover: false });
      expect(await call('undo', { scope: 'project' })).toMatchObject({ undone: true });
      expect(await call('get_project_cover')).toEqual({ hasCustomCover: true });
    } finally {
      await call('set_project_cover', { imageDataUrl: null });
    }
  });

  it('lets an agent record project-local links and sourced prices in the buying plan', async () => {
    const moduleId = 'bearing.ball.625zz';
    const part = await call('add_part', { moduleId });
    const url = 'https://example.com/parts/bearing';
    const estimate = { amount: 2.4, currency: 'USD', sourceUrl: url, checkedAt: '2026-11-21' };
    const buyLine = async () => (await call('get_build_plan')).buy.lines.find((line: { module: string }) => line.module === moduleId);
    try {
      await call('set_purchase_details', { moduleId, url, estimate });
      expect(await buyLine()).toMatchObject({ quantity: 1, purchase: { url, estimate } });
      expect((await call('get_build_plan')).buy.cost).toEqual({ totals: [{ currency: 'USD', amount: 2.4 }], unpriced: 0, totalLines: 1, pendingWireKinds: 0 });
      expect((await raw('set_purchase_details', { moduleId, estimate: { amount: 3, currency: 'USD' } })).isError).toBe(true);
      expect((await raw('set_purchase_details', { moduleId, url: 'javascript:alert(1)' })).isError).toBe(true);
      expect(await buyLine()).toMatchObject({ purchase: { url, estimate } });
      await call('set_purchase_details', { moduleId, estimate: null });
      expect((await buyLine()).purchase).toEqual({ url });
      expect((await call('get_build_plan')).buy.cost).toMatchObject({ totals: [], unpriced: 1 });
      await call('undo');
      expect((await buyLine()).purchase).toEqual({ url, estimate });
    } finally {
      await call('set_purchase_details', { moduleId, url: null, estimate: null });
      await call('remove_parts', { partIds: [part.id] });
    }
  });

  it('copies several parts together as one Undo step, as Ctrl+V does in the window', async () => {
    const a = await call('add_part', { moduleId: 'bearing.ball.625zz', position: [0, 0, 0] });
    const b = await call('add_part', { moduleId: 'bearing.ball.625zz', position: [30, 0, 0] });
    const copies = await call('duplicate_part', { partIds: [a.id, b.id] });
    expect(copies.ids).toHaveLength(2);
    const project = await call('get_project');
    const at = (id: string) => project.parts.find((p: any) => p.id === id).position;
    // They stand to each other as the originals do.
    expect(at(copies.ids[1])[0] - at(copies.ids[0])[0]).toBe(30);
    await call('undo');
    expect((await call('get_project')).parts.some((p: any) => p.id === copies.ids[0])).toBe(false);
    expect((await raw('duplicate_part', { partId: a.id, partIds: [b.id] })).isError).toBe(true);
    await call('remove_parts', { partIds: [a.id, b.id] });
  });

  it('searches the code of a controller, its generated pin map included', async () => {
    const nano = await call('add_part', { moduleId: 'controller.arduino-nano' });
    await call('write_firmware', { partId: nano.id, path: 'main.ino', content: '#include "pins.h"\nvoid setup() {}\nvoid loop() {}\n' });
    const found = await call('search_code', { partId: nano.id, query: 'pins' });
    expect(found.hits).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'main.ino', line: 1, column: 11 }), expect.objectContaining({ path: 'pins.h' })]));
    expect((await raw('search_code', { query: '(', regex: true })).isError).toBe(true);
    await call('remove_parts', { partIds: [nano.id] });
  });

  it('builds one leg, then copies it around the body', async () => {
    const body = await call('create_assembly', { name: 'Body' });
    const plate = await call('create_parametric_part', { template: 'disc', name: 'Body plate', material: 'pla', params: { diameter: 160, thickness: 4 }, assemblyId: body.id });
    expect(plate.manufacturing).toEqual({ process: '3d-print', material: 'PLA' });

    const leg = await call('create_assembly', { name: 'Leg 1' });
    const motor = await call('add_part', { moduleId: 'motor.stepper.nema17-40', assemblyId: leg.id, position: [100, 0, 40], rotation: [0, 90, 0] });
    const bearing = await call('add_part', { moduleId: 'bearing.ball.625zz', assemblyId: leg.id });
    await call('mate_parts', { a: `${motor.id}.shaft`, b: `${bearing.id}.bore`, offset: 8 });

    // five more legs, each a copy turned 60° further around the body centre
    for (let i = 1; i < 6; i++) {
      const copy = await call('duplicate_assembly', { assemblyId: leg.id, translate: [0, 0, 0], name: `Leg ${i + 1}` });
      await call('transform_assembly', { assemblyId: copy.id, rotate: [0, 0, 60 * i], pivot: [0, 0, 0] });
    }

    const tree = await call('list_assemblies');
    expect(tree.children.map((c: any) => c.name)).toEqual(['Body', 'Leg 1', 'Leg 2', 'Leg 3', 'Leg 4', 'Leg 5', 'Leg 6']);
    expect(tree.children.every((c: any) => c.mass_g > 0)).toBe(true);

    const project = await call('get_project');
    expect(project.parts).toHaveLength(13); // plate + 6 × (motor + bearing)
    expect(project.mates).toHaveLength(6); // every copied bearing is still mated to its own motor

    // Leg 4 is Leg 1 turned 180° about the centre: its motor sits on the opposite side
    const leg4 = tree.children.find((c: any) => c.name === 'Leg 4');
    const motor4 = project.parts.find((p: any) => p.assembly === leg4.id && p.module === 'motor.stepper.nema17-40');
    expect(motor4.position[0]).toBeCloseTo(-100, 1);
    expect(motor4.position[1]).toBeCloseTo(0, 1);
  });

  it('splits the bill of materials into buy and make, per sub-assembly too', async () => {
    const bom = await call('get_bom');
    expect(bom.make.map((l: any) => l.name)).toEqual(['Body plate']);
    expect(bom.buy.find((l: any) => l.moduleId === 'motor.stepper.nema17-40').quantity).toBe(6);
    expect(bom.parts).toBe(13);

    const legs = (await call('list_assemblies')).children.filter((c: any) => c.name.startsWith('Leg'));
    const legBom = await call('get_bom', { assemblyId: legs[0].id });
    expect(legBom.parts).toBe(2);
    expect(legBom.make).toEqual([]);
  });

  it('lets an agent point the user at one sub-assembly', async () => {
    const leg = (await call('list_assemblies')).children.find((c: any) => c.name === 'Leg 2');
    expect((await call('set_ui_state', { focus: leg.id })).focus).toBe(leg.id);
    expect((await call('set_ui_state', { focus: '' })).focus).toBeNull();
  });

  it('lets an agent choose how the robot is drawn in 3D', async () => {
    expect((await call('get_ui_state')).robotView).toEqual({ projection: 'perspective', display: 'edges', trace: true });
    expect((await call('set_ui_state', { robotView: { display: 'wireframe' } })).robotView).toEqual({ projection: 'perspective', display: 'wireframe', trace: true });
    expect((await call('set_ui_state', { robotView: { projection: 'isometric' } })).robotView).toEqual({ projection: 'isometric', display: 'wireframe', trace: true });
    // What an agent only looks through, it puts back.
    expect((await call('set_ui_state', { robotView: { projection: 'perspective', display: 'edges' } })).robotView).toEqual({ projection: 'perspective', display: 'edges', trace: true });
    // The trace of a motion's limbs is part of it (brief 199).
    expect((await call('set_ui_state', { robotView: { trace: false } })).robotView).toEqual({ projection: 'perspective', display: 'edges', trace: false });
    expect((await call('set_ui_state', { robotView: { trace: true } })).robotView.trace).toBe(true);
  });

  it('designs a real solid part, serves its mesh and exports it for manufacturing', async () => {
    const bracket = await call('create_solid_part', {
      name: 'Sensor bracket',
      material: 'petg',
      features: [
        { op: 'box', size: [40, 20, 4], center: [0, 0, 2] },
        { op: 'box', size: [4, 20, 30], center: [-18, 0, 15] },
        { op: 'fillet', radius: 3, edges: { direction: 'Y', near: [-16, 0, 4] } },
        { op: 'hole', diameter: 3.2, at: [10, 0, 4] },
      ],
      ports: [{ id: 'base', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
    });
    expect(bracket.volume_mm3).toBeGreaterThan(40 * 20 * 4 + 4 * 20 * 26 - 40); // two legs minus the hole, plus the fillet
    expect(bracket.bounds).toEqual({ min: [-20, -10, 0], max: [20, 10, 30] });
    expect(bracket.mass_g).toBeCloseTo((bracket.volume_mm3 * 1.27) / 1000, 1); // PETG, 1.27 g/cm³

    const solid = await call('get_solid', { moduleId: bracket.moduleId });
    expect(solid.features).toHaveLength(4);
    const res = await fetch(`http://127.0.0.1:${server.port}/mesh/${solid.measured.hash}`);
    expect(res.status).toBe(200);
    const mesh = decodeMesh(await res.arrayBuffer());
    expect(mesh.indices.length).toBe(solid.measured.triangles * 3);

    // it is a "make" part in the BOM, with the mass the kernel measured
    const line = (await call('get_bom')).make.find((l: any) => l.moduleId === bracket.moduleId);
    expect(line).toMatchObject({ quantity: 1, manufacturing: { process: '3d-print', material: 'PETG' } });

    // The agent is told what the part does not say of its making yet, completes it, and the drawing then carries it (brief 137).
    const unsaid = async () => (await call('run_checks')).issues.filter((i: any) => i.code.startsWith('make.') && i.message.startsWith('Sensor bracket')).map((i: any) => i.code);
    expect(await unsaid()).toEqual(['make.no_route', 'make.print_face']);
    const wrong = await raw('set_making', { moduleId: bracket.moduleId, steps: [{ op: 'laser' }] });
    expect(wrong.content[0].text).toMatch(/starts with the step that gives it its shape — "print"/);
    const set = await call('set_making', { moduleId: bracket.moduleId, steps: [{ op: 'print', note: '0.2 mm layers, flat on the bed' }, { op: 'drill', on: [{ feature: 'hole', diameter: 3.2 }], note: 'drilled out to size' }] });
    expect(set.manufacturing.steps).toHaveLength(2);
    // Which face lies on the bed, and its numbers: what a slicer is told (brief 174). An argument that is no setting is refused by its name.
    expect(await unsaid()).toEqual(['make.print_face']);
    expect((await raw('set_making', { moduleId: bracket.moduleId, print: { face: '-z' } })).content[0].text).toMatch(/face/);
    const printed = await call('set_making', { moduleId: bracket.moduleId, print: { down: '-z', layer_mm: 0.2, walls: 3, infill: 0.3, supports: 'none' } });
    expect(printed.manufacturing.print).toEqual({ down: '-z', layer_mm: 0.2, walls: 3, infill: 0.3, supports: 'none' });
    expect(await unsaid()).toEqual([]);
    const drawing = await call('get_drawing', { moduleId: bracket.moduleId });
    expect(drawing.route.map((r: any) => [r.label, r.holes])).toEqual([['3D print', []], ['Drill', [drawing.holes[0].tag]]]);
    expect(drawing.holes[0].callout).toContain('· drill');

    const step = await call('export_part', { moduleId: bracket.moduleId, format: 'step' });
    expect(readFileSync(step.path, 'utf8').startsWith('ISO-10303-21;')).toBe(true);
    expect((await call('export_part', { moduleId: bracket.moduleId, format: 'stl' })).bytes).toBeGreaterThan(84);

    // a STEP file comes back in as a standard part with the same volume
    const imported = await call('import_step', { path: step.path, name: 'Vendor bracket', mass_g: 12 });
    expect(imported.volume_mm3).toBeCloseTo(bracket.volume_mm3, 0);
    expect((await call('get_bom')).buy.some((l: any) => l.name === 'Vendor bracket')).toBe(true);

    const bad = await raw('create_solid_part', { name: 'Broken', features: [{ op: 'box', size: [10, 10, 10] }, { op: 'fillet', radius: 50 }] });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toMatch(/features\[1\] \(fillet\)/);
    const primitive = await raw('export_part', { moduleId: 'bearing.ball.608zz', format: 'step' });
    expect(primitive.content[0].text).toMatch(/no exact geometry to export/);
  });

  it('discovers, assigns and validates making guides through MCP', async () => {
    const catalogue = await call('list_making_guides');
    const { guides } = await call('list_making_guides', { op: 'insert' });
    expect(guides.length).toBeGreaterThan(0);
    expect(guides.every((guide: { operations: string[] }) => guide.operations.includes('insert'))).toBe(true);
    expect(catalogue.guides.length).toBeGreaterThan(guides.length);
    const guide = guides[0];
    expect(guide).toMatchObject({ id: expect.any(String), title: expect.any(String), summary: expect.any(String), phases: expect.any(Array) });
    expect(guide.phases.map((phase: { phase: number }) => phase.phase)).toEqual([1, 2, 3]);

    const { moduleId } = await call('create_solid_part', { name: 'Guide test bracket', material: 'petg', features: [{ op: 'box', size: [20, 15, 6] }] });
    const standard = { kind: 'standard', id: guide.id };
    const custom = {
      kind: 'custom', title: 'Break the edge', frames: [{ title: 'Deburr', description: 'Remove the burr around the edge.', shapes: [
        { type: 'rect', x: 30, y: 60, width: 80, height: 50, rx: 4, fill: 'part' },
        { type: 'circle', cx: 56, cy: 83, r: 5, stroke: 'accent' },
        { type: 'line', x1: 28, y1: 55, x2: 96, y2: 55, stroke: 'tool', strokeWidth: 3 },
        { type: 'path', d: 'M 34 55 L 80 55', stroke: 'hardware', move: { x: 8, y: 0 } },
      ] }],
    };
    const steps = [{ op: 'print' }, { op: 'insert', guide: standard }, { op: 'deburr', guide: custom }];
    const assigned = await call('set_making', { moduleId, steps });
    expect(assigned.manufacturing.steps).toEqual(steps);
    const make = (await call('get_build_plan')).make;
    const part = make.groups.flatMap((group: { parts: unknown[] }) => group.parts).find((item: { module: string }) => item.module === moduleId);
    expect(part).toMatchObject({ route: [expect.stringContaining('3D print'), expect.any(String), expect.any(String)], steps });
    expect(make.bench.filter((item: { part: string }) => item.part === 'Guide test bracket')).toMatchObject([{ guide: standard }, { guide: custom }]);

    expect((await raw('set_making', { moduleId, steps: [{ op: 'print' }, { op: 'finish', guide: standard }] })).isError).toBe(true);
    const unsafe = { ...custom, frames: [{ ...custom.frames[0], shapes: [{ type: 'path', d: 'M 34 55 <script />' }] }] };
    expect((await raw('set_making', { moduleId, steps: [{ op: 'print' }, { op: 'deburr', guide: unsafe }] })).isError).toBe(true);
    const external = { ...custom, frames: [{ ...custom.frames[0], shapes: [{ ...custom.frames[0].shapes[0], href: 'https://example.invalid/shape.svg' }] }] };
    expect((await raw('set_making', { moduleId, steps: [{ op: 'print' }, { op: 'deburr', guide: external }] })).isError).toBe(true);
    const saved = (await call('get_bom')).make.find((item: { moduleId: string }) => item.moduleId === moduleId);
    expect(saved.manufacturing.steps).toEqual(steps);
  });

  it('authors project details on standard and custom guide phases without replacing the route', async () => {
    const { moduleId } = await call('create_solid_part', { name: 'Supplemented guide bracket', material: 'petg', features: [{ op: 'box', size: [16, 12, 6] }] });
    const image = {
      alt: 'Pocket opening', caption: 'Opening on underside',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4AWP4DwQACfsD/c8LaHIAAAAASUVORK5CYII=',
    };
    const standard = { kind: 'standard', id: 'nut-in-pocket', details: [{ phase: 2, text: 'Start at the underside of this bracket.', images: [image] }] };
    const custom = {
      kind: 'custom', title: 'Deburr the bracket',
      frames: [{ title: 'Remove the burr', description: 'Follow the top edge.', shapes: [{ type: 'line', x1: 20, y1: 40, x2: 120, y2: 40 }] }],
      details: [{ phase: 1, text: 'Use the edge beside the pocket.', images: [image] }],
    };
    const steps = [{ op: 'print', note: 'Keep the pocket facing down.' }, { op: 'insert', note: 'Seat the specified nut.', guide: standard }, { op: 'deburr', note: 'Keep the mating face flat.' }];
    expect((await call('set_making', { moduleId, steps })).manufacturing.steps).toEqual(steps);

    const setGuide = (step: number, guide: unknown) => call('set_making_guide', { moduleId, step, guide });
    const route = async () => (await call('get_module', { moduleId })).manufacturing.steps;
    expect(await setGuide(3, custom)).toMatchObject({ moduleId, step: 3, guide: { title: custom.title } });
    const withCustom = [steps[0], steps[1], { ...steps[2], guide: custom }];
    expect(await route()).toEqual(withCustom);

    const make = (await call('get_build_plan')).make;
    const part = make.groups.flatMap((group: { parts: unknown[] }) => group.parts).find((item: { module: string }) => item.module === moduleId);
    const details = [{ phase: 2, text: standard.details[0].text, images: [{ alt: image.alt, caption: image.caption }] }];
    expect(part.steps[1].guide.details).toEqual(details);
    const jobs = make.bench.filter((item: { part: string }) => item.part === 'Supplemented guide bracket');
    expect(jobs[0].guide.details).toEqual(details);
    expect(jobs[1].guide.details[0].images).toEqual(details[0].images);

    const invalid = (guide: unknown, step = 3) => raw('set_making_guide', { moduleId, step, guide });
    expect((await invalid({ ...custom, details: [{ phase: 2, text: 'This frame does not exist.' }] })).isError).toBe(true);
    expect((await invalid({ ...custom, details: [{ phase: 1, images: [{ ...image, dataUrl: 'https://example.invalid/pocket.png' }] }] })).isError).toBe(true);
    expect((await invalid(custom, 4)).isError).toBe(true);
    expect(await route()).toEqual(withCustom);

    expect(await setGuide(3, null)).toMatchObject({ moduleId, step: 3, guide: null });
    expect(await route()).toEqual(steps);
    await call('undo');
    expect(await route()).toEqual(withCustom);
  });

  it('tells the agent when its change makes two parts collide, and when that is fixed', async () => {
    // A bearing sitting on its motor shaft shares no volume with it — bounding boxes used to say otherwise.
    const start = await call('run_checks');
    expect(start.pending).toBeUndefined();
    expect(start.issues.filter((i: any) => i.code === 'assembly.interference')).toEqual([]);

    const first = await call('add_part', { moduleId: 'motor.stepper.nema17-40', position: [500, 0, 0] });
    expect(first.design_feedback?.new_issues ?? []).toEqual([]);
    const second = await call('add_part', { moduleId: 'motor.stepper.nema17-40', position: [530, 0, 0] });
    const [hit] = second.design_feedback.new_issues;
    expect(hit).toMatchObject({ severity: 'error', code: 'assembly.interference', parts: expect.arrayContaining([first.id, second.id]) });
    expect(hit.volume_mm3).toBeGreaterThan(12 * 42 * 38); // the two 42.3 mm bodies overlap by 12.3 mm
    expect(hit.at[0]).toBeCloseTo(515, 0);
    expect((await call('run_checks')).ok).toBe(false);

    const moved = await call('update_part', { partId: second.id, position: [560, 0, 0] });
    expect(moved.design_feedback.resolved).toHaveLength(1);
    expect(moved.design_feedback.open.errors).toBe(0);

    const { log } = await call('get_diagnostic_log');
    const mine = log.filter((e: any) => e.origin === 'mcp');
    expect(mine.at(-2).appeared[0].code).toBe('assembly.interference');
    expect(mine.at(-1).resolved[0].code).toBe('assembly.interference');
    await call('remove_parts', { partIds: [first.id, second.id] });
  });

  it('finds where a joint jams by moving it through its travel', async () => {
    const box = (size: number[], position: number[]) => ({ shape: { type: 'box', size }, position });
    await call('define_module', { module: { id: 'test.pivot', name: 'Pivot base', geometry: { primitives: [box([40, 40, 10], [0, 0, 5])] }, ports: [{ id: 'axle', kind: 'shaft', position: [0, 0, 10], axis: [0, 0, 1], diameter: 5 }] } });
    await call('define_module', { module: { id: 'test.arm', name: 'Swing arm', geometry: { primitives: [box([100, 10, 4], [50, 0, 2])] }, ports: [{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5 }] } });
    await call('define_module', { module: { id: 'test.post', name: 'Post', geometry: { primitives: [box([10, 10, 60], [0, 0, 30])] } } });
    const base = await call('add_part', { moduleId: 'test.pivot', position: [800, 0, 0] });
    const arm = await call('add_part', { moduleId: 'test.arm' });
    // a post standing where the arm arrives after a quarter turn to the left
    const post = await call('add_part', { moduleId: 'test.post', position: [800, 70, 0] });
    const mate = await call('mate_parts', { a: `${base.id}.axle`, b: `${arm.id}.bore` });
    const joint = await call('set_joint', { mateId: mate.id, name: 'swing', min: -90, max: 90 });
    expect(joint.moves).toEqual([arm.id]);

    const travel = (await call('check_joint_travel', { joints: ['swing'] })).joints[0];
    // The arm's edge reaches the post at about 81.5°: the 15° steps find 90°, and halving the gap back to 75° finds 82.5°.
    expect(travel.collisions.map((c: any) => c.value)).toEqual([82.5, 90]);
    expect(travel.collisions[1].hit).toMatchObject({ volume_mm3: 400 }); // 10 × 10 mm of post through the 4 mm arm
    expect(travel.free).toEqual({ from: -90, to: 80.63 });

    const checks = await call('run_checks');
    const jam = checks.issues.find((i: any) => i.code === 'joint.collision');
    expect(jam).toMatchObject({ severity: 'error', joint: mate.id, parts: expect.arrayContaining([arm.id, post.id]) });
    expect(jam.message).toMatch(/swing .* cannot use its travel .* between 82.5° and 90°/);

    // moving into the post is refused by nothing — it is reported, with the place
    const moved = await call('move_joints', { values: { swing: 90 } });
    expect(moved.design_feedback.new_issues.some((i: any) => i.code === 'assembly.interference' && i.parts.includes(post.id))).toBe(true);
    await call('move_joints', { values: { swing: 0 } });

    // a travel that stops short of the post is clean
    await call('set_joint', { mateId: mate.id, min: -90, max: 75 });
    expect((await call('run_checks')).issues.filter((i: any) => i.code.startsWith('joint.') || i.code === 'assembly.interference')).toEqual([]);
    expect((await call('list_joints')).joints).toMatchObject([{ id: mate.id, name: 'swing', min: -90, max: 75, value: 0, unit: '°' }]);
    await call('remove_parts', { partIds: [base.id, arm.id, post.id] });
  });

  it('tells the agent when a module it defines would be a wide box on the schematic', async () => {
    const module = (name: string) => ({ id: 'test.regulator', name: 'Regulator', geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] },
      pins: [{ id: 'EN', name, kind: 'input' }, { id: 'VIN', name: 'VIN', kind: 'power_in' }, { id: 'OUT', name: 'VOUT5V', kind: 'power_out' }] });
    const wide = await call('define_module', { module: module('EN (leave open for enabled)') });
    expect(wide.schematic).toMatch(/300 wide.*"EN \(leave open for enabled\)"/);
    expect((await call('define_module', { module: module('EN') })).schematic).toBeUndefined();
  });

  it('dissolves a sub-assembly without deleting its parts, and reports bad ids clearly', async () => {
    const leg = (await call('list_assemblies')).children.find((c: any) => c.name === 'Leg 6');
    const before = (await call('get_project')).parts.length;
    await call('remove_assembly', { assemblyId: leg.id });
    const after = await call('get_project');
    expect(after.parts).toHaveLength(before);
    expect(after.assemblies.some((a: any) => a.id === leg.id)).toBe(false);

    const bad = await raw('transform_assembly', { assemblyId: 'A99', translate: [1, 0, 0] });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toMatch(/does not exist/);
  });

  it('lets an agent add an app made for this robot: its files into the project, a button in Build — and nothing runs without the person', async () => {
    const pi = await call('add_part', { moduleId: 'controller.raspberry-pi-zero-2w', name: 'Vision' });
    const made = await call('set_extension', {
      id: 'calibrate',
      title: 'Servo calibration',
      description: 'Finds each servo\'s neutral.',
      icon: 'wrench',
      partId: pi.id,
      files: [{ path: 'calibrate.js', text: 'console.log("ok")\n' }, { path: 'guide.html', text: '<h1>Guide</h1>' }],
      actions: [{ label: 'Calibrate', kind: 'run', file: 'calibrate.js' }, { label: 'Guide', kind: 'open', file: 'guide.html' }],
    });
    expect(made).toMatchObject({ id: 'calibrate', written: 2, files: ['calibrate.js', 'guide.html'], buttons: [{ id: 'calibrate', starts: 'node calibrate.js' }, { id: 'guide', starts: 'open guide.html' }] });
    expect(readFileSync(join(made.folder, 'calibrate.js'), 'utf8')).toBe('console.log("ok")\n');

    const listed = await call('list_extensions');
    expect(listed.extensions).toMatchObject([{ id: 'calibrate', for: `${pi.id} · Vision`, bytes: 32, allowedToRun: false }]);
    expect(listed.rules.runnable).toContain('.py');
    // It is in the package, readable like any file of it, and in the build plan.
    expect((await call('list_project_files')).files.map((f: any) => f.path)).toEqual(expect.arrayContaining(['extensions/extensions.json', 'extensions/calibrate/calibrate.js']));
    expect((await call('read_project_file', { path: 'extensions/calibrate/guide.html' })).text).toBe('<h1>Guide</h1>');
    expect((await call('get_build_plan')).apps.platforms).toMatchObject([{ platform: 'desktop', apps: [{ id: 'calibrate', title: 'Servo calibration' }] }]);
    // Where it runs and what a button is for are said, and shown under that (brief 174).
    await call('set_extension', { id: 'calibrate', platform: 'mobile', actions: [{ label: 'Build', kind: 'run', file: 'calibrate.js', role: 'build' }, { label: 'Guide', kind: 'open', file: 'guide.html' }] });
    expect((await call('get_build_plan')).apps.platforms).toMatchObject([{ platform: 'mobile', label: 'Phone and tablet', apps: [{ id: 'calibrate', buttons: [{ id: 'build', role: 'build' }, { id: 'guide' }] }] }]);
    expect((await raw('set_extension', { id: 'calibrate', platform: 'cloud' })).isError).toBe(true);

    // Running it is the person's call: with no window open to ask in, the agent is refused.
    const run = await raw('run_extension', { id: 'calibrate' });
    expect(run.isError).toBe(true);
    expect(run.content[0].text).toMatch(/needs the user's approval/);
    // So is copying a file of this computer into the project, where the agent could read it back: only text is its own.
    const copy = await raw('set_extension', { id: 'calibrate', files: [{ path: 'keys.txt', from: process.execPath }] });
    expect(copy.isError).toBe(true);
    expect(copy.content[0].text).toMatch(/needs the user's approval/);
    expect((await call('list_extensions')).extensions[0].files).toEqual(['calibrate.js', 'guide.html']);
    expect((await raw('set_extension', { id: 'calibrate', actions: [{ label: 'Go', kind: 'run', file: 'guide.html' }] })).content[0].text).toMatch(/cannot be started/);

    expect(await call('remove_extension', { id: 'calibrate', deleteFiles: true })).toMatchObject({ removed: 'calibrate', filesOnDisk: 'deleted' });
    expect((await call('list_extensions')).extensions).toEqual([]);
    await call('remove_parts', { partIds: [pi.id] });
  });

  it('tells an agent the rules of the shop a part is made in, and takes the steps the robot is put together by (brief 174)', async () => {
    const all = await call('get_process_guide');
    expect(all.shops.map((s: any) => s.shop)).toEqual(expect.arrayContaining(['3d-print', 'laser-cut', 'cnc-mill', 'cnc-turn', 'sheet-metal']));
    const print = await call('get_process_guide', { shop: '3d-print' });
    expect(print.rules.find((r: any) => r.id === 'threads').text).toMatch(/heat-set insert/);
    expect(print.tables[0].rows.find((r: string[]) => r[0] === 'M3')).toEqual(['M3', 'Ø4.0', '5.7 (short 3.0)', '1.6']);
    expect((await raw('get_process_guide', { shop: 'forge' })).isError).toBe(true);

    // The plan is the five steps, in the order a robot is built in.
    const plan = await call('get_build_plan');
    expect(Object.keys(plan).filter((k) => plan[k]?.state)).toEqual(['buy', 'make', 'program', 'assemble', 'apps']);
    expect(plan.assemble).toMatchObject({ state: 'todo', steps: [] });
    expect(plan.assemble.outline.length).toBeGreaterThan(0);
    const part = (await call('get_project')).parts.find((x: any) => !/screw|nut|washer/i.test(x.name));
    const wrong = await raw('set_assembly_steps', { steps: [{ title: 'Fit it', parts: [part.id] }, { title: 'Fit it again', parts: [part.id] }] });
    expect(wrong.content[0].text).toMatch(/already fitted in step 1/);
    expect(await call('set_assembly_steps', { steps: [{ title: 'Fit it', text: 'Square to the plate.', parts: [part.id], tools: ['2.5 mm hex key'] }] })).toMatchObject({ steps: 1, partsFitted: 1 });
    const written = (await call('get_build_plan')).assemble;
    expect(written).toMatchObject({ state: 'ready', steps: [{ n: 1, title: 'Fit it', tools: ['2.5 mm hex key'] }], tools: ['2.5 mm hex key'] });
    expect(written.notFitted).toBeTruthy();
    expect((await call('list_project_files')).files.map((f: any) => f.path)).toContain('mechanical/assembly-steps.json');
    await call('set_assembly_steps', { steps: null });
    expect((await call('get_build_plan')).assemble.steps).toEqual([]);
  });

  it('lets an agent say what machines the person has, calibrate a printer and hand over the gauge (brief 174)', async () => {
    const empty = await call('get_workshop');
    expect(empty.machines).toEqual([]);
    expect(empty.gauge).toMatchObject({ size_mm: [78, 30, 10], holes_mm: [2, 3, 4, 5, 6, 8, 10], pegs_mm: [4, 6, 8, 10] });
    expect((await raw('set_machine', { name: 'Mini', kind: 'printer', size: [180, 180] })).content[0].text).toMatch(/\[Bed X, Bed Y, Height Z\]/);
    const mini = await call('set_machine', { name: 'Prusa Mini', kind: 'printer', model: 'Original Prusa MINI+', size: [180, 180, 180], nozzle_mm: 0.4, materials: ['PETG'], note: "From the maker's specification." });
    expect(mini).toMatchObject({ id: 'prusa-mini', is: '3D printer', size_mm: { 'Bed X': 180, 'Bed Y': 180, 'Height Z': 180 }, makes: ['3d-print'] });

    // Its first calibration is the agent's own estimate; the person's measurement takes its place.
    const guess = await call('set_machine_calibration', { machine: 'prusa-mini', material: 'PETG', source: 'estimated', holes: [{ nominal: 4, measured: 3.85 }, { nominal: 8, measured: 7.88 }], note: 'Typical of this printer with PETG.' });
    expect(guess).toMatchObject({ says: 'holes come out 0.14 mm small (estimated)', slicer: { hole_mm: 0.14 } });
    expect((await raw('set_machine_calibration', { machine: 'prusa-mini', material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 1 }] })).content[0].text).toMatch(/too far off/);
    await call('set_machine_calibration', { machine: 'Prusa Mini', material: 'PETG', source: 'measured', holes: [{ nominal: 4, measured: 3.8 }], outsides: [{ nominal: 10, measured: 10.05 }] });
    const workshop = await call('get_workshop');
    expect(workshop.machines[0].calibrations).toMatchObject([{ material: 'PETG', source: 'measured', slicer: { hole_mm: 0.2, outside_mm: -0.05 } }]);
    expect(workshop.madeOn).toEqual({ '3d-print': 'prusa-mini' });

    // The plan of the open robot is held to it: each shop's machine, and what does not fit.
    const make = (await call('get_build_plan')).make;
    for (const shop of make.machines) expect(shop.machine === null ? shop.note : shop.machine.id).toBeTruthy();
    const gauge = await call('export_calibration_gauge');
    expect(gauge).toMatchObject({ size_mm: [78, 30, 10], how: expect.any(Array) });
    expect(readFileSync(gauge.path).readUInt32LE(80)).toBeGreaterThan(200);
    expect((await raw('export_calibration_gauge', { folder: 'relative' })).isError).toBe(true);

    // What the calibration comes to in PrusaSlicer, which has one number for holes and outsides; and the slicer itself.
    expect(workshop.machines[0].calibrations[0].prusaslicer).toMatchObject({ xy_mm: -0.06, holesLeft_mm: 0.08, outsidesLeft_mm: 0.07 });
    expect(workshop.machines[0].slicerProfiles).toBeNull();
    const slicer = await call('get_slicer');
    expect(slicer).toMatchObject({ printers: [{ machine: 'prusa-mini', note: expect.stringContaining('list_slicer_profiles') }], sliced: [] });
    // PrusaSlicer is the app's own slicer; any other comes with an add-on, which is offered and not added here.
    expect(slicer.slicers.map((s: { core: string }) => s.core)).toEqual(['prusaslicer']);
    expect(slicer.slicersAsAddOns).toEqual([{ core: 'orcaslicer', slicer: 'OrcaSlicer', addon: 'robotstudio.orcaslicer', source: 'own' }]);
    expect((await raw('install_slicer', { core: 'orcaslicer' })).content[0].text).toMatch(/comes with an add-on that is not added: install_addon first/);
    expect((await raw('list_slicer_profiles', { core: 'orcaslicer' })).isError).toBe(true);
    // What a calibration comes to in a slicer that has a number for each.
    expect(workshop.machines[0].calibrations[0].twoNumbers).toMatchObject({ hole_mm: expect.any(Number), contour_mm: expect.any(Number) });
    if (!slicer.slicers[0].installed) {
      expect((await raw('slice_part', { moduleId: 'hexapod.tibia' })).isError).toBe(true);
      expect((await raw('list_slicer_profiles', {})).content[0].text).toMatch(/PrusaSlicer is not on this computer/);
    } else {
      // With the real slicer: its profiles are found by a printer's name, kept with the printer only when they exist, and a part is sliced.
      expect((await call('list_slicer_profiles', { query: 'prusa mini' })).models.map((m: any) => m.model)).toContain('MINI');
      const mini = await call('list_slicer_profiles', { vendor: 'PrusaResearch', model: 'MINI', variant: '0.4', filter: 'generic petg', materials: ['PETG'] });
      expect(mini.printers[0]).toMatchObject({ bed_mm: [180, 180], height_mm: 180 });
      const setup = { vendor: 'PrusaResearch', model: 'MINI', variant: '0.4', printer: mini.printer, print: mini.prints.find((p: string) => p.startsWith('0.20')), filaments: { PETG: mini.suggested.PETG } };
      expect((await raw('set_machine', { id: 'prusa-mini', slicer: { ...setup, print: 'No such profile' } })).content[0].text).toMatch(/is not a print profile/);
      expect((await call('set_machine', { id: 'prusa-mini', slicer: setup })).slicerProfiles).toEqual(setup);
    }

    // The bed plate on a printer is said in the words of a slicer that names plates: PrusaSlicer names none, and the one that does comes with an add-on.
    expect(workshop.bedPlates).toMatch(/No slicer on this computer names bed plates/);
    expect((await raw('set_machine', { id: 'prusa-mini', plate: 'High Temp Plate' })).content[0].text).toMatch(/none of the slicers on this computer does \(OrcaSlicer does: it comes as an add-on/);
    expect((await call('set_machine', { id: 'prusa-mini', plate: null })).plate).toMatch(/^not said/);

    // Add-ons (briefs 200, 202): what is one maker's alone, or not for everybody, is part of the project and offered, not added — and asked for through the person.
    const addons = await call('list_addons');
    expect(addons.installed).toEqual([]);
    expect(addons.offered).toMatchObject([
      { id: 'robotstudio.bambu-lab', source: 'own', state: 'new', brings: ['Printer link: Bambu Lab (LAN)'] },
      { id: 'robotstudio.isaac-lab', source: 'own', state: 'new', brings: ['Trainer: Isaac Lab'] },
      { id: 'robotstudio.orcaslicer', source: 'own', state: 'new', brings: ['Slicer: OrcaSlicer'] },
    ]);
    // Its kind of link is not in the app until then: refused, with where it comes from.
    expect((await raw('set_machine', { id: 'prusa-mini', link: { kind: 'bambu', address: '192.168.1.60' } })).content[0].text).toMatch(/gets its link from an add-on/);
    expect((await call('get_slicer')).linkKinds.map((k: { kind: string }) => k.kind)).toEqual(['folder', 'prusalink', 'octoprint', 'moonraker']);
    // Adding one is the person's to allow: with no window open to ask in, it is refused. An address is never an agent's to give.
    expect((await raw('install_addon', { source: 'own', id: 'robotstudio.bambu-lab' })).content[0].text).toMatch(/needs the user's approval/);
    expect((await raw('install_addon', { source: 'https://example.org/index.json', id: 'x.y' })).content[0].text).toMatch(/not one of the sources of add-ons/);
    expect((await raw('remove_addon', { id: 'robotstudio.bambu-lab' })).content[0].text).toMatch(/no added add-on/);
    expect((await call('list_addons')).installed).toEqual([]);

    expect(await call('remove_machine_calibration', { machine: 'prusa-mini', material: 'PETG' })).toMatchObject({ calibrations: [] });
    expect(await call('remove_machine', { machine: 'prusa-mini' })).toEqual({ removed: 'prusa-mini', name: 'Prusa Mini' });
    expect((await call('get_workshop')).machines).toEqual([]);
    // With a real slicer given, its profiles are asked of it: seconds, more on a busy machine.
  }, 120_000);
});
