/**
 * Training runs, and the trainers that make them (brief 220, package AI4). Pure: no process is started here.
 *
 * Robot Studio trains nothing itself. A **trainer** is a program of somebody else's — Isaac Lab, a training script —
 * that an add-on drives: its manifest declares the trainer as data (what it is, the fields of a recipe), so the window
 * draws the form and the core checks a recipe without running any of the add-on's code. A **run** is one training:
 * the recipe it was started with, where it stands, its curves, and the model it made. The record is project data; the
 * programs it starts, its log and whatever the trainer writes are on this computer.
 */

export const RUN_ID = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
export const TRAINER_ID = /^[a-z][a-z0-9-]{1,23}$/;
/** The most runs a project keeps, the most metrics a run keeps, and the most points of each. */
export const MAX_RUNS = 64;
export const MAX_METRICS = 24;
export const MAX_POINTS = 240;
/** The folder of a run inside the project folder: its log, and what its trainer was told to write there. */
export const runFolder = (id: string): string => `ai/runs/${id}`;

export type RunStatus = 'running' | 'finished' | 'failed' | 'stopped';
export const RUN_STATUS: RunStatus[] = ['running', 'finished', 'failed', 'stopped'];

/** One thing a recipe says, as its trainer declares it. */
export interface TrainerField {
  key: string;
  label: string;
  /** 'task' names a learning task of the project made for this trainer (core/ai/tasks.ts): the window offers the project's tasks. */
  kind: 'text' | 'number' | 'folder' | 'choice' | 'task';
  /** What it means, in a line. */
  hint?: string;
  required?: boolean;
  default?: string | number;
  /** A number's range, and whether it is whole. */
  min?: number;
  max?: number;
  whole?: boolean;
  unit?: string;
  choices?: { value: string; label: string }[];
}

/** A trainer as the core and the window know it. */
export interface TrainerSpec {
  id: string;
  name: string;
  /** What it trains, and with what, in a line. */
  what: string;
  /** What a finished run gives the project. */
  makes: string;
  fields: TrainerField[];
  /** The kinds of learning task it can write from the robot (host contract 4): each with the fields of its options. */
  kinds?: TaskKindSpec[];
}

/** A kind of learning task a trainer writes from the robot's description, as its manifest declares it (core/ai/tasks.ts). */
export interface TaskKindSpec {
  id: string;
  name: string;
  /** What a policy trained on it learns, in a line. */
  what: string;
  fields: TrainerField[];
}

export type Recipe = Record<string, string | number>;
export type Curve = [step: number, value: number][];

export interface TrainingRun {
  id: string;
  name: string;
  trainer: string;
  recipe: Recipe;
  status: RunStatus;
  startedAt: string;
  endedAt?: string;
  /** The computer it ran on, as it names its processor. */
  machine?: string;
  /** How far it is: a step of its trainer's own counting (an iteration, an epoch), and how many there are. */
  progress?: { step: number; of?: number };
  /** Each metric its trainer reported, over the run, thinned to at most MAX_POINTS points. */
  curves?: Record<string, Curve>;
  /** Why it failed or was stopped, in a sentence. */
  message?: string;
  /** The model it made, by id. */
  model?: string;
}

/** A run while its programs run: what its record does not hold yet. What the server tells the windows. */
export interface LiveRun {
  id: string;
  /** What it is doing now: the label of the program that runs. */
  doing: string;
  progress?: { step: number; of?: number };
  curves: Record<string, Curve>;
}

