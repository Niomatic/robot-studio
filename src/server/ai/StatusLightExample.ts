import { mkdtempSync, readFileSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiModelOf, projectModels } from '@core/ai/models';
import { isStatusLightExample, STATUS_LIGHT_EXAMPLE, STATUS_LIGHT_FILE, STATUS_LIGHT_NAME, STATUS_LIGHT_SAMPLES, statusLightInput, type StatusLightResult } from '@core/ai/statusLight';
import type { AiModel } from '@core/ai/types';
import { aiModelSummary } from '@core/commands/ai';
import type { ProjectStore } from '../store';
import type { ModelService } from './ModelService';
import type { ModelTrials } from './runtime/ModelTrials';
import { statusLightOnnx } from './statusLightOnnx';

/** The offline vision example uses the same project files and runtime as any imported ONNX model. */
export class StatusLightExample {
  private readonly onnx = statusLightOnnx();
  private readonly adding = new Map<string, Promise<Record<string, unknown>>>();

  constructor(private readonly store: ProjectStore, private readonly models: ModelService, private readonly trials: ModelTrials) {}

  async add(origin: string, name?: string): Promise<Record<string, unknown>> {
    if (name !== undefined && typeof name !== 'string') throw new Error('Give the example a model name.');
    const existing = projectModels(this.store.project).find((model) => isStatusLightExample(model) && this.hasBundledFile(model));
    if (existing) return { ...aiModelSummary(this.store.project, existing), folder: this.models.dir(existing.id), added: [] };

    const names = new Set(projectModels(this.store.project).map((model) => model.name.toLowerCase()));
    let title = name?.trim() || STATUS_LIGHT_NAME;
    if (title === STATUS_LIGHT_NAME) {
      for (let suffix = 2; names.has(title.toLowerCase()); suffix++) title = `${STATUS_LIGHT_NAME} ${suffix}`;
    }
    const project = this.store.folderPath;
    const pending = this.adding.get(project);
    if (pending) return pending;
    const work = this.install(origin, title);
    this.adding.set(project, work);
    try {
      return await work;
    } finally {
      this.adding.delete(project);
    }
  }

  private async install(origin: string, name: string): Promise<Record<string, unknown>> {
    const staging = mkdtempSync(join(this.store.dataDir, 'status-light-'));
    const file = join(staging, STATUS_LIGHT_FILE);
    try {
      writeFileSync(file, this.onnx);
      return await this.models.add({
        name, task: 'vision', files: [{ from: file }],
        description: 'Classifies the green and amber indicators in the two included synthetic images. The model compares red and green intensity at the centre of the image.',
      }, origin, { kind: 'example', example: STATUS_LIGHT_EXAMPLE });
    } finally {
      rmSync(file, { force: true });
      rmdirSync(staging);
    }
  }

  private hasBundledFile(model: AiModel): boolean {
    const file = join(this.models.dir(model.id), model.main);
    try {
      const stat = statSync(file);
      return stat.isFile() && stat.size === this.onnx.length && this.onnx.equals(readFileSync(file));
    } catch {
      return false;
    }
  }

  async run(id: string, sample: unknown, origin: string): Promise<StatusLightResult> {
    if (sample !== STATUS_LIGHT_SAMPLES[0] && sample !== STATUS_LIGHT_SAMPLES[1]) throw new Error('Choose the green or amber light sample.');
    const model = aiModelOf(this.store.project, id);
    if (!isStatusLightExample(model)) throw new Error('Choose the bundled Status light classifier to run these samples.');
    if (!this.hasBundledFile(model)) throw new Error('The Status light classifier file is missing or different from the bundled model. Add the example again.');

    const trial = await this.trials.run(model.id, { values: { image: statusLightInput(sample) }, runs: 1 }, origin);
    const output = trial.outputs.find((tensor) => tensor.name === 'scores');
    const [green, amber] = output?.preview ?? [];
    if (output?.count !== 2 || output.nonFinite || typeof green !== 'number' || typeof amber !== 'number') throw new Error('The Status light classifier did not return two finite class scores.');
    return { sample, label: green >= amber ? 'Green' : 'Amber', scores: { green, amber }, trial };
  }
}
