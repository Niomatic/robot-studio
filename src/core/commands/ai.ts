import { AI_MODEL_ID, AI_MODEL_ID_RULE, MAX_AI_BYTES, MAX_AI_MODELS, aiModelOf, bytesText, canRunModels, modelBytes, modelFolder, normalizeAiModel, originText, parametersText } from '../ai/models';
import { MAX_RUNS, checkedRun, type TrainingRun } from '../ai/training';
import { MAX_TASKS, checkedTask, type LearningTask } from '../ai/tasks';
import { triedHereText, type TrialSummary } from '../ai/trial';
import type { AiFormat, AiModel, AiModelFile, AiTask, ModelNeeds, ModelOrigin, TensorSpec } from '../ai/types';
import { wiredJoints, type PolicyWiring } from '../ai/wiring';
import type { ModuleLookup, Project } from '../types';

/** What was read from a model's file: given whole, it takes the place of what was read before. */
export interface ModelReading {
  inputs?: TensorSpec[];
  outputs?: TensorSpec[];
  parameters?: number;
  precision?: string;
  producer?: string;
  opset?: number;
  missing?: string[];
}

export type AiCommand =
  | {
      type: 'ai.model.set';
      id: string;
      name?: string;
      task?: AiTask;
      description?: string | null;
      license?: string | null;
      origin?: ModelOrigin;
      /** Its files as they are on disk: set by the server, which wrote them (server/ai/ModelService). */
      files?: AiModelFile[];
      main?: string;
      format?: AiFormat;
      reading?: ModelReading | null;
      /** What the description beside the model's file says of its inputs and outputs: set by the server, which read it. */
      wiring?: PolicyWiring | null;
      architecture?: string | null;
      /** The computer it runs on, by id or name; null takes it off. */
      runsOn?: string | null;
      needs?: ModelNeeds | null;
      /** What running it here measured: set by the server, which ran it (server/ai/runtime). */
      trial?: TrialSummary | null;
      notes?: string | null;
      addedAt?: string;
    }
  | { type: 'ai.model.remove'; id: string }
  /** A training run as it stands (package AI4): written whole by the server, which runs it (server/training). */
  | { type: 'ai.run.set'; run: TrainingRun }
  | { type: 'ai.run.remove'; id: string }
  /** A learning task's record (package AI5): written whole by the server, which writes its files (server/training/TaskService). */
  | { type: 'ai.task.set'; task: LearningTask }
  | { type: 'ai.task.remove'; id: string };

type Result = Record<string, unknown>;

const READ: (keyof ModelReading)[] = ['inputs', 'outputs', 'parameters', 'precision', 'producer', 'opset', 'missing'];

export const aiModelSummary = (p: Project, m: AiModel): Result => ({
  id: m.id,
  name: m.name,
  task: m.task,
  format: m.format,
  folder: modelFolder(m.id),
  file: m.main,
  size: bytesText(modelBytes(m)),
  ...(m.parameters !== undefined ? { parameters: parametersText(m.parameters) } : {}),
  from: originText(m.origin),
  ...(m.runsOn ? { runsOn: m.runsOn, runsOnName: p.parts.find((part) => part.id === m.runsOn)?.name } : {}),
  ...(m.destination ? { destination: m.destination } : {}),
  ...(m.wiring ? { wiring: `${m.wiring.writer ?? m.wiring.source}: ${wiredJoints(m.wiring).length} joints, ${m.wiring.rate_Hz} calls a second` } : {}),
  ...(m.trial ? { triedHere: triedHereText(m) } : {}),
});

function set(p: Project, cmd: Extract<AiCommand, { type: 'ai.model.set' }>, lookup: ModuleLookup): Result {
  if (typeof cmd.id !== 'string' || !AI_MODEL_ID.test(cmd.id)) throw new Error(AI_MODEL_ID_RULE);
  const all = (p.aiModels ??= []);
  const existing = all.find((m) => m.id === cmd.id);
  if (!existing && all.length >= MAX_AI_MODELS) throw new Error(`A robot holds at most ${MAX_AI_MODELS} AI models.`);
  const next: Record<string, unknown> = existing ? { ...existing } : { id: cmd.id, task: 'other' };

  for (const key of ['name', 'task', 'origin', 'files', 'main', 'format', 'addedAt'] as const) if (cmd[key] !== undefined) next[key] = cmd[key];
  for (const key of ['description', 'license', 'architecture', 'wiring', 'needs', 'trial', 'notes'] as const) {
    if (cmd[key] === null) delete next[key];
    else if (cmd[key] !== undefined) next[key] = cmd[key];
  }
  if (cmd.reading !== undefined) {
    for (const key of READ) delete next[key];
    if (cmd.reading) for (const key of READ) if (cmd.reading[key] !== undefined) next[key] = cmd.reading[key];
  }
  if (cmd.runsOn === null) delete next.runsOn;
  else if (cmd.runsOn !== undefined) {
    const part = p.parts.find((x) => x.id === cmd.runsOn) ?? p.parts.find((x) => x.name === cmd.runsOn);
    if (!part) throw new Error(`Part "${cmd.runsOn}" does not exist: a model runs on a computer of this robot.`);
    if (!canRunModels(lookup(part.moduleId))) throw new Error(`${part.id} (${part.name}) cannot run a model: it is neither a programmed board nor a computer. Put the model on a controller or an AI computer of the robot.`);
    next.runsOn = part.id;
  }

  const model = normalizeAiModel(next);
  if (all.some((m) => m.id !== model.id && m.name.toLowerCase() === model.name.toLowerCase())) throw new Error(`Another model is already called "${model.name}".`);
  const total = all.reduce((sum, m) => sum + (m.id === model.id ? 0 : modelBytes(m)), modelBytes(model));
  if (total > MAX_AI_BYTES) throw new Error(`The models of a project together are at most ${bytesText(MAX_AI_BYTES)} (a project is exported as one file); with ${model.name} they would be ${bytesText(total)}.`);
  if (existing) all[all.indexOf(existing)] = model;
  else all.push(model);
  return aiModelSummary(p, model);
}

