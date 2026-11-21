import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { supportsLocalDeployment, type DeploymentRelease, type DeploymentSample, type DeploymentState, type DeploymentTest } from '@core/ai/deployment';
import { aiDestinationOf, type AiDestination } from '@core/ai/destinations';
import { aiModelOf } from '@core/ai/models';
import { isStatusLightExample, STATUS_LIGHT_SAMPLES, STATUS_LIGHT_SHA256, statusLightInput, type StatusLightSample } from '@core/ai/statusLight';
import type { AiModel } from '@core/ai/types';
import type { ProjectStore } from '../../store';
import type { ModelService } from '../ModelService';
import type { InferenceRuntime, InferenceSession } from '../runtime/InferenceRuntime';
import { readRelease, saveRelease, stageArtifact, STATUS_LIGHT_VERSION } from './artifacts';

const HEALTH_INTERVAL_MS = 5000;
const SAMPLE_INTERVAL_MS = 1500;
const RESPONSE_TIMEOUT_MS = 10_000;
const MAX_SAMPLES = 40;
const LABEL = { green: 'Green', amber: 'Amber' } as const;
const FEEDS = { green: { image: statusLightInput('green') }, amber: { image: statusLightInput('amber') } };
const timestamp = () => new Date().toISOString();
const problemText = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 600);

interface ActiveRelease {
  session: InferenceSession;
  basis: string;
  running: number;
}

interface Attempt {
  abort: AbortController;
  basis: string;
  result?: Promise<DeploymentState>;
  session?: InferenceSession;
}

interface Slot {
  dir: string;
  modelId: string;
  destinationId: string;
  release?: DeploymentRelease;
  active?: ActiveRelease;
  pending?: Attempt;
  problem?: string;
  failed: boolean;
  monitoring: boolean;
  monitorRun: number;
  samples: DeploymentSample[];
  timer?: NodeJS.Timeout;
}

function basisFor(model: AiModel, target: AiDestination): string | undefined {
  if (!isStatusLightExample(model) || model.files.length !== 1 || !supportsLocalDeployment(target)) return;
  return JSON.stringify([model.main, target.runtime, target.platform, target.transport, [...(target.formats ?? [])].sort()]);
}

async function infer(session: InferenceSession, sample: StatusLightSample) {
  const start = performance.now();
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_done, fail) => {
    timer = setTimeout(() => fail(new Error('The deployed model did not answer in time.')), RESPONSE_TIMEOUT_MS);
  });
  try {
    const output = await Promise.race([session.run(FEEDS[sample]), deadline]);
    const latencyMs = performance.now() - start;
    const scores = output?.scores;
    const [green, amber] = Array.isArray(scores) ? scores : [];
    if (scores?.length !== 2 || !Number.isFinite(green) || !Number.isFinite(amber)
      || green! < 0 || amber! < 0 || Math.abs(green! + amber! - 1) > 0.001) {
      throw new Error('The deployed model did not give two valid colour scores.');
    }
    const label = green! >= amber! ? 'Green' : 'Amber';
    if (label !== LABEL[sample]) throw new Error(`The deployed model returned ${label} for the bundled ${sample} image.`);
    return { sample, label, scores: { green: green!, amber: amber! }, latencyMs, at: timestamp() } satisfies Omit<DeploymentTest, 'version' | 'sha256'>;
  } finally {
    clearTimeout(timer);
  }
}

/** One supervised process per active local release. Destination definitions never open a connection themselves. */
export class AiDeploymentService {
  private slots = new Map<string, Slot>();
  private projectKey: string;
  private closed = false;

  constructor(
    private readonly store: ProjectStore,
    private readonly models: ModelService,
    private readonly runtime: InferenceRuntime,
  ) {
    this.projectKey = this.scope();
  }

  private scope(): string {
    const folder = resolve(this.store.folderPath);
    return createHash('sha256').update(JSON.stringify([
      this.store.project.id, process.platform === 'win32' ? folder.toLowerCase() : folder,
    ])).digest('hex').slice(0, 32);
  }

