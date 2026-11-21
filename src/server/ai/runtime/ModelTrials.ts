import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AI_FORMAT_INFO, aiModelOf, projectModels } from '@core/ai/models';
import { normalizeTrialSpec, trialSummary, type RuntimeState, type TrialResult } from '@core/ai/trial';
import type { AiModel } from '@core/ai/types';
import type { Jobs } from '../../jobs/Jobs';
import type { ProjectStore } from '../../store';
import type { ModelService } from '../ModelService';
import type { InferenceRuntime } from './InferenceRuntime';

/** What is known of a model's trial: the last result of this session, whether its file is still that one, whether one runs now. */
export interface TrialState {
  result?: TrialResult;
  current: boolean;
  running: boolean;
}

/**
 * Trying the robot's models on this computer (package AI3): a model is run by the runtime of its format as a
 * background job, the whole result is kept until the app closes, and the measurement in a line is kept with the
 * model in the project — as no step of anybody's Undo: it is a measurement, not a design.
 */
export class ModelTrials {
  private last = new Map<string, TrialResult>();

  constructor(private readonly store: ProjectStore, private readonly models: ModelService, private readonly jobs: Jobs, private readonly runtimes: InferenceRuntime[]) {}

  state(): { runtimes: RuntimeState[] } {
    return { runtimes: this.runtimes.map((runtime) => runtime.state()) };
  }

  private fileOf(model: AiModel): string {
    return join(this.models.dir(model.id), ...model.main.split('/'));
  }

  private sha(model: AiModel): string | undefined {
    return model.files.find((f) => f.path === model.main)?.sha256;
  }

  of(ref: string): TrialState {
    const model = aiModelOf(this.store.project, ref);
    const key = this.fileOf(model);
    const result = this.last.get(key);
    return { ...(result ? { result } : {}), current: !!result && result.sha256 === this.sha(model), running: this.jobs.list.some((job) => job.key === `ai.trial:${model.id}`) };
  }

  async run(ref: string, rawSpec: unknown, origin: string): Promise<TrialResult> {
    const projectDir = this.store.folderPath;
    const model = aiModelOf(this.store.project, ref);
    const runtime = this.runtimes.find((r) => r.formats.includes(model.format));
    if (!runtime) {
      const runs = [...new Set(this.runtimes.flatMap((r) => r.formats))].map((f) => AI_FORMAT_INFO[f].label).join(', ');
      throw new Error(`${model.name} is ${AI_FORMAT_INFO[model.format].label}, which Robot Studio cannot run here. It runs ${runs || 'no format'}: bring the model in as that, or try it on the computer it is for.`);
    }
    const state = runtime.state();
    if (!state.installed) throw new Error(state.problem ?? `${runtime.name} is not installed.`);
    if (model.missing?.length) throw new Error(`${model.name} keeps its weights in ${model.missing.join(', ')}, which ${model.missing.length === 1 ? 'is' : 'are'} not among its files. Add ${model.missing.length === 1 ? 'it' : 'them'} first.`);
    const file = this.fileOf(model);
    if (!existsSync(file)) throw new Error(`${model.main} of ${model.name} is not on this computer.`);
    const spec = normalizeTrialSpec(rawSpec);
    const sha256 = this.sha(model);

    return this.jobs.run({ key: `ai.trial:${model.id}`, label: `Trying ${model.name}`, place: 'ai', cancellable: true }, async (job) => {
      const ran = await runtime
        .run(file, spec, {
          signal: job.signal,
          onProgress: (p) => job.progress(p.phase === 'run' && p.of ? (p.done ?? 0) / p.of : null, p.phase === 'load' ? 'Loading the model' : `Call ${p.done} of ${p.of}`),
        })
        .catch((error: Error) => {
          // The runtime names the file by its whole path on this computer: the model's own name for it says as much.
          if (error.name !== 'AbortError') error.message = error.message.split(file).join(model.main);
          throw error;
        });
      job.check();
      const result: TrialResult = { ...ran, at: new Date().toISOString(), ...(sha256 ? { sha256 } : {}) };
      this.last.set(file, result);
      // Kept with the model only while it is still the model that was run.
      const now = projectModels(this.store.project).find((m) => m.id === model.id);
      if (this.store.folderPath === projectDir && now && now.main === model.main && this.sha(now) === sha256) this.store.amend({ type: 'ai.model.set', id: model.id, trial: trialSummary(result) }, origin);
      return result;
    });
  }
}
