import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_AI_DESTINATION_ID } from '@core/ai/destinations';
import { STATUS_LIGHT_FILE, STATUS_LIGHT_SHA256 } from '@core/ai/statusLight';
import { Jobs } from '../../jobs/Jobs';
import { ProjectStore } from '../../store';
import { ModelService } from '../ModelService';
import type { InferenceRuntime, InferenceSession } from '../runtime/InferenceRuntime';
import { ModelTrials } from '../runtime/ModelTrials';
import { OnnxRuntime } from '../runtime/OnnxRuntime';
import { StatusLightExample } from '../StatusLightExample';
import { AiDeploymentService } from './DeploymentService';

const native = new OnnxRuntime(join(process.cwd(), 'runtimes'));
const local = LOCAL_AI_DESTINATION_ID;
const releases: { service: AiDeploymentService; detach?: () => void }[] = [];
const scratch: { dir: string; store: ProjectStore }[] = [];

async function fixture(runtime: InferenceRuntime = native) {
  const dir = mkdtempSync(join(tmpdir(), 'robot-studio-deployment-'));
  const store = new ProjectStore(dir);
  scratch.push({ dir, store });
  store.newProject('Deployment example', 'test');
  const models = new ModelService(store);
  const example = new StatusLightExample(store, models, new ModelTrials(store, models, new Jobs(), [runtime]));
  const added = await example.add('test');
  const id = String(added.id);
  const service = new AiDeploymentService(store, models, runtime);
  store.on('project', service.projectChanged);
  releases.push({ service, detach: () => store.off('project', service.projectChanged) });
  return { id, dir, store, models, service };
}

function runtimeStub(open: InferenceRuntime['open']): InferenceRuntime {
  const state = { id: 'onnxruntime', name: 'ONNX Runtime', provider: 'CPU', formats: ['onnx'] as const, installed: true };
  return { ...state, formats: ['onnx'], state: () => ({ ...state, formats: ['onnx'] }), open,
    run: async () => { throw new Error('A deployment must use a warm process.'); } };
}

