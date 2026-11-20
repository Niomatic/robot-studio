import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startServer, type StudioServer } from './http';

/**
 * An agent brings an AI computer into the reference hexapod through MCP alone (brief 217, L1): it chooses one by what the robot
 * has to run, adds it, feeds it from a rail of the robot and joins cameras to it — and is told, by the budget, that the rail
 * cannot feed it and which camera has no port. A private server: nothing here touches the running app.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-compute-'));
  server = await startServer({ dataDir, version: 'test', port: 0 });
  client = new Client({ name: 'agent', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(server.info.mcpUrl)));
});
afterAll(async () => {
  await client.close();
  await server.close();
  try {
    rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows may hold the folder a moment */
  }
});

async function call(name: string, args: Record<string, unknown> = {}): Promise<any> {
  // The hexapod's analyses are slow on a busy machine: a call may take longer than the client's default minute.
  const r = (await client.callTool({ name, arguments: args }, undefined, { timeout: 240_000 })) as { isError?: boolean; content: { type: string; text?: string }[] };
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text);
}

it('lets an agent choose a Jetson for the hexapod, and tells it the rail that cannot feed it and the camera that has no port', async () => {
  await call('open_sample');

  // Choosing: what carries 8 GB and states TOPS of INT8, sparse, within 30 W.
  const boards = await call('list_compute_boards', { min_memory_GB: 8, max_power_W: 30, performance_unit: 'TOPS', performance_basis: 'INT8, sparse, MAXN SUPER' });
  expect(boards.boards.map((b: any) => b.id)).toEqual(['controller.nvidia.jetson-orin-nano-super-devkit']);
  expect(boards.boards[0]).toMatchObject({ kind: 'developer-kit', memory_GB: 8, power: { min_W: 7, max_W: 25, supply_V: { min: 9, max: 20 } } });
  expect(boards.boards[0].performance).toContain('67 TOPS (INT8, sparse, MAXN SUPER)');
  // Every figure of its profile names where it was read.
  const module = await call('get_module', { moduleId: 'controller.nvidia.jetson-orin-nano-super-devkit' });
  expect(module.compute.power.source).toMatch(/SP-11324-001/);
  await expect(call('list_compute_boards', { min_performance: 10 })).rejects.toThrow(/performance_unit/);

  const added = await call('add_part', { moduleId: 'controller.nvidia.jetson-orin-nano-super-devkit', name: 'Vision computer', position: [0, 0, 300] });
  const jetson = added.id as string;
  let budget = await call('check_compute_budget', { partId: jetson });
  expect(budget.computers[0]).toMatchObject({ partId: jetson, draw_W: 25, unfed: [`${jetson}.DC_IN`], cameras: { joined: [], ports: 2 } });

  // Fed from the left servo rail: a 6 V UBEC. The kit does not start below 9 V.
  await call('connect_pins', { pins: [`${jetson}.DC_IN`], net: '+6V_LEFT' });
  budget = await call('check_compute_budget', { partId: jetson });
  const computer = budget.computers[0];
  expect(computer.feeds[0]).toMatchObject({ net: '+6V_LEFT', volts: 6, available_W: 60 });
  expect(computer.issues).toEqual(expect.arrayContaining([expect.objectContaining({ rule: 'compute.supply_range', severity: 'error', message: expect.stringMatching(/\+6V_LEFT carries 6 V; .* needs 9–20 V at .*DC_IN and does not start below it/) })]));
  // The UBEC gives 60 W; the nine servos on that rail state no rated current (only their stall), and are named as such.
  expect(computer.feeds[0].othersStatingNoCurrent).toHaveLength(9);
  expect(computer.issues.some((i: any) => i.rule === 'compute.power')).toBe(false);

  // Three cameras, each on its camera cable to the kit: it has two camera connectors.
  const cameras: string[] = [];
  for (let i = 0; i < 3; i++) cameras.push((await call('add_part', { moduleId: 'sensor.camera.rpi-camera-3', position: [i * 40, 120, 300] })).id);
  for (const camera of cameras) await call('add_wire', { kind: 'wire.fpc.camera-15-22', route: [{ part: camera }, { part: jetson }] });
  budget = await call('check_compute_budget', { partId: jetson });
  expect(budget.computers[0].cameras).toMatchObject({ joined: cameras.map((partId) => ({ partId, via: 'wire', csi: true })), ports: 2 });
  const csi = budget.computers[0].issues.find((i: any) => i.rule === 'compute.csi');
  expect(csi).toMatchObject({ severity: 'error', parts: [jetson, cameras[2]] });
  expect(csi.message).toMatch(new RegExp(`${cameras[2]} has no port`));

  // What a policy states it needs, held to the kit: memory it has, a rate it does not.
  const needs = await call('check_compute_budget', { partId: jetson, needs: [{ what: 'Walking policy', memory_GB: 4, performance: { value: 100, unit: 'TOPS', basis: 'INT8, sparse, MAXN SUPER' } }] });
  expect(needs.computers[0].issues.filter((i: any) => i.rule === 'compute.need').map((i: any) => i.message)).toEqual([expect.stringMatching(/^Walking policy: needs 100 TOPS .* the most .* offers is 67 TOPS/)]);
  await expect(call('check_compute_budget', { needs: [{ memory_GB: 1 }] })).rejects.toThrow(/partId/);

  // The same findings are among the design's checks.
  const checks = await call('run_checks');
  expect(checks.issues.map((i: any) => i.code)).toEqual(expect.arrayContaining(['compute.supply_range', 'compute.csi']));
}, 600_000);
