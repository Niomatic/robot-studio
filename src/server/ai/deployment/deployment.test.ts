import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_AI_DESTINATION_ID } from '@core/ai/destinations';
import { STATUS_LIGHT_FILE, STATUS_LIGHT_SHA256, statusLightPixels } from '@core/ai/statusLight';
import { Jobs } from '../../jobs/Jobs';
import { ProjectStore } from '../../store';
import { ModelService } from '../ModelService';
import type { InferenceRuntime, InferenceSession } from '../runtime/InferenceRuntime';
import { ModelTrials } from '../runtime/ModelTrials';
import { OnnxRuntime } from '../runtime/OnnxRuntime';
import { StatusLightExample } from '../StatusLightExample';
import { AiDeploymentService } from './DeploymentService';
import { aiLanInterfaces, StatusLightLan } from './StatusLightLan';

const native = new OnnxRuntime(join(process.cwd(), 'runtimes'));
const local = LOCAL_AI_DESTINATION_ID;
const lanHost = aiLanInterfaces()[0]?.address;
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

it.skipIf(!lanHost || !native.state().installed)('serves the exact release behind LAN authentication and retires its endpoint on project change', async () => {
  const { id, store, service } = await fixture();
  const reservation = createServer();
  await new Promise<void>((resolve, reject) => reservation.once('error', reject).listen(0, lanHost, resolve));
  const port = (reservation.address() as { port: number }).port;
  const destination = { id: 'workshop-lan', name: 'Workshop LAN', kind: 'workstation', access: 'lan', address: lanHost, port } as const;
  store.dispatch({ type: 'ai.destination.set', destination }, 'test');
  try {
    await expect(service.deploy(id, destination.id)).rejects.toThrow(/already in use/i);
    expect(service.state(id, destination.id)).not.toHaveProperty('endpoint');
  } finally {
    await new Promise<void>((resolve, reject) => reservation.close((error) => error ? reject(error) : resolve()));
  }
  const state = await service.deploy(id, destination.id);
  expect(state).toMatchObject({ status: 'serving', endpoint: `http://${lanHost}:${port}/v1/status-light`, requests: { succeeded: 0, failed: 0 } });
  const { token } = service.credentials(id, destination.id);
  expect(JSON.stringify(state)).not.toContain(token);
  expect(JSON.stringify(store.project)).not.toContain(token);
  const send = (body: Uint8Array, bearer?: string) => fetch(state.endpoint!, {
    method: 'POST', body: new Uint8Array(body), signal: AbortSignal.timeout(5000),
    headers: { 'Content-Type': 'application/octet-stream', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
  });
  expect((await send(statusLightPixels('amber'))).status).toBe(401);
  expect((await send(new Uint8Array(16), token)).status).toBe(400);
  expect(await service.test(id, destination.id, 'green')).toMatchObject({ transport: 'http', label: 'Green', sha256: STATUS_LIGHT_SHA256 });
  vi.spyOn(StatusLightLan.prototype, 'probe').mockRejectedValueOnce(new Error('temporary connection reset'));
  service.monitor(id, destination.id, true);
  const response = await send(statusLightPixels('amber'), token);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ label: 'Amber', version: state.release?.version });
  await expect.poll(() => service.state(id, destination.id).samples.some(({ source, latencyMs }) => source === 'probe' && latencyMs !== undefined),
    { timeout: 3500 }).toBe(true);
  expect(service.state(id, destination.id)).toMatchObject({
    status: 'serving',
    requests: { succeeded: 1, failed: 1 },
    samples: expect.arrayContaining([
      expect.objectContaining({ source: 'api' }),
      expect.objectContaining({ source: 'probe', error: expect.stringContaining('temporary connection reset') }),
    ]),
  });
  const projectPath = store.filePath;
  store.newProject('Other robot', 'test');
  await expect(send(statusLightPixels('amber'), token)).rejects.toThrow();
  store.openFile(projectPath, 'test');
  expect(service.state(id, destination.id)).toMatchObject({ status: 'stopped' });
  await service.deploy(id, destination.id);
  expect(service.credentials(id, destination.id).token).not.toBe(token);
  expect((await send(statusLightPixels('amber'), token)).status).toBe(401);
});
