import { AI_FORMAT_INFO, AI_TASKS, bytesText, modelBytes, modelNeed, modelNeeds } from '@core/ai/models';
import type { AiModel, AiTask } from '@core/ai/types';
import { generatedNames } from '@core/codegen';
import { computeBudget } from '@core/computeBudget';
import type { ModuleLookup, PartInstance, Project } from '@core/types';

/**
 * The AI place as the window needs it worked out (brief 220), pure: the models by what they are for, what is wrong
 * with each, and where each stands on its way from a file to something the robot's code uses.
 */

export interface ModelFinding {
  severity: 'error' | 'warning' | 'info';
  message: string;
}

/** The models grouped by task, in the order of the tasks; a task with none is left out. */
export function modelGroups(models: readonly AiModel[]): { task: AiTask; models: AiModel[] }[] {
  return AI_TASKS.map((task) => ({ task, models: models.filter((m) => m.task === task) })).filter((g) => g.models.length);
}

/** What is wrong with each model: files the disk does not have, weights kept in a file it lacks, a computer too small for it. */
export function modelFindings(project: Project, lookup: ModuleLookup, missingOnDisk: Record<string, string[]> = {}): Map<string, ModelFinding[]> {
  const out = new Map<string, ModelFinding[]>();
  const add = (id: string, finding: ModelFinding) => out.set(id, [...(out.get(id) ?? []), finding]);
  const models = project.aiModels ?? [];
  for (const model of models) {
    const gone = missingOnDisk[model.id];
    if (gone?.length) add(model.id, { severity: 'error', message: `${gone.length === model.files.length ? 'Its files are' : `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'}`} not on this computer: the project was moved without ${gone.length === 1 && gone.length !== model.files.length ? 'it' : 'them'}.` });
    if (model.missing?.length) add(model.id, { severity: 'warning', message: `Its weights are in ${model.missing.join(', ')}, which ${model.missing.length === 1 ? 'is' : 'are'} not among its files: add ${model.missing.length === 1 ? 'that file' : 'those files'} before it can be loaded.` });
  }
  if (models.some((m) => m.runsOn)) {
    const { issues } = computeBudget(project, lookup, modelNeeds(project));
    for (const model of models) {
      if (!model.runsOn) continue;
      const what = `${modelNeed(model).what}: `;
      for (const issue of issues) if (issue.computer === model.runsOn && issue.message.startsWith(what)) add(model.id, { severity: issue.severity, message: issue.message.slice(what.length).replace(/^./, (c) => c.toUpperCase()) });
    }
  }
  return out;
}

export const worst = (findings: ModelFinding[] | undefined): 'error' | 'warning' | null => (findings?.some((f) => f.severity === 'error') ? 'error' : findings?.some((f) => f.severity === 'warning') ? 'warning' : null);

/** A model in a line of a list: "ONNX · 52 kB · on Vision computer". */
export function modelLine(model: AiModel, host: PartInstance | undefined): string {
  return `${AI_FORMAT_INFO[model.format].label} · ${bytesText(modelBytes(model))} · ${host ? `on ${host.name}` : 'not on the robot yet'}`;
}

export type StageId = 'source' | 'computer' | 'code';
export interface Stage {
  id: StageId;
  label: string;
  /** Where it stands, in a few words. */
  says: string;
  state: 'done' | 'todo' | 'wrong';
}

/** A model's way into the robot: it is here, it is on a computer, that computer's code is given it. */
export function modelStages(project: Project, lookup: ModuleLookup, model: AiModel, findings: ModelFinding[] = []): Stage[] {
  const host = project.parts.find((p) => p.id === model.runsOn);
  const def = host && lookup(host.moduleId);
  const broken = findings.some((f) => f.severity === 'error');
  const file = def?.programmable ? generatedNames(def).find((g) => g.id === 'ai')?.path : undefined;
  return [
    { id: 'source', label: 'In the project', says: model.origin.kind === 'hub' ? 'From Hugging Face' : 'From this computer', state: 'done' },
    { id: 'computer', label: 'On a computer', says: host ? host.name : 'Choose where it runs', state: !host ? 'todo' : broken ? 'wrong' : 'done' },
    { id: 'code', label: 'Used by code', says: file ? file : host ? 'That part is not programmed here' : 'After it is on a computer', state: file ? 'done' : 'todo' },
  ];
}
