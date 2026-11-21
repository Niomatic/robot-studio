import type { ModuleLookup, Project } from '../types';
import { normalizeRecipe, trainerOf, type Recipe, type TaskKindSpec, type TrainerSpec } from './training';

/**
 * Learning tasks made from the robot (brief 220, package AI5). Pure: nothing is written or run here.
 *
 * A **learning task** is what a trainer trains on: for Isaac Lab, a task of an Isaac Lab project. Robot Studio does not
 * write it — the trainer's add-on does (principle 9), from a neutral description of the robot (core/ai/robotBrief.ts).
 * The record is project data (`Project.aiTasks`, ai/tasks.json); the task's code files are text files of the project in
 * `ai/tasks/<id>/`, named by the manifest so they travel with it; what is derived — the robot written for the trainer
 * (URDF, meshes, the trainer's own conversion) — is in `ai/tasks/<id>/robot/`, never listed, made again when it is
 * missing or the design changed.
 */

export const TASK_ID = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
export const MAX_TASKS = 32;
export const MAX_TASK_FILES = 64;
/** The most a task's file may hold, and all of them together: a task is code a person or an agent reads and edits. */
export const MAX_TASK_FILE_BYTES = 256 * 1024;
export const MAX_TASK_BYTES = 2 * 1024 * 1024;
/** The folder of a task in the project, and the derived robot inside it. */
export const taskFolder = (id: string): string => `ai/tasks/${id}`;
export const TASK_ROBOT = 'robot';
/** The kinds of file a task may hold: code and the words beside it. */
const TASK_TEXT = /\.(py|toml|ya?ml|json|md|txt|cfg|ini)$/i;

/** One file of a task: its path in the task's folder, and the SHA-256 of its text as the trainer wrote it ("" when it was written by hand). */
export interface TaskFile {
  path: string;
  generated: string;
}

export interface LearningTask {
  id: string;
  name: string;
  /** The trainer it is for, by id, and the kind of task its add-on wrote. */
  trainer: string;
  kind: string;
  options: Recipe;
  files: TaskFile[];
  /** Design hash, task compatibility hash (briefNames), robot name and generation date. */
  madeFrom: { hash: string; names: string; robot: string; at: string };
  /** The trainer's own name for it: Isaac Lab's gym id. */
  trainerName: string;
  /** What its add-on said of it, in words. */
  note?: string;
}

const words = (value: unknown, most: number): string => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, most) : '');

/** A path of a task's file, checked: relative, forward slashes, no step out, never into the derived robot, a kind of text. Throws in words. */
export function taskFilePath(raw: unknown): string {
  const path = typeof raw === 'string' ? raw.trim().replace(/\\/g, '/') : '';
  const parts = path.split('/');
  if (!path || path.length > 160 || path.startsWith('/') || /^[A-Za-z]:/.test(path) || parts.some((p) => !p || p === '.' || p === '..' || !/^[A-Za-z0-9_.-]+$/.test(p))) {
    throw new Error(`"${path}" is no file of a task: a path inside the task's folder, of letters, digits, "_", "-" and ".", with "/" between folders.`);
  }
  if (parts[0]!.toLowerCase() === TASK_ROBOT) throw new Error(`"${path}" is in the robot's folder, which Robot Studio writes from the design: change the robot, not its files.`);
  if (!TASK_TEXT.test(path)) throw new Error(`"${path}": a task holds code and text only (.py, .toml, .yaml, .json, .md, .txt, .cfg, .ini).`);
  return path;
}

/** One task as it is kept — or undefined when it cannot be read. */
function normalizeTask(raw: any): LearningTask | undefined {
  const [id, name, trainer, kind, trainerName] = [words(raw?.id, 40), words(raw?.name, 80), words(raw?.trainer, 24), words(raw?.kind, 32), words(raw?.trainerName, 120)];
  if (!TASK_ID.test(id) || !name || !trainer || !kind || !trainerName) return undefined;
  const options: Recipe = {};
  for (const [key, value] of Object.entries(raw.options && typeof raw.options === 'object' ? raw.options : {}).slice(0, 16)) {
    if (typeof value === 'number' && Number.isFinite(value)) options[key] = value;
    else if (words(value, 400)) options[key] = words(value, 400);
  }
  const seen = new Set<string>();
  const files = (Array.isArray(raw.files) ? raw.files : []).flatMap((f: any): TaskFile[] => {
    try {
      const path = taskFilePath(f?.path);
      if (seen.has(path.toLowerCase())) return [];
      seen.add(path.toLowerCase());
      return [{ path, generated: /^[0-9a-f]{64}$/.test(f.generated) ? f.generated : '' }];
    } catch {
      return [];
    }
  }).slice(0, MAX_TASK_FILES);
  const made = raw.madeFrom ?? {};
  if (!words(made.hash, 64) || !words(made.names, 64) || !words(made.at, 40)) return undefined;
  return {
    id,
    name,
    trainer,
    kind,
    options,
    files,
    madeFrom: { hash: words(made.hash, 64), names: words(made.names, 64), robot: words(made.robot, 80), at: words(made.at, 40) },
    trainerName,
    ...(words(raw.note, 600) ? { note: words(raw.note, 600) } : {}),
  };
}