function remove(p: Project, cmd: Extract<AiCommand, { type: 'ai.model.remove' }>): Result {
  const model = aiModelOf(p, cmd.id);
  p.aiModels = (p.aiModels ?? []).filter((m) => m !== model);
  if (!p.aiModels.length) delete p.aiModels;
  // A run that made it still says what it was; it no longer names a model that is gone.
  if (p.aiRuns?.some((run) => run.model === model.id)) p.aiRuns = p.aiRuns.map((run) => (run.model === model.id ? (({ model: _gone, ...rest }) => rest)(run) : run));
  return { removed: model.id, name: model.name, files: model.files.length };
}

function setRun(p: Project, cmd: Extract<AiCommand, { type: 'ai.run.set' }>): Result {
  const run = checkedRun(cmd.run);
  if (run.model && !p.aiModels?.some((m) => m.id === run.model)) throw new Error(`The run ${run.id} names the model "${run.model}", which the project does not have.`);
  const runs = p.aiRuns ?? [];
  const known = runs.some((r) => r.id === run.id);
  if (!known && runs.length >= MAX_RUNS) throw new Error(`A project keeps ${MAX_RUNS} training runs: remove one first.`);
  p.aiRuns = known ? runs.map((r) => (r.id === run.id ? run : r)) : [...runs, run];
  return { run: run.id, status: run.status };
}

function removeRun(p: Project, cmd: Extract<AiCommand, { type: 'ai.run.remove' }>): Result {
  const run = p.aiRuns?.find((r) => r.id === cmd.id);
  if (!run) throw new Error(`There is no training run "${cmd.id}".`);
  p.aiRuns = p.aiRuns!.filter((r) => r !== run);
  if (!p.aiRuns.length) delete p.aiRuns;
  return { removed: run.id, name: run.name };
}

function setTask(p: Project, cmd: Extract<AiCommand, { type: 'ai.task.set' }>): Result {
  const task = checkedTask(cmd.task);
  const tasks = p.aiTasks ?? [];
  const known = tasks.some((t) => t.id === task.id);
  if (!known && tasks.length >= MAX_TASKS) throw new Error(`A project keeps ${MAX_TASKS} learning tasks: remove one first.`);
  if (tasks.some((t) => t.id !== task.id && t.name.toLowerCase() === task.name.toLowerCase())) throw new Error(`Another learning task is already called "${task.name}".`);
  p.aiTasks = known ? tasks.map((t) => (t.id === task.id ? task : t)) : [...tasks, task];
  return { task: task.id, files: task.files.length };
}

function removeTask(p: Project, cmd: Extract<AiCommand, { type: 'ai.task.remove' }>): Result {
  const task = p.aiTasks?.find((t) => t.id === cmd.id);
  if (!task) throw new Error(`There is no learning task "${cmd.id}".`);
  p.aiTasks = p.aiTasks!.filter((t) => t !== task);
  if (!p.aiTasks.length) delete p.aiTasks;
  return { removed: task.id, name: task.name };
}

/**
 * A run is a record of something that happened on a computer, and a task's record follows files written beside it: no
 * step of anybody's Undo (ProjectStore.dispatch) — an Undo would leave the record and its files apart.
 */
export const isRunCommand = (cmd: { type: string }): boolean => cmd.type === 'ai.run.set' || cmd.type === 'ai.run.remove' || cmd.type === 'ai.task.set' || cmd.type === 'ai.task.remove';

export function applyAiCommand(p: Project, cmd: AiCommand, lookup: ModuleLookup): Result {
  if (cmd.type === 'ai.run.set') return setRun(p, cmd);
  if (cmd.type === 'ai.run.remove') return removeRun(p, cmd);
  if (cmd.type === 'ai.task.set') return setTask(p, cmd);
  if (cmd.type === 'ai.task.remove') return removeTask(p, cmd);
  return cmd.type === 'ai.model.set' ? set(p, cmd, lookup) : remove(p, cmd);
}