const words = (value: unknown, most: number): string => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, most) : '');
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** A trainer as an add-on's manifest declares it — untrusted. Throws, in words, what is wrong with it. */
export function normalizeTrainerSpec(raw: any): TrainerSpec {
  const id = words(raw?.id, 24);
  if (!TRAINER_ID.test(id)) throw new Error('A trainer\'s id is a short lowercase word: "isaac-lab".');
  const [name, what, makes] = [words(raw.name, 40), words(raw.what, 240), words(raw.makes, 240)];
  if (!name || !what || !makes) throw new Error(`The trainer "${id}" needs a name, what it trains and what a finished run gives.`);
  const fields = normalizeFields(raw.fields, `the trainer "${id}"`);
  if (raw.kinds !== undefined && (!Array.isArray(raw.kinds) || raw.kinds.length > 8)) throw new Error(`The trainer "${id}" declares the kinds of task it writes: a list of at most 8.`);
  const kinds = (raw.kinds ?? []).map((k: any): TaskKindSpec => {
    const kid = words(k?.id, 32);
    if (!/^[a-z][a-z0-9-]{1,31}$/.test(kid)) throw new Error(`A kind of task of the trainer "${id}" has a short lowercase id: "walk".`);
    const [kname, kwhat] = [words(k.name, 60), words(k.what, 240)];
    if (!kname || !kwhat) throw new Error(`The kind of task "${kid}" of the trainer "${id}" needs a name and what it teaches.`);
    return { id: kid, name: kname, what: kwhat, fields: normalizeFields(k.fields ?? [], `the kind of task "${kid}"`) };
  });
  if (new Set(kinds.map((k: TaskKindSpec) => k.id)).size !== kinds.length) throw new Error(`The trainer "${id}" names a kind of task twice.`);
  return { id, name, what, makes, fields, ...(kinds.length ? { kinds } : {}) };
}

/** The fields of a recipe or of a task's options, as a manifest declares them — untrusted. `who` names their owner in what is said. */
export function normalizeFields(list: unknown, who: string): TrainerField[] {
  if (!Array.isArray(list) || list.length > 16) throw new Error(`The fields of ${who} are a list of at most 16.`);
  const fields = list.map((f: any): TrainerField => {
    const [key, label] = [words(f?.key, 32), words(f?.label, 40)];
    if (!/^[a-z][A-Za-z0-9_]{0,31}$/.test(key) || !label) throw new Error(`A field of ${who} needs a key (a short word) and a label.`);
    if (!['text', 'number', 'folder', 'choice', 'task'].includes(f.kind)) throw new Error(`The field "${key}" of ${who} is text, a number, a folder, a choice or a learning task.`);
    const out: TrainerField = { key, label, kind: f.kind, ...(words(f.hint, 240) ? { hint: words(f.hint, 240) } : {}), ...(f.required === true ? { required: true } : {}) };
    if (f.kind === 'number') {
      for (const edge of ['min', 'max'] as const) if (f[edge] !== undefined && !finite(f[edge])) throw new Error(`The field "${key}" of ${who}: ${edge} is a number.`);
      Object.assign(out, { ...(finite(f.min) ? { min: f.min } : {}), ...(finite(f.max) ? { max: f.max } : {}), ...(f.whole === true ? { whole: true } : {}), ...(words(f.unit, 12) ? { unit: words(f.unit, 12) } : {}) });
      if (f.default !== undefined) {
        if (!finite(f.default)) throw new Error(`The field "${key}" of ${who}: its default is a number.`);
        out.default = f.default;
      }
    } else if (f.default !== undefined) {
      if (!words(f.default, 400)) throw new Error(`The field "${key}" of ${who}: its default is text.`);
      out.default = words(f.default, 400);
    }
    if (f.kind === 'choice') {
      if (!Array.isArray(f.choices) || !f.choices.length || f.choices.length > 16) throw new Error(`The field "${key}" of ${who} offers 1 to 16 choices.`);
      out.choices = f.choices.map((c: any) => {
        const [value, text] = [words(c?.value, 80), words(c?.label, 80)];
        if (!value || !text) throw new Error(`A choice of the field "${key}" of ${who} needs its value and its label.`);
        return { value, label: text };
      });
      if (out.default !== undefined && !out.choices!.some((c) => c.value === out.default)) throw new Error(`The field "${key}" of ${who}: its default is none of its choices.`);
    }
    return out;
  });
  if (new Set(fields.map((f: TrainerField) => f.key)).size !== fields.length) throw new Error(`A field is named twice by ${who}.`);
  return fields;
}

