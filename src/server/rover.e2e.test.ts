import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildRover } from '@core/samples/rover/build';
import type { Bounds } from '@core/types';
import { startServer, type StudioServer } from './http';

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-rover-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'rover-agent', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});

afterAll(async () => {
  await client?.close();
  await server?.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may still hold a watch on the disposable directory. */
  }
});

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await client.callTool({ name, arguments: args });
  const content = response.content as { type: string; text?: string }[];
  const text = content.find((item) => item.type === 'text')?.text ?? '';
  if (response.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text) as T;
}

interface BaseRun {
  forward_mm: number;
  left_mm: number;
  turned_deg: number;
  fell: boolean;
}

it('builds a two-wheel rover through MCP and drives the reopened design in MuJoCo', async () => {
  const rover = await buildRover(call);
  for (const partId of [rover.caster, ...rover.wheels.map((wheel) => wheel.part)]) {
    const part = await call<{ worldBounds: Bounds }>('get_part', { partId });
    expect(part.worldBounds.min[2]).toBeCloseTo(0);
  }
  await call('set_drive_base', {
    kind: 'differential',
    wheels: rover.wheels.map(({ joint, radius_mm }) => ({ joint, radius_mm })),
  });

  const archive = await call<{ path: string; missing: string[] }>('export_project');
  expect(archive.missing).toEqual([]);
  await call('new_project');
  await call('open_project', { path: archive.path });
  const project = await call<{ parts: unknown[] }>('get_project');
  expect(project.parts).toHaveLength(6);
  const joints = await call<{ joints: { id: string; type: string }[] }>('list_joints');
  expect(joints.joints).toMatchObject(rover.wheels.map(({ joint }) => ({ id: joint, type: 'continuous' })));
  expect(await call('get_drive_base')).toMatchObject({
    resolved: { kind: 'differential', wheels: rover.wheels.map(({ joint, part }) => ({ joint, part })) },
  });
  await expect(call('simulate_base', { forward_m_s: 0, left_m_s: 0.1, yaw_rad_s: 0 })).rejects.toThrow(/requires a mecanum base/i);

  const forward = await call<BaseRun>('simulate_base', { forward_m_s: 0.1, left_m_s: 0, yaw_rad_s: 0, seconds: 2 });
  expect(forward.fell).toBe(false);
  expect(forward.forward_mm).toBeGreaterThan(100);
  expect(Math.abs(forward.left_mm)).toBeLessThan(15);
  expect(Math.abs(forward.turned_deg)).toBeLessThan(10);

  const turn = await call<BaseRun>('simulate_base', { forward_m_s: 0.08, left_m_s: 0, yaw_rad_s: 0.5, seconds: 2 });
  expect(turn.fell).toBe(false);
  expect(turn.forward_mm).toBeGreaterThan(80);
  expect(turn.left_mm).toBeGreaterThan(20);
  expect(turn.turned_deg).toBeGreaterThan(15);
}, 60_000);
