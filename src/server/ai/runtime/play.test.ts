import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import type { DriveFrame } from '@core/drive';
import { joints } from '@core/joints';
import { onnxFile, onnxNode, onnxTensor, onnxValue } from '@core/testing/onnx';
import { PhysicsAnalyzer } from '../../diagnostics/PhysicsAnalyzer';
import { localEda } from '../../eda/Eda';
import { Jobs } from '../../jobs/Jobs';
import { localKernel } from '../../kernel/Kernel';
import type { McpContext, ToolRegistrar } from '../../mcp';
import { registerAiTools } from '../../mcp/aiTools';
import { SampleService } from '../../samples/SampleService';
import { localDrive } from '../../sim/DriveApi';
import { DriveService } from '../../sim/DriveService';
import { PhysicsShapes } from '../../sim/PhysicsShapes';
import { SolidService } from '../../solids/SolidService';
import { ProjectStore } from '../../store';
import { ModelService } from '../ModelService';
import { ModelTrials } from './ModelTrials';
import { OnnxRuntime } from './OnnxRuntime';
import { PolicyPlayer } from './PolicyPlayer';

/**
 * A policy played on the robot in the studio's own physics (package AI3): the shipped hexapod, the real engine and
 * the real ONNX Runtime, with a policy written by hand whose answer is known — told to go forward, it sweeps every
 * hip the same way, a tenth of a radian a call further than where the hip is; told nothing, it holds every joint.
 */

const runtime = new OnnxRuntime(join(process.cwd(), 'runtimes'));
const LEGS = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'];
const NAMES = LEGS.flatMap((leg) => ['coxa', 'femur', 'tibia'].map((link) => `${leg}_${link}`));
const N = NAMES.length;

/** target = joint_pos + command · W (+ 0 · last action); the raw action is fed back. Only the hips answer the forward command. */
function sweepPolicy(): Uint8Array {
  const w = [...NAMES.map((name) => (name.endsWith('coxa') ? 0.1 : 0)), ...new Array<number>(2 * N).fill(0)];
  return onnxFile({
    inputs: [onnxValue('base_velocity', 1, [1, 3]), onnxValue('robot_joint_pos', 1, [1, N]), onnxValue('last_action_in', 1, [1, N])],
    outputs: [onnxValue('joint_pos', 1, [1, N]), onnxValue('last_action_out', 1, [1, N])],
    weights: [onnxTensor('W', [3, N], w), onnxTensor('Z', [N, N], new Array<number>(N * N).fill(0))],
    nodes: [
      onnxNode('MatMul', ['base_velocity', 'W'], ['raw']),
      onnxNode('MatMul', ['last_action_in', 'Z'], ['nothing']),
      onnxNode('Add', ['raw', 'robot_joint_pos'], ['moved']),
      onnxNode('Add', ['moved', 'nothing'], ['joint_pos']),
      onnxNode('Identity', ['raw'], ['last_action_out']),
    ],
  });
}

/** The description LEAPP writes beside such a policy. */
const wiringYaml = (file: string, names: string[]): string =>
  [
    'models:',
    '  Sweep:',
    '    inputs:',
    '    - name: base_velocity',
    '      kind: command/body/velocity',
    '      element_names: [[lin_vel_x, lin_vel_y, ang_vel_z]]',
    '    - name: robot_joint_pos',
    '      kind: state/joint/position',
    `      element_names: [[${names.join(', ')}]]`,
    '    - name: last_action_in',
    '    outputs:',
    '    - name: joint_pos',
    '      kind: target/joint/position',
    `      element_names: [[${names.join(', ')}]]`,
    '    - name: last_action_out',
    '    parameters:',
    `      model_path: ${file}`,
    'pipeline:',
    '  configs:',
    '    frequency: 50.0',
    '  feedback_flow:',
    '    Sweep/last_action_out: [Sweep/last_action_in]',
    'system information:',
    '  leapp version: 0.7.2',
    '',
  ].join('\n');

