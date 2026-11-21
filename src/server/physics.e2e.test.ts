import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer, type StudioServer } from './http';

/**
 * The robot description through MCP, as an agent asks for it (package L2): the reference hexapod written as URDF and as
 * MJCF with its meshes, and the physics tools still answering as before. A private server on a temporary data folder.
 */

let dataDir: string;
let server: StudioServer;
let client: Client;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-physics-'));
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

async function call<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  // The kernel runs in this thread in the tests (the app has a worker): building every part's surface can outlast the client's minute.
  const r = (await client.callTool({ name, arguments: args }, undefined, { timeout: 600_000 })) as { isError?: boolean; content: { type: string; text?: string }[] };
  const text = r.content.find((c) => c.type === 'text')?.text ?? '';
  if (r.isError) throw new Error(`${name}: ${text}`);
  return JSON.parse(text) as T;
}

/** Calls a tool that may answer pending until it answers. */
async function settled<T = any>(name: string, args: Record<string, unknown>): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
  for (;;) {
    const answer = await call(name, args);
    if (!answer.pending) return answer as T;
  }
}

describe('MCP: the robot description of the reference hexapod', () => {
  it('writes URDF and MJCF, each with its meshes in a folder of its own', async () => {
    await call('open_sample');
    const folder = mkdtempSync(join(dataDir, 'out-'));
    const urdf = await settled('export_robot_description', { format: 'urdf', folder });
    expect(urdf.bodies).toHaveLength(19);
    expect(urdf.joints).toHaveLength(18);
    expect(urdf.mass_kg).toBeGreaterThan(2);
    expect(urdf.excluded_pairs).toBe(0);
    expect(urdf.joints[0]).toMatchObject({ type: 'revolute', unit: 'rad' });
    expect(urdf.joints.every((j: { stall?: number }) => j.stall! > 1)).toBe(true);
    expect(readFileSync(urdf.path, 'utf8')).toContain('<robot name=');
    const meshes = readdirSync(join(urdf.folder, 'meshes'));
    expect(meshes.some((f) => f.startsWith('vis_'))).toBe(true);
    expect(meshes.some((f) => f.startsWith('hull_'))).toBe(true);
    expect(urdf.notes.some((n: string) => /URDF cannot say/.test(n))).toBe(true);
    // A second export never writes into the first one's folder.
    const mjcf = await settled('export_robot_description', { format: 'mjcf', folder });
    expect(mjcf.folder).not.toBe(urdf.folder);
    expect(readFileSync(mjcf.path, 'utf8')).toContain('meshdir="meshes"');
    expect(existsSync(join(mjcf.folder, 'meshes'))).toBe(true);
    await expect(call('export_robot_description', { format: 'urdf', folder: 'relative/path' })).rejects.toThrow(/full path/);
  }, 900_000);

  it('keeps export_mjcf, and the physics tools answer on the new model', async () => {
    const mjcf = await call('export_mjcf');
    expect(Object.keys(mjcf).sort()).toEqual(['bodies', 'joints', 'mass_kg', 'notes', 'path']);
    expect(mjcf.bodies).toBe(19);
    expect(readFileSync(mjcf.path, 'utf8')).toContain('<exclude ');
    const stand = await call('simulate_stand');
    expect(stand.fell).toBe(false);
    expect(stand.contacts).toBe(6);
    const walk = await call('simulate_motion', { motion: 'Walk forward', seconds: 2 });
    expect(walk.forward_mm).toBeGreaterThan(150);
    expect(walk.fell).toBe(false);
  }, 240_000);

  it('authors a sensor over MCP and reads the simulated joint encoder', async () => {
    await call('open_sample');
    const { joints } = await call('list_joints');
    const sensor = { id: 'SN1', name: 'Joint encoder', kind: 'joint_encoder', jointId: joints[0].id };
    expect((await call('set_sim_sensor', { sensor })).sensor).toEqual(sensor);
    expect((await call('list_sim_sensors')).sensors).toEqual([sensor]);
    const report = await call('simulate_stand');
    expect(report.sensors.SN1).toMatchObject({ kind: 'joint_encoder', unit: 'rad' });
    expect(report.sensors.SN1.position).toBeTypeOf('number');
    await call('remove_sim_sensor', { id: sensor.id });
    expect((await call('list_sim_sensors')).sensors).toEqual([]);
  }, 240_000);

  it('keeps the motor catalogue model while assigning an installation profile over MCP', async () => {
    await call('open_sample');
    const { joints } = await call('list_joints');
    const partId = joints[0].actuator;
    const initial = await call('get_actuator_model', { partId });
    expect(initial).toMatchObject({ assumed: true, override: null });
    const profile = { ...initial.profile, delay_s: 0.02, kp: 12, kd: 0.25, source: { kind: 'identified', reference: 'Synthetic test-rig recording' } };
    expect((await call('set_actuator_model', { partId, profile })).profile).toEqual(profile);
    await expect(call('set_actuator_model', { partId, profile: { ...profile, unexpected: 1 } })).rejects.toThrow(/unexpected/i);
    expect(await call('get_actuator_model', { partId })).toMatchObject({ override: profile, module: initial.module, assumed: false });
    await call('set_actuator_model', { partId, profile: null });
    expect(await call('get_actuator_model', { partId })).toEqual(initial);
  }, 60_000);
});