  projectChanged = (): void => {
    if (this.closed) return;
    const scope = this.scope();
    if (scope !== this.projectKey) {
      for (const slot of this.slots.values()) this.retire(slot);
      this.slots.clear();
      this.projectKey = scope;
      return;
    }
    for (const slot of this.slots.values()) {
      const current = this.currentBasis(slot);
      if ((slot.pending && slot.pending.basis !== current) || (slot.active && slot.active.basis !== current)) {
        this.retire(slot);
        slot.problem = 'The model or destination changed. Review it before deploying again.';
      }
    }
  };

  private currentBasis(slot: Slot): string | undefined {
    const project = this.store.project;
    const model = project.aiModels?.find((item) => item.id === slot.modelId);
    if (!model) return;
    try { return basisFor(model, aiDestinationOf(project, slot.destinationId)); }
    catch { return undefined; }
  }

  private locate(ref: string, destinationId: string) {
    if (this.closed) throw new Error('The deployment service is closing.');
    this.projectChanged();
    const model = aiModelOf(this.store.project, ref);
    const target = aiDestinationOf(this.store.project, destinationId);
    const key = model.id + '/' + target.id;
    let slot = this.slots.get(key);
    if (!slot) {
      const dir = join(this.store.dataDir, 'ai-deployments', this.projectKey, model.id, target.id);
      slot = {
        dir, modelId: model.id, destinationId: target.id, release: readRelease(dir),
        failed: false, monitoring: false, monitorRun: 0, samples: [],
      };
      this.slots.set(key, slot);
    }
    return { slot, model, target };
  }

  private snapshot(slot: Slot): DeploymentState {
    if (slot.active?.session.alive?.() === false) this.lost(slot, 'The deployed ONNX Runtime process exited.');
    const status = slot.active ? 'serving' : slot.pending ? 'deploying'
      : slot.failed ? 'unreachable' : slot.release ? 'stopped' : 'idle';
    return {
      status, modelId: slot.modelId, destinationId: slot.destinationId,
      ...(slot.release ? { release: { ...slot.release } } : {}),
      monitoring: slot.monitoring, samples: slot.samples.map((sample) => ({ ...sample })),
      ...(slot.problem ? { problem: slot.problem } : {}),
    };
  }

  state(id: string, destinationId: string): DeploymentState {
    return this.snapshot(this.locate(id, destinationId).slot);
  }

  async deploy(id: string, destinationId: string): Promise<DeploymentState> {
    const { slot, model, target } = this.locate(id, destinationId);
    if (!supportsLocalDeployment(target)) throw new Error('This destination is defined in the project. Choose a local ONNX workstation to deploy here.');
    const basis = basisFor(model, target);
    if (!basis) throw new Error('Local deployment is available for the bundled Status light classifier.');
    if (slot.pending?.result) return slot.pending.result;
    const attempt: Attempt = { basis, abort: new AbortController() };
    const file = join(this.models.dir(model.id), ...model.main.split('/'));
    slot.pending = attempt;
    slot.problem = undefined;
    attempt.result = this.activate(slot, attempt, file);
    return attempt.result;
  }

  private async activate(slot: Slot, attempt: Attempt, source: string): Promise<DeploymentState> {
    try {
      const runtime = this.runtime.state();
      if (!runtime.installed) throw new Error(runtime.problem ?? 'ONNX Runtime is unavailable on this computer.');
      const file = stageArtifact(slot.dir, source);
      const session = await this.runtime.open(file, { signal: attempt.abort.signal });
      attempt.session = session;
      for (const sample of STATUS_LIGHT_SAMPLES) {
        if (slot.pending !== attempt) throw new Error('Deployment was stopped.');
        await infer(session, sample);
      }
      if (slot.pending !== attempt || this.currentBasis(slot) !== attempt.basis) {
        throw new Error('The project changed before the model was verified.');
      }
      const at = timestamp();
      const release: DeploymentRelease = {
        version: STATUS_LIGHT_VERSION, sha256: STATUS_LIGHT_SHA256, deployedAt: at, verifiedAt: at,
        runtime: `${this.runtime.name}${runtime.version ? ' ' + runtime.version : ''} · CPU`,
      };
      saveRelease(slot.dir, release);
      slot.active?.session.close();
      slot.active = { session, basis: attempt.basis, running: 0 };
      attempt.session = undefined;
      slot.release = release;
      slot.samples = [];
      slot.failed = false;
      slot.pending = undefined;
      this.schedule(slot);
      return this.snapshot(slot);
    } catch (error) {
      if (slot.pending === attempt) {
        slot.pending = undefined;
        slot.problem = problemText(error);
        slot.failed = !slot.active;
      }
      throw error;
    } finally {
      attempt.session?.close();
    }
  }