/**
 * The app's own trainer: a script of the person's or an agent's, run in its folder (principle 9: universal and light,
 * so it is the app's). It is how every kind of training Robot Studio has no add-on for is connected — a LeRobot,
 * Ultralytics or transformers script, a script of one's own. Its progress is what it prints: SCRIPT_PROTOCOL.
 */
export const SCRIPT_TRAINER: TrainerSpec = {
  id: 'script',
  name: 'Training script',
  what: 'Any training program run in its folder — a LeRobot, Ultralytics or transformers script, or one of your own — followed by the lines it prints.',
  makes: 'The file or folder it was told to leave, brought into the project as a model.',
  fields: [
    { key: 'folder', label: 'Folder', kind: 'folder', required: true, hint: 'The folder of this computer it runs in' },
    { key: 'command', label: 'Command', kind: 'text', required: true, hint: 'The program and its arguments, as typed in a terminal: python train.py --epochs 3' },
    { key: 'model', label: 'Model it leaves', kind: 'text', hint: 'A file or folder, inside the folder, brought in as a model when it ends: out/policy.onnx' },
    { key: 'task', label: 'What the model is', kind: 'choice', default: 'other', choices: [{ value: 'policy', label: 'A policy' }, { value: 'vision', label: 'Vision' }, { value: 'language', label: 'Language' }, { value: 'speech', label: 'Speech' }, { value: 'other', label: 'Something else' }] },
  ],
};

/** How a script tells its progress: one line of stdout that is a JSON object. */
export const SCRIPT_PROTOCOL =
  'A line the script prints that is a JSON object with a numeric "step" is a report: {"step": 3, "of": 10, "loss": 0.41, "accuracy": 0.82}. "of" (optional) is how many steps there are; every other numeric field is a metric, drawn as a curve. Every other line is only kept in the log.';

/** A line a training script printed, read by SCRIPT_PROTOCOL: how far it is and its metrics, or undefined. */
export function readReport(line: string): { step: number; of?: number; metrics: Record<string, number> } | undefined {
  const text = line.trim();
  if (!text.startsWith('{') || !text.endsWith('}')) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const { step, of, ...rest } = raw as Record<string, unknown>;
  if (!finite(step)) return undefined;
  const metrics = Object.fromEntries(Object.entries(rest).filter(([, v]) => finite(v))) as Record<string, number>;
  return { step, ...(finite(of) && of > 0 ? { of } : {}), metrics };
}

/** A command line split into a program and its arguments, as a terminal would without a shell: spaces part words, quotes keep them. */
export function splitCommand(line: string): string[] {
  const out: string[] = [];
  let word = '';
  let quote: string | null = null;
  let started = false;
  for (const ch of line.trim()) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) out.push(word);
      word = '';
      started = false;
    } else {
      word += ch;
      started = true;
    }
  }
  if (quote) throw new Error(`The command has a ${quote} that is never closed.`);
  if (started) out.push(word);
  return out;
}

// The trainers in effect: the app's own, then those the added add-ons bring.
const OWN_TRAINERS: TrainerSpec[] = [SCRIPT_TRAINER];
let trainers: TrainerSpec[] = [];
export function setAddonTrainers(specs: TrainerSpec[]): void {
  trainers = specs.filter((spec) => !OWN_TRAINERS.some((own) => own.id === spec.id));
}
export const trainerSpecs = (): TrainerSpec[] => [...OWN_TRAINERS, ...trainers];
export function trainerOf(id: string): TrainerSpec {
  const all = trainerSpecs();
  const spec = all.find((t) => t.id === id || t.name.toLowerCase() === String(id).toLowerCase());
  if (!spec) throw new Error(`There is no trainer "${id}". The trainers here: ${all.map((t) => t.id).join(', ')}${trainers.length ? '' : ' — more come with add-ons (Settings → Add-ons): Isaac Lab is one'}.`);
  return spec;
}

