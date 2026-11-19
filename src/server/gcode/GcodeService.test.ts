import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SliceResult } from '@core/slicing';
import { localCompute } from '../compute/ComputeApi';
import { startServer, type StudioServer } from '../http';
import type { SlicerService } from '../slicer/SlicerService';
import type { ProjectStore } from '../store';
import type { WorkshopService } from '../workshop/WorkshopService';
import { GcodeService } from './GcodeService';

const PROGRAM = ['G90', 'M83', ';TYPE:External perimeter', 'G1 Z0.2 F600', 'G1 X10 Y10 E1 F1200', 'G1 X20 Y10 E1', ';TYPE:Perimeter', 'G1 X20 Y20 E1', ''].join('\n');

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'robot-studio-gcode-'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function service(slices: Partial<SliceResult>[] = []) {
  const store = { lookup: (id: string) => (id === 'p.bracket' ? { id, name: 'Bracket' } : undefined) } as unknown as ProjectStore;
  const slicer = { state: { cores: {}, slices } } as unknown as SlicerService;
  const workshop = { state: { machines: [{ id: 'mk4', name: 'MK4S', kind: 'printer', size: [250, 210, 220], materials: [], calibrations: [] }] } } as unknown as WorkshopService;
  return new GcodeService(store, slicer, workshop, localCompute);
}

describe('G-code files the studio may read', () => {
  it('registers a G-code file by a token, the same token while the file is the same', () => {
    const path = join(dir, 'part.gcode');
    writeFileSync(path, PROGRAM);
    const gcode = service();
    const a = gcode.ofFile(path);
    expect(a.token).toMatch(/^[a-f0-9]{24}$/);
    expect(gcode.ofFile(path).token).toBe(a.token);
    expect(gcode.file(a.token)).toEqual({ path, bytes: Buffer.byteLength(PROGRAM) });
    expect(gcode.file('0'.repeat(24))).toBeUndefined();
  });

  it('refuses what is not G-code or not there', () => {
    const gcode = service();
    writeFileSync(join(dir, 'notes.txt'), 'G1 X1');
    expect(() => gcode.ofFile(join(dir, 'notes.txt'))).toThrow(/not a G-code file/);
    expect(() => gcode.ofFile(join(dir, 'gone.gcode'))).toThrow(/not a file/);
    expect(() => gcode.ofFile('relative.gcode')).toThrow(/full path/);
  });

  it('finds a part\'s slice, and says when it is out of date', async () => {
    const path = join(dir, 'bracket.gcode');
    writeFileSync(path, PROGRAM);
    const gcode = service([{ moduleId: 'p.bracket', machine: 'mk4', path, key: 'old', at: '2026-11-19T10:00:00Z', printer: 'Original Prusa MK4S', print: '0.20mm SPEED', warnings: [], options: [] }]);
    const source = gcode.ofSlice('p.bracket');
    expect(source).toEqual(expect.objectContaining({ title: 'Bracket', from: 'slice', machine: 'mk4', slicer: 'PrusaSlicer', stale: true }));
    const summary = await gcode.summary(source);
    expect(summary).toEqual(expect.objectContaining({ process: 'additive', layers: 1, filament_mm: 3 }));
    expect(summary.features.map((f) => f.name)).toEqual(expect.arrayContaining(['External perimeter', 'Perimeter']));
    expect(() => gcode.ofSlice('p.other')).toThrow(/has not been sliced/);
  });

  it('knows what lies inside a folder', () => {
    expect(GcodeService.inside(join(dir, 'a', 'b.gcode'), dir)).toBe(true);
    expect(GcodeService.inside(join(dir, '..', 'b.gcode'), dir)).toBe(false);
    expect(GcodeService.inside(dir, dir)).toBe(false);
  });
});

describe('simulate_gcode, as an agent calls it', () => {
  let data: string;
  let server: StudioServer;
  let client: Client;
  beforeAll(async () => {
    data = mkdtempSync(join(tmpdir(), 'robot-studio-test-'));
    server = await startServer({ dataDir: data, version: 'test', port: 0 });
    client = new Client({ name: 'e2e', version: '1' });
    await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
  });
  afterAll(async () => {
    await client.close();
    await server.close();
    try {
      rmSync(data, { recursive: true, force: true });
    } catch {
      /* Windows may hold the folder a moment longer */
    }
  });
  const call = async (args: Record<string, unknown>) => (await client.callTool({ name: 'simulate_gcode', arguments: args })) as { isError?: boolean; content: { text: string }[] };

  it('simulates a mill program Robot Studio wrote, and refuses one it did not', async () => {
    const folder = join(data, 'exports', 'gcode');
    mkdirSync(folder, { recursive: true });
    const mill = join(folder, 'pocket.nc');
    writeFileSync(mill, ['G21 G90', '(T1 D=4. flat end mill)', 'T1 M6', 'M3 S10000', 'G0 X0 Y0 Z5', 'G1 Z-1 F200', 'G2 X0 Y0 I10 J0 F800', 'G0 Z5', 'M30'].join('\n'));
    const r = await call({ path: mill, show: true });
    const out = JSON.parse(r.content[0].text);
    expect(r.isError).toBeFalsy();
    expect(out).toEqual(expect.objectContaining({ process: 'subtractive', tools: [1], tool_diameters_mm: { 1: 4 } }));
    expect(out.size_mm[0]).toBeCloseTo(20, 1);
    expect(out.shown).toBeDefined();
    const elsewhere = join(data, 'elsewhere.gcode');
    writeFileSync(elsewhere, PROGRAM);
    const refused = await call({ path: elsewhere });
    expect(refused.isError).toBe(true);
    expect(refused.content[0].text).toMatch(/only G-code Robot Studio wrote/);
    expect((await call({})).isError).toBe(true);
  });
});