let dataDir: string;
let store: ProjectStore;
let models: ModelService;
let shapes: PhysicsShapes;
let player: PolicyPlayer;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-play-'));
  const work = join(dataDir, 'downloads');
  for (const folder of ['sweep', 'bare', 'other']) mkdirSync(join(work, folder), { recursive: true });
  writeFileSync(join(work, 'sweep', 'sweep.onnx'), sweepPolicy());
  writeFileSync(join(work, 'sweep', 'sweep.yaml'), wiringYaml('sweep.onnx', NAMES));
  writeFileSync(join(work, 'bare', 'bare.onnx'), sweepPolicy());
  writeFileSync(join(work, 'other', 'other.onnx'), sweepPolicy());
  writeFileSync(join(work, 'other', 'other.yaml'), wiringYaml('other.onnx', NAMES.map((name) => name.replace('L1', 'L9'))));
  store = new ProjectStore(dataDir);
  const solids = new SolidService(store, localKernel, dataDir);
  await new SampleService(store, solids, localEda).open('hexapod', 'test');
  models = new ModelService(store);
  for (const name of ['sweep', 'bare', 'other']) await models.add({ id: name, name, task: 'policy', folder: join(work, name) }, 'test');
  shapes = new PhysicsShapes(solids);
  const physics = new PhysicsAnalyzer(localDrive, shapes);
  player = new PolicyPlayer(store, models, new Jobs(), [runtime], (project, lookup) => physics.mjcf(project, lookup));
}, 300_000);

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('a policy and the robot it is for', () => {
  it('reads the wiring from the description beside the model when its folder is brought in', () => {
    const [sweep, bare] = [store.project.aiModels!.find((m) => m.id === 'sweep')!, store.project.aiModels!.find((m) => m.id === 'bare')!];
    expect(sweep.wiring).toMatchObject({ source: 'leapp', writer: 'LEAPP 0.7.2', file: 'sweep.yaml', rate_Hz: 50, feedback: [{ from: 'last_action_out', to: 'last_action_in' }] });
    expect(sweep.wiring!.inputs.map((t) => t.role)).toEqual(['command_velocity', 'joint_position', 'feedback']);
    expect(bare.wiring).toBeUndefined();
    expect(models.list().find((m) => m.id === 'sweep')!.wiring).toMatchObject({ readFrom: 'sweep.yaml', joints: NAMES });
    // The hexapod's joints are named "L1 coxa": the exporter wrote "L1_coxa".
    expect(joints(store.project).map((m) => m.joint.name)).toContain('L1 coxa');
  });

  it('says why a policy cannot be played', async () => {
    await expect(player.simulate('bare', {})).rejects.toThrow(/bare has no wiring.*bring the whole folder in/);
    await expect(player.simulate('other', {})).rejects.toThrow(/moves 18 joints, 3 of which are no joint of this robot: L9_coxa, L9_femur, L9_tibia/);
    await expect(player.simulate('sweep', { seconds: 600 })).rejects.toThrow(/seconds is how long it is played/);
    await expect(player.simulate('sweep', { forward_m_s: 99 })).rejects.toThrow(/forward_m_s is a number between/);
  });
});

const yawDeg = ([x, y, z, w]: DriveFrame['quaternion']): number => (Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)) * 180) / Math.PI;

/** Waits until `done` says so, telling the drive all the while that its window is still there. */
async function until(live: DriveService, done: () => boolean, ms = 20_000): Promise<void> {
  for (const end = Date.now() + ms; !done(); await new Promise((r) => setTimeout(r, 40))) {
    if (Date.now() > end) throw new Error('It did not happen in time.');
    live.setTargets({});
  }
}

describe('the live drive handed to a pilot', () => {
  it('asks the pilot once for each of its steps, with how the robot moves, until the joints are given back', async () => {
    const live = new DriveService(store, localDrive, shapes);
    const frames: DriveFrame[] = [];
    live.on('frame', (frame: DriveFrame) => frames.push(frame));
    const seen: DriveFrame[] = [];
    let closed = 0;
    const pilot = { step_s: 0.02, next: async (frame: DriveFrame) => (seen.push(frame), {}), close: () => void closed++ };
    await expect(live.fly(pilot)).rejects.toThrow(/physics is not running/);
    expect(closed).toBe(1);
    await live.start();
    try {
      await live.fly(pilot);
      await until(live, () => seen.length >= 25);
      // Every call is one step of the pilot later than the one before, in the engine's own time.
      for (let i = 1; i < seen.length; i++) expect(seen[i]!.t - seen[i - 1]!.t).toBeCloseTo(0.02, 6);
      expect(seen[0]!.motion).toMatchObject({ linear: expect.any(Array), angular: expect.any(Array) });
      expect(Object.keys(seen[0]!.motion!.joints)).toHaveLength(18);
      expect(frames.at(-1)!.fell).toBe(false);
      await live.fly(null);
      expect(closed).toBe(2);
      const calls = seen.length;
      await until(live, () => frames.at(-1)!.t > seen.at(-1)!.t + 0.2);
      expect(seen.length).toBe(calls); // the window's targets drive again
      // A pilot let go in the middle of a call (its model is closed under it) fails that call, not the drive.
      let drop: (error: Error) => void = () => undefined;
      let asking = false;
      await live.fly({ step_s: 0.02, next: () => new Promise((_, reject) => ((asking = true), (drop = reject))), close: () => drop(new Error('The model was closed.')) });
      await until(live, () => asking);
      await live.fly(null);
      const from = frames.length;
      await until(live, () => frames.length > from + 5);
      expect(live.running).toBe(true);
    } finally {
      live.stop();
    }
  }, 60_000);
});