/** A recipe checked against its trainer's fields, defaults filled in. Throws, in words, what is wrong. */
export function normalizeRecipe(spec: Pick<TrainerSpec, 'name' | 'fields'>, raw: unknown): Recipe {
  const given = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const stray = Object.keys(given).filter((key) => !spec.fields.some((f) => f.key === key));
  if (stray.length) throw new Error(`A recipe for ${spec.name} has no "${stray[0]}". It takes: ${spec.fields.map((f) => f.key).join(', ')}.`);
  const out: Recipe = {};
  for (const field of spec.fields) {
    const value = given[field.key] ?? field.default;
    if (value === undefined || value === '') {
      if (field.required) throw new Error(`${spec.name} needs "${field.key}": ${field.hint ?? field.label}.`);
      continue;
    }
    if (field.kind === 'number') {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      if (!finite(n) || (field.whole && !Number.isInteger(n)) || (field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) {
        throw new Error(`"${field.key}" is a ${field.whole ? 'whole ' : ''}number${field.min !== undefined || field.max !== undefined ? ` from ${field.min ?? '−∞'} to ${field.max ?? '∞'}` : ''}.`);
      }
      out[field.key] = n;
    } else {
      const text = words(value, 400);
      if (!text || typeof value !== 'string') throw new Error(`"${field.key}" is text.`);
      if (field.kind === 'choice' && !field.choices!.some((c) => c.value === text)) throw new Error(`"${field.key}" is one of: ${field.choices!.map((c) => c.value).join(', ')}.`);
      out[field.key] = text;
    }
  }
  return out;
}

/** At most `most` points of a curve, evenly taken, the last one kept. */
export function thinned(curve: Curve, most = MAX_POINTS): Curve {
  if (curve.length <= most) return curve;
  const every = Math.ceil(curve.length / (most - 1));
  const out = curve.filter((_, i) => i % every === 0);
  if (out[out.length - 1] !== curve[curve.length - 1]) out.push(curve[curve.length - 1]!);
  return out;
}

/** A run's curves with one more report of its trainer; a curve that grows past twice MAX_POINTS is thinned. */
export function withPoint(curves: Record<string, Curve>, step: number, metrics: Record<string, number>): Record<string, Curve> {
  const out = { ...curves };
  for (const [name, value] of Object.entries(metrics)) {
    const key = words(name, 60);
    if (!key || !finite(value) || (!(key in out) && Object.keys(out).length >= MAX_METRICS)) continue;
    const curve = out[key] ?? [];
    // A step reported again replaces what was said of it.
    const next: Curve = curve.length && curve[curve.length - 1]![0] === step ? [...curve.slice(0, -1), [step, value]] : [...curve, [step, value]];
    out[key] = next.length > 2 * MAX_POINTS ? thinned(next) : next;
  }
  return out;
}

/** The curve a person looks at first: a reward, else a loss, else the first there is. */
export function headline(curves: Record<string, Curve> | undefined): string | undefined {
  const names = Object.keys(curves ?? {});
  return names.find((n) => /mean.?reward/i.test(n)) ?? names.find((n) => /reward|return|accuracy|map/i.test(n)) ?? names.find((n) => /loss/i.test(n)) ?? names[0];
}

/** One run as it is kept — or undefined when it cannot be read. */
function normalizeRun(raw: any): TrainingRun | undefined {
  const [id, name, trainer] = [words(raw?.id, 40), words(raw?.name, 80), words(raw?.trainer, 24)];
  if (!RUN_ID.test(id) || !name || !TRAINER_ID.test(trainer) || !RUN_STATUS.includes(raw.status) || !words(raw.startedAt, 40)) return undefined;
  const recipe: Recipe = {};
  for (const [key, value] of Object.entries(raw.recipe && typeof raw.recipe === 'object' ? raw.recipe : {}).slice(0, 16)) {
    if (finite(value)) recipe[key] = value;
    else if (words(value, 400)) recipe[key] = words(value, 400);
  }
  const curves: Record<string, Curve> = {};
  for (const [metric, points] of Object.entries(raw.curves && typeof raw.curves === 'object' ? raw.curves : {}).slice(0, MAX_METRICS)) {
    const curve = (Array.isArray(points) ? points : []).filter((p: any): p is [number, number] => Array.isArray(p) && p.length === 2 && finite(p[0]) && finite(p[1]));
    if (words(metric, 60) && curve.length) curves[words(metric, 60)] = thinned(curve);
  }
  const step = raw.progress?.step;
  return {
    id,
    name,
    trainer,
    recipe,
    status: raw.status,
    startedAt: words(raw.startedAt, 40),
    ...(words(raw.endedAt, 40) ? { endedAt: words(raw.endedAt, 40) } : {}),
    ...(words(raw.machine, 120) ? { machine: words(raw.machine, 120) } : {}),
    ...(finite(step) ? { progress: { step, ...(finite(raw.progress.of) ? { of: raw.progress.of } : {}) } } : {}),
    ...(Object.keys(curves).length ? { curves } : {}),
    ...(words(raw.message, 600) ? { message: words(raw.message, 600) } : {}),
    ...(RUN_ID.test(words(raw.model, 40)) ? { model: words(raw.model, 40) } : {}),
  };
}

/** A project's runs as they may be kept: what cannot be read is dropped, never the project. */
export function normalizeTrainingRuns(raw: unknown): TrainingRun[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((entry) => {
    const run = normalizeRun(entry);
    if (!run || seen.has(run.id)) return [];
    seen.add(run.id);
    return [run];
  }).slice(-MAX_RUNS);
}

/** One run checked whole — what a command stores. Throws when it is no run. */
export function checkedRun(raw: unknown): TrainingRun {
  const run = normalizeRun(raw);
  if (!run) throw new Error('A training run needs an id (lowercase letters, digits, "-"), a name, its trainer, a status and when it started.');
  return run;
}

/** An id for a new run, made from its name, that none of `taken` has. */
export function runIdFor(name: string, taken: string[]): string {
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || 'run';
  const base = stem.length < 2 ? `${stem}-run` : stem;
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`;
    if (!taken.includes(id)) return id;
  }
}

/** How a run stands for somebody who looks at it: one the record says is running, with no program behind it, was cut off. */
export const shownStatus = (run: TrainingRun, live: boolean): RunStatus | 'interrupted' => (run.status === 'running' && !live ? 'interrupted' : run.status);

export const STATUS_WORDS: Record<RunStatus | 'interrupted', string> = {
  running: 'Running',
  finished: 'Finished',
  failed: 'Failed',
  stopped: 'Stopped',
  interrupted: 'Cut off: Robot Studio closed while it ran',
};

/** How long a run took (or has taken), in words. */
export function runTime(run: Pick<TrainingRun, 'startedAt' | 'endedAt'>, now = Date.now()): string {
  const seconds = Math.max(0, Math.round(((run.endedAt ? Date.parse(run.endedAt) : now) - Date.parse(run.startedAt)) / 1000));
  if (!Number.isFinite(seconds)) return '';
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return h ? `${h} h ${m} min` : m ? `${m} min ${s} s` : `${s} s`;
}

/** A run as an agent reads it: where it stands, how far it is, the last value of each metric. */
export function runWords(run: TrainingRun, live = false): Record<string, unknown> {
  const last = Object.fromEntries(Object.entries(run.curves ?? {}).map(([name, curve]) => [name, curve[curve.length - 1]![1]]));
  return {
    id: run.id,
    name: run.name,
    trainer: run.trainer,
    status: shownStatus(run, live),
    recipe: run.recipe,
    started: run.startedAt,
    ...(run.endedAt ? { ended: run.endedAt } : {}),
    took: runTime(run),
    ...(run.progress ? { progress: run.progress.of ? `${run.progress.step} of ${run.progress.of}` : String(run.progress.step) } : {}),
    ...(Object.keys(last).length ? { metrics: last } : {}),
    ...(run.message ? { message: run.message } : {}),
    ...(run.model ? { model: run.model } : {}),
    folder: runFolder(run.id),
  };
}
