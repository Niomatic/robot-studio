import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { LINEAR_POLICY, linearPolicyOnnx, policyOnnx } from '@core/testing/onnx';
import { Jobs } from '../../jobs/Jobs';
import type { McpContext, ToolRegistrar } from '../../mcp';
import { registerAiTools } from '../../mcp/aiTools';
import { ProjectStore } from '../../store';
import { ModelService } from '../ModelService';
import { ModelTrials } from './ModelTrials';
import { OnnxRuntime } from './OnnxRuntime';

/**
 * Trying a model on this computer (package AI3), with the real ONNX Runtime of the runtimes/onnx folder: a policy
 * written by hand, byte for byte, is loaded and called by it, and what comes out is what its numbers say must.
 */

const runtime = new OnnxRuntime(join(process.cwd(), 'runtimes'));
const { inputs: IN, outputs: OUT, weight, bias } = LINEAR_POLICY;
/** What the policy must answer to an observation: actions = obs · W + B. */
const expected = (obs: number[]): number[] => Array.from({ length: OUT }, (_, j) => obs.reduce((sum, x, i) => sum + x * weight(i, j), bias(j)));

let dataDir: string;
let store: ProjectStore;
let models: ModelService;
let trials: ModelTrials;
const model = (id: string) => store.project.aiModels?.find((m) => m.id === id);

function safetensors(): Uint8Array {
  const header = new TextEncoder().encode(JSON.stringify({ 'w': { dtype: 'F32', shape: [4], data_offsets: [0, 16] } }));
  const file = new Uint8Array(8 + header.length + 16);
  new DataView(file.buffer).setBigUint64(0, BigInt(header.length), true);
  file.set(header, 8);
  return file;
}

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'robot-studio-trial-'));
  const work = join(dataDir, 'downloads');
  mkdirSync(work, { recursive: true });
  writeFileSync(join(work, 'walk.onnx'), linearPolicyOnnx());
  writeFileSync(join(work, 'broken.onnx'), policyOnnx());
  writeFileSync(join(work, 'weights.safetensors'), safetensors());
  store = new ProjectStore(dataDir);
  store.newProject('Trial Bot', 'test');
  models = new ModelService(store);
  trials = new ModelTrials(store, models, new Jobs(), [runtime]);
  await models.add({ name: 'Walk', task: 'policy', files: [{ from: join(work, 'walk.onnx') }] }, 'test');
  await models.add({ name: 'Broken', task: 'policy', files: [{ from: join(work, 'broken.onnx') }] }, 'test');
  await models.add({ name: 'Weights', task: 'other', files: [{ from: join(work, 'weights.safetensors') }] }, 'test');
});

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe('the runtimes of this computer', () => {
  it('says what a runtime is, and one that is not installed says what to do', () => {
    expect(trials.state().runtimes).toEqual([expect.objectContaining({ id: 'onnxruntime', name: 'ONNX Runtime', formats: ['onnx'] })]);
    const none = new OnnxRuntime(join(dataDir, 'nowhere'));
    expect(none.state()).toMatchObject({ installed: false, problem: expect.stringMatching(/not installed beside the app.*npm install/) });
    return expect(none.run('model.onnx', {})).rejects.toThrow(/not installed beside the app/);
  });

  it('refuses a model it has no runtime for, in words', async () => {
    await expect(trials.run('weights', {}, 'test')).rejects.toThrow(/Weights is safetensors.*cannot run here.*It runs ONNX/s);
    await expect(trials.run('nobody', {}, 'test')).rejects.toThrow(/no AI model "nobody"/);
    await expect(trials.run('walk', { runs: 0 }, 'test')).rejects.toThrow(/runs is a whole number/);
  });
});