/** A project's tasks as they may be kept: what cannot be read is dropped, never the project. */
export function normalizeLearningTasks(raw: unknown): LearningTask[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((entry) => {
    const task = normalizeTask(entry);
    if (!task || seen.has(task.id)) return [];
    seen.add(task.id);
    return [task];
  }).slice(0, MAX_TASKS);
}

/** One task checked whole — what a command stores. Throws when it is none. */
export function checkedTask(raw: unknown): LearningTask {
  const task = normalizeTask(raw);
  if (!task) throw new Error('A learning task needs an id (lowercase letters, digits, "-"), a name, its trainer and kind, the trainer\'s name for it, and what of the robot it was made from.');
  return task;
}

/** A kind of task of a trainer, by id or name. Throws, naming the kinds there are. */
export function taskKindOf(spec: TrainerSpec, kind: string): TaskKindSpec {
  const found = spec.kinds?.find((k) => k.id === kind || k.name.toLowerCase() === String(kind).toLowerCase());
  if (!found) throw new Error(spec.kinds?.length ? `${spec.name} writes no kind of task "${kind}". It writes: ${spec.kinds.map((k) => `${k.id} (${k.name})`).join(', ')}.` : `${spec.name} writes no learning task from the robot.`);
  return found;
}

/** A trainer and a kind of task, with options checked against what the kind declares (defaults filled in). */
export function taskRequest(trainer: string, kind: string, options: unknown): { spec: TrainerSpec; kind: TaskKindSpec; options: Recipe } {
  const spec = trainerOf(trainer);
  const k = taskKindOf(spec, kind);
  return { spec, kind: k, options: normalizeRecipe(k, options) };
}

/** Two 32-bit FNV-1a hashes of a text, one on its characters and one from the other end: enough to tell a design that changed. */
export function hash64(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(text.length - 1 - i), 0x01000193);
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

/**
 * What of the design a robot written for a trainer depends on, as a hash: its parts as they stand, its mates and joints,
 * and the parts designed here. Give it the robot at rest (core/drive atRest), so that posing it changes nothing.
 */
export function designHash(project: Pick<Project, 'name' | 'parts' | 'mates' | 'customModules'>, lookup?: ModuleLookup): string {
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const parts = project.parts.filter((p) => !p.route && p.visible !== false).map((p) => [p.id, p.moduleId, p.position.map(round), p.rotation.map(round)]);
  const byId = new Map(project.parts.map((p) => [p.id, p]));
  const profiles = project.mates.flatMap((mate) => {
    const driver = mate.joint?.actuator && byId.get(mate.joint.actuator);
    const profile = driver ? driver.actuator ?? lookup?.(driver.moduleId)?.actuator : undefined;
    return profile ? [[mate.id, profile]] : [];
  });
  return `${project.parts.length.toString(16)}-${hash64(JSON.stringify([project.name, parts, project.mates, project.customModules, ...(profiles.length ? [profiles] : [])]))}`;
}

/** An id for a new task, made from its name, that none of `taken` has. */
export function taskIdFor(name: string, taken: string[]): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // A long name is cut at a word where that leaves enough of it: an id never ends in half a word.
  const whole = slug.slice(0, 33).replace(/-[^-]*$/, '');
  const stem = (slug.length <= 32 ? slug : whole.length >= 8 && whole.length <= 32 ? whole : slug.slice(0, 32).replace(/-+$/, '')) || 'task';
  const base = stem.length < 2 ? `${stem}-task` : stem;
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!taken.includes(id)) return id;
  }
}

/** How a task stands against the design. A change to links, joints or actuator models can require rewriting its code. */
export type TaskFreshness = 'fresh' | 'robot' | 'names';
export const FRESHNESS_WORDS: Record<TaskFreshness, string> = {
  fresh: 'Made from the design as it is now; its robot is written again before a run whenever the design changes.',
  robot: 'The design changed since the task was written. The robot is written again before the next run.',
  names: "The robot's links, joints or actuator models changed. Write the task again before training it.",
};

/** A task as an agent reads it. `fresh` is how it stands against the design; `edited`, the files changed since the trainer wrote them. */
export function taskWords(task: LearningTask, state?: { fresh?: TaskFreshness; edited?: string[] }): Record<string, unknown> {
  return {
    id: task.id,
    name: task.name,
    trainer: task.trainer,
    kind: task.kind,
    trainerName: task.trainerName,
    options: task.options,
    files: task.files.map((f) => f.path),
    folder: taskFolder(task.id),
    madeFrom: task.madeFrom,
    ...(state?.fresh ? { design: FRESHNESS_WORDS[state.fresh] } : {}),
    ...(state?.edited?.length ? { edited: state.edited } : {}),
    ...(task.note ? { note: task.note } : {}),
  };
}