function sessionStub() {
  let alive = true;
  const session: InferenceSession = {
    inputs: [{ name: 'image', dtype: 'float32', shape: [1, 3, 32, 32] }],
    outputs: ['scores'],
    close: vi.fn(() => { alive = false; }),
    alive: () => alive,
    run: vi.fn(async ({ image }) => {
      const pixel = 17 * 32 + 17;
      const green = image![1024 + pixel]! > image![pixel]!;
      return { scores: green ? [.95, .05] : [.04, .96] };
    }),
  };
  return session;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const { service, detach } of releases.splice(0)) {
    detach?.();
    service.close();
  }
  for (const { dir, store } of scratch.splice(0)) {
    store.flush();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('managed local model deployment', () => {
  it.skipIf(!native.state().installed)('stages verified bytes, serves both samples on one real runtime, and reopens a previous receipt as stopped', async () => {
    const { id, dir, store, models, service } = await fixture();
    const open = vi.spyOn(native, 'open');
    expect(service.state(id, local).status).toBe('idle');
    const deployment = service.deploy(id, local);
    const repeated = service.deploy(id, local);
    expect(service.state(id, local).status).toBe('deploying');
    const [first, same] = await Promise.all([deployment, repeated]);
    expect(first).toMatchObject({ status: 'serving', monitoring: false, release: { sha256: STATUS_LIGHT_SHA256 } });
    expect(same.release).toEqual(first.release);
    expect(open).toHaveBeenCalledTimes(1);
    const artifacts = join(dir, 'ai-deployments');
    const scope = readdirSync(artifacts)[0]!;
    const staged = join(artifacts, scope, id, local, 'artifacts', STATUS_LIGHT_SHA256 + '.onnx');
    expect(staged).not.toBe(join(models.dir(id), STATUS_LIGHT_FILE));
    expect(open.mock.calls[0]?.[0]).toBe(staged);
    expect(createHash('sha256').update(readFileSync(staged)).digest('hex')).toBe(STATUS_LIGHT_SHA256);
    expect(await service.test(id, local, 'green')).toMatchObject({ label: 'Green', version: first.release?.version });
    expect(await service.test(id, local, 'amber')).toMatchObject({ label: 'Amber', sha256: STATUS_LIGHT_SHA256 });
    expect(open).toHaveBeenCalledTimes(1);

    expect(service.monitor(id, local, true).monitoring).toBe(true);
    await expect.poll(() => service.state(id, local).samples.length).toBeGreaterThan(0);
    const bounded = service.monitor(id, local, false).samples;
    expect(bounded[0]?.latencyMs).toBeGreaterThan(0);
    expect(service.state(id, local).samples).toEqual(bounded);
    const stopped = service.stop(id, local);
    expect(stopped).toMatchObject({ status: 'stopped', monitoring: false, release: { version: first.release?.version } });
    await expect(service.test(id, local, 'green')).rejects.toThrow(/deploy the model/i);
    store.flush();
    service.close();
    const restartedStore = new ProjectStore(dir);
    const restarted = new AiDeploymentService(restartedStore, new ModelService(restartedStore), native);
    releases.push({ service: restarted });
    expect(restarted.state(id, local)).toMatchObject({ status: 'stopped', release: stopped.release, samples: [] });
  });

  it('leaves the running copy and prior receipt intact if preparation or verification of an update fails', async () => {
    const previous = sessionStub();
    const broken = { ...sessionStub(), run: async () => ({ scores: [1, 0] }) };
    const open = vi.fn<InferenceRuntime['open']>().mockResolvedValueOnce(previous).mockResolvedValueOnce(broken);
    const { id, models, service } = await fixture(runtimeStub(open));
    const { release } = await service.deploy(id, local);
    await expect(service.deploy(id, local)).rejects.toThrow(/returned Green for the bundled amber/);
    expect(broken.close).toHaveBeenCalledOnce();
    expect(previous.close).not.toHaveBeenCalled();
    expect(service.state(id, local)).toMatchObject({ status: 'serving', release });
    const original = join(models.dir(id), STATUS_LIGHT_FILE);
    writeFileSync(original, 'changed source');
    await expect(service.deploy(id, local)).rejects.toThrow(/checksum/);
    expect(open).toHaveBeenCalledTimes(2);
    expect(await service.test(id, local, 'amber')).toMatchObject({ label: 'Amber' });
    expect(readFileSync(original, 'utf8')).toBe('changed source');
  });

  it('cancels an opening process immediately on project replacement and leaves no serving receipt', async () => {
    const open = vi.fn<InferenceRuntime['open']>((_file, opts) => new Promise((_resolve, reject) => {
      opts?.signal?.addEventListener('abort', () => reject(new Error('Opening stopped')), { once: true });
    }));
    const { id, store, service } = await fixture(runtimeStub(open));
    const firstProject = store.filePath;
    const deployment = service.deploy(id, local);
    expect(service.state(id, local).status).toBe('deploying');
    const result = expect(deployment).rejects.toThrow(/opening stopped/i);
    store.newProject('Another robot', 'test');
    await result;
    expect(open.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    store.openFile(firstProject, 'test');
    expect(service.state(id, local)).toMatchObject({ status: 'idle', monitoring: false });
    expect(service.state(id, local).release).toBeUndefined();
  });

  it('uses target declarations as data and retires a release when its runnable destination changes', async () => {
    const session = sessionStub();
    const open = vi.fn<InferenceRuntime['open']>().mockResolvedValue(session);
    const { id, store, service } = await fixture(runtimeStub(open));
    const destination = { id: 'bench-cpu', name: 'Bench CPU', kind: 'workstation', access: 'local' } as const;
    store.dispatch({ type: 'ai.destination.set', destination }, 'test');
    await service.deploy(id, destination.id);
    expect(service.state(id, destination.id).status).toBe('serving');
    store.dispatch({ type: 'ai.destination.set', destination: { ...destination, kind: 'api', access: 'declared', address: 'https://example.invalid/infer' } }, 'test');
    expect(session.close).toHaveBeenCalledOnce();
    expect(service.state(id, destination.id)).toMatchObject({ status: 'stopped', problem: expect.stringContaining('destination changed') });
    await expect(service.deploy(id, destination.id)).rejects.toThrow(/local ONNX workstation/);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('keeps a bounded sample history; stopping capture and losing the runtime cannot manufacture live health', async () => {
    const session = sessionStub();
    const { id, service } = await fixture(runtimeStub(async () => session));
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await service.deploy(id, local);
    service.monitor(id, local, true);
    await vi.advanceTimersByTimeAsync(75_000);
    const sampled = service.monitor(id, local, false);
    expect(sampled.samples).toHaveLength(40);
    expect(new Date(sampled.samples[0]!.at).valueOf()).toBeGreaterThan(new Date(sampled.samples[39]!.at).valueOf());
    await vi.advanceTimersByTimeAsync(10_000);
    expect(service.state(id, local).samples).toEqual(sampled.samples);
    service.monitor(id, local, true);
    session.close();
    const failed = service.state(id, local);
    expect(failed).toMatchObject({ status: 'unreachable', monitoring: false, problem: expect.stringContaining('exited') });
    expect(failed.samples[0]?.error).toContain('exited');
    expect(failed.release?.sha256).toBe(STATUS_LIGHT_SHA256);
  });
});