  private requireActive(slot: Slot): ActiveRelease {
    if (slot.active?.session.alive?.() === false) this.lost(slot, 'The deployed ONNX Runtime process exited.');
    if (!slot.active) throw new Error('Deploy the model on this destination before running a test or starting monitoring.');
    return slot.active;
  }

  async test(id: string, destinationId: string, sample: unknown): Promise<DeploymentTest> {
    if (sample !== 'green' && sample !== 'amber') throw new Error('Choose the green or amber light sample.');
    const { slot } = this.locate(id, destinationId);
    const active = this.requireActive(slot);
    const release = slot.release!;
    const answer = await this.measure(slot, active, sample);
    return { ...answer, version: release.version, sha256: release.sha256 };
  }

  monitor(id: string, destinationId: string, enabled: boolean): DeploymentState {
    const { slot } = this.locate(id, destinationId);
    if (typeof enabled !== 'boolean') throw new Error('Say whether monitoring should be enabled.');
    if (enabled) this.requireActive(slot);
    if (slot.monitoring !== enabled) {
      slot.monitoring = enabled;
      slot.monitorRun++;
      this.schedule(slot, enabled);
    }
    return this.snapshot(slot);
  }

  private schedule(slot: Slot, now = false): void {
    clearTimeout(slot.timer);
    slot.timer = undefined;
    const active = slot.active;
    if (!active) return;
    slot.timer = setTimeout(() => {
      slot.timer = undefined;
      void this.check(slot, active);
    }, now ? 0 : slot.monitoring ? SAMPLE_INTERVAL_MS : HEALTH_INTERVAL_MS);
    slot.timer.unref();
  }

  private async check(slot: Slot, active: ActiveRelease): Promise<void> {
    try {
      if (slot.active !== active || active.running) return;
      const run = slot.monitorRun;
      const capture = slot.monitoring;
      const result = await this.measure(slot, active, 'green');
      if (capture && slot.monitoring && run === slot.monitorRun) this.addSample(slot, { at: result.at, latencyMs: result.latencyMs });
    } catch {
      /* measure marked an active process unreachable. */
    } finally {
      if (slot.active === active && !slot.timer) this.schedule(slot);
    }
  }

  private async measure(slot: Slot, active: ActiveRelease, sample: StatusLightSample) {
    active.running++;
    try {
      const result = await infer(active.session, sample);
      if (slot.active !== active) throw new Error('The deployment changed while the model was running.');
      slot.release = { ...slot.release!, verifiedAt: result.at };
      return result;
    } catch (error) {
      if (slot.active === active) this.lost(slot, problemText(error));
      throw error;
    } finally {
      active.running--;
    }
  }

  private addSample(slot: Slot, sample: DeploymentSample): void {
    slot.samples.unshift(sample);
    if (slot.samples.length > MAX_SAMPLES) slot.samples.length = MAX_SAMPLES;
  }

  private endProcess(slot: Slot): void {
    clearTimeout(slot.timer);
    slot.timer = undefined;
    if (slot.active && slot.release) {
      try { saveRelease(slot.dir, slot.release); }
      catch { slot.problem ??= 'The last deployment check could not be saved on this computer.'; }
    }
    const active = slot.active;
    slot.active = undefined;
    slot.monitoring = false;
    slot.monitorRun++;
    active?.session.close();
  }

  private lost(slot: Slot, error: string): void {
    if (slot.monitoring) this.addSample(slot, { at: timestamp(), error });
    slot.problem = error;
    slot.failed = true;
    this.endProcess(slot);
  }

  private retire(slot: Slot): void {
    const pending = slot.pending;
    slot.pending = undefined;
    slot.failed = false;
    slot.problem = undefined;
    pending?.abort.abort();
    pending?.session?.close();
    if (pending) pending.session = undefined;
    this.endProcess(slot);
  }

  stop(id: string, destinationId: string): DeploymentState {
    const { slot } = this.locate(id, destinationId);
    this.retire(slot);
    return this.snapshot(slot);
  }

  close(): void {
    this.closed = true;
    for (const slot of this.slots.values()) this.retire(slot);
    this.slots.clear();
  }
}