describe.skipIf(!runtime.state().installed)('a model run by ONNX Runtime', () => {
  it('loads a policy, calls it and gives what its numbers say must come out', async () => {
    const before = store.project;
    const result = await trials.run('walk', { fill: 'ones', runs: 30 }, 'test');
    expect(result.runtime).toMatchObject({ id: 'onnxruntime', version: runtime.state().version, provider: 'cpu', threads: 1 });
    expect(result.inputs).toEqual([{ name: 'obs', dtype: 'float32', shape: [1, IN], fill: 'ones' }]);
    const [actions] = result.outputs;
    expect(actions).toMatchObject({ name: 'actions', dtype: 'float32', shape: [1, OUT], count: OUT, nonFinite: 0 });
    const want = expected(new Array<number>(IN).fill(1));
    expect(actions!.preview).toEqual(want);
    expect(actions!.min).toBe(Math.min(...want));
    expect(actions!.max).toBe(Math.max(...want));
    expect(result.runs).toBe(30);
    expect(result.load_ms).toBeGreaterThan(0);
    expect(result.min_ms).toBeLessThanOrEqual(result.median_ms);
    expect(result.median_ms).toBeLessThanOrEqual(result.max_ms);
    expect(result.memory.peak_MB).toBeGreaterThanOrEqual(result.memory.baseline_MB);
    expect(result.memory.model_MB).toBeGreaterThanOrEqual(0);

    // The measurement is kept with the model, on the file that was run — and is nobody's Undo step.
    const kept = model('walk')!;
    expect(kept.trial).toMatchObject({ runtime: `ONNX Runtime ${runtime.state().version} · CPU, 1 thread`, call_ms: result.median_ms, runs: 30, finite: true, sha256: kept.files[0]!.sha256 });
    expect(trials.of('walk')).toMatchObject({ current: true, running: false, result: { at: result.at } });
    expect(store.project).not.toBe(before);
    expect(store.undo('test', 'ai')).toBe(true); // takes back the last model that was brought in, not the measurement
    expect(model('weights')).toBeUndefined();
    expect(model('walk')?.trial?.runs).toBe(30);
    store.redo('test', 'ai');
  });

  it('agrees with what Robot Studio itself read from the file', async () => {
    const result = await trials.run('walk', {}, 'test');
    const read = model('walk')!;
    expect(result.inputs.map((i) => [i.name, i.dtype, i.shape.length])).toEqual(read.inputs!.map((i) => [i.name, i.dtype, i.shape.length]));
    expect(result.outputs.map((o) => [o.name, o.dtype, o.shape.length])).toEqual(read.outputs!.map((o) => [o.name, o.dtype, o.shape.length]));
    expect(result.inputs[0]!.fill).toBe('random');
    expect(result.runs).toBe(20);
  });

  it('feeds the numbers it is given, and a batch of the size asked for', async () => {
    const obs = Array.from({ length: IN }, (_, i) => (i % 5) / 4 - 0.5);
    const given = await trials.run('walk', { values: { obs }, runs: 1 }, 'test');
    expect(given.inputs[0]).toMatchObject({ fill: 'given', shape: [1, IN] });
    expect(given.outputs[0]!.preview).toEqual(expected(obs));

    const batch = await trials.run('walk', { fill: 'zeros', sizes: { batch: 3 }, runs: 1 }, 'test');
    expect(batch.inputs[0]!.shape).toEqual([3, IN]);
    expect(batch.outputs[0]).toMatchObject({ shape: [3, OUT], count: 3 * OUT });
    expect(batch.outputs[0]!.preview).toEqual(Array.from({ length: 32 }, (_, k) => bias(k % OUT))); // zeros in: the bias comes out, row after row

    const again = await trials.run('walk', { seed: 9, runs: 1 }, 'test');
    expect((await trials.run('walk', { seed: 9, runs: 1 }, 'test')).outputs[0]!.preview).toEqual(again.outputs[0]!.preview);
  });

  it('says what is wrong with the inputs, and with a file that is no model a runtime can run', async () => {
    await expect(trials.run('walk', { values: { obs: [1, 2, 3] } }, 'test')).rejects.toThrow(/Input "obs" takes 48 numbers \(1 × 48\); 3 were given/);
    await expect(trials.run('walk', { values: { vision: [1] } }, 'test')).rejects.toThrow(/has no input "vision". Its inputs: obs/);
    await expect(trials.run('walk', { sizes: { batch: 1 << 20 } }, 'test')).rejects.toThrow(/give smaller sizes/);
    const error = await trials.run('broken', {}, 'test').catch((e: Error) => e);
    expect(String(error)).toMatch(/invalid model/);
    expect(String(error)).not.toMatch(/\.cc:\d+/);
    expect(model('broken')?.trial).toBeUndefined();
  });

  it('stops when it is told to', async () => {
    const controller = new AbortController();
    const running = runtime.run(join(models.dir('walk'), 'walk.onnx'), { runs: 1000 }, { signal: controller.signal });
    controller.abort();
    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
  });

  describe('an agent trying a model (MCP)', () => {
    const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
    const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as any;

    beforeAll(() => {
      const tool: ToolRegistrar = (name, _options, handler) => { handlers.set(name, handler as (args: Record<string, unknown>) => unknown); };
      registerAiTools(tool, { store, approvals: { require: async () => undefined } } as unknown as McpContext, models, undefined, (cmd: Command) => store.dispatch(cmd, 'mcp'), trials);
    });

    it('is told what runs a model here', () => {
      expect(call('get_ai_runtime').runtimes).toEqual([expect.objectContaining({ id: 'onnxruntime', installed: true, formats: ['onnx'] })]);
    });

    it('runs a model on its own numbers and reads the answer with its units', async () => {
      const obs = new Array<number>(IN).fill(0.5);
      const answer = await call('run_ai_model', { id: 'Walk', values: { obs }, runs: 5 });
      expect(answer).toMatchObject({ model: 'Walk', ran: expect.stringMatching(/^ONNX Runtime .* CPU, 1 thread, on /), call: expect.stringMatching(/the median of 5 calls/), note: expect.stringMatching(/never on the robot's/) });
      expect(answer.outputs[0].preview).toEqual(expected(obs));
      expect(call('get_ai_runtime', { id: 'walk' })).toMatchObject({ running: false, result: { current: true, outputs: [expect.objectContaining({ name: 'actions' })] } });
      expect(call('get_ai_runtime', { id: 'broken' }).result).toBeNull();
      expect(call('list_ai_models').models.find((m: any) => m.id === 'walk').triedHere).toMatch(/a call · loads in .* \(ONNX Runtime/);
    });
  });
});