describe.skipIf(!runtime.state().installed)('a policy played in the physics', () => {
  it('holds the robot on its feet when it is told nothing', async () => {
    const run = await player.simulate('sweep', { seconds: 2 });
    expect(run).toMatchObject({ model: 'sweep', rate_Hz: 50, calls: 100, fell: false, command: { forward_m_s: 0, left_m_s: 0, turn_rad_s: 0 } });
    expect(run.seconds).toBeCloseTo(2, 1);
    expect(Math.abs(run.turned_deg)).toBeLessThan(2);
    expect(Math.hypot(run.forward_mm, run.left_mm)).toBeLessThan(10);
    expect(run.tilt_max_deg).toBeLessThan(5);
    expect(run.path[0]).toEqual([0, 0]);
    expect(run.path.length).toBe(21); // ten points a second, and where it started
    expect(player.of('sweep')).toMatchObject({ running: false, result: { at: run.at } });
  }, 120_000);

  it('moves the servos where the policy sends them: every hip swept one way turns the body the other', async () => {
    const still = await player.simulate('sweep', { seconds: 2 });
    const swept = await player.simulate('sweep', { seconds: 2, forward_m_s: 1 });
    expect(swept.command.forward_m_s).toBe(1);
    expect(Math.abs(swept.turned_deg)).toBeGreaterThan(10);
    expect(Math.abs(swept.turned_deg)).toBeGreaterThan(5 * Math.abs(still.turned_deg));
    expect(Math.abs(swept.speed.turn_rad_s)).toBeGreaterThan(0.08);
    // Told the other way, it turns the other way.
    const back = await player.simulate('sweep', { seconds: 2, forward_m_s: -1 });
    expect(Math.sign(back.turned_deg)).toBe(-Math.sign(swept.turned_deg));
    expect(swept.call_ms).toBeGreaterThan(0);
  }, 120_000);

  it('drives the robot of control mode by itself, told by the window', async () => {
    const live = new DriveService(store, localDrive, shapes);
    let now: DriveFrame | null = null;
    live.on('frame', (frame: DriveFrame) => (now = frame));
    await live.start();
    try {
      await expect(player.fly(live, 'bare', {})).rejects.toThrow(/has no wiring/);
      expect(() => player.steer({})).toThrow(/No policy is driving/);
      expect(await player.fly(live, 'sweep', { forward_m_s: 1 })).toMatchObject({ model: 'sweep', rate_Hz: 50, command: { forward_m_s: 1, left_m_s: 0, turn_rad_s: 0 } });
      // The hips are swept, so the body turns — the policy moves the servos, not the window (whose targets say "stand").
      await until(live, () => !!now && Math.abs(yawDeg(now.quaternion)) > 8);
      const way = Math.sign(yawDeg(now!.quaternion));
      // Told the other way, it turns back past where it started.
      expect(player.steer({ forward_m_s: -1 })).toEqual({ forward_m_s: -1, left_m_s: 0, turn_rad_s: 0 });
      await until(live, () => Math.sign(yawDeg(now!.quaternion)) === -way && Math.abs(yawDeg(now!.quaternion)) > 4);
      expect(now!.fell).toBe(false);
      await player.release(live);
      expect(() => player.steer({})).toThrow(/No policy is driving/);
    } finally {
      live.stop();
    }
  }, 120_000);

  it('is played by an agent, which reads what it did with its units', async () => {
    const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
    const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
    registerAiTools(tool, { store, approvals: { require: async () => undefined } } as unknown as McpContext, models, undefined, (cmd: Command) => store.dispatch(cmd, 'mcp'), new ModelTrials(store, models, new Jobs(), [runtime]), player);
    const answer = (await handlers.get('simulate_policy')!({ id: 'sweep', seconds: 1 })) as Record<string, unknown>;
    expect(answer).toMatchObject({ model: 'sweep', told: 'standing still', fell: false, calls: expect.stringMatching(/^50 calls of the policy at 50 a second/), note: expect.stringMatching(/not a proof/) });
    expect(answer.path_mm).toHaveLength(11);
    expect(handlers.get('get_ai_runtime')!({ id: 'sweep' })).toMatchObject({ playing: false, played: { told: 'standing still' } });
    await expect(handlers.get('simulate_policy')!({ id: 'bare' })).rejects.toThrow(/has no wiring/);
  }, 120_000);
});
