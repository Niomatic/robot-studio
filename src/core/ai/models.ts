import type { ComputeNeed } from '../compute';
import type { ModuleDef, ModuleLookup, Project } from '../types';
import { normalizeTrialSummary } from './trial';
import { normalizeWiring } from './wiring';
import type { AiFormat, AiModel, AiModelFile, AiTask, ModelNeeds, ModelOrigin, TensorSpec } from './types';

/**
 * The rules of the robot's AI models (brief 220): their names and limits, what a file is by its name, a model checked
 * whole, and what a model asks of the computer it runs on. Pure: the files themselves are the server's (server/ai).
 */

export const AI_FOLDER = 'ai';
export const AI_MODEL_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const AI_MODEL_ID_RULE = 'id names the model and its folder: 2–40 lowercase letters, digits or "-", starting with a letter or digit, e.g. "walk-policy".';
export const MAX_AI_MODELS = 48;
export const MAX_AI_MODEL_FILES = 64;
/** All the models of a project together: a project is exported as one plain zip, which has to open again. */
export const MAX_AI_BYTES = 768 * 1024 * 1024;

export const AI_TASKS: readonly AiTask[] = ['policy', 'vision', 'language', 'speech', 'other'];
export const AI_TASK_INFO: Record<AiTask, { label: string; plural: string; what: string }> = {
  policy: { label: 'Policy', plural: 'Policies', what: 'Decides what the robot does from what it senses: a walking or grasping policy, usually trained by reinforcement or imitation learning' },
  vision: { label: 'Vision', plural: 'Vision', what: 'Reads pictures: finds objects, depth, a path, a pose' },
  language: { label: 'Language and multimodal', plural: 'Language and multimodal', what: 'A transformer that reads text, pictures or both and answers or acts: a language model, a vision-language-action model' },
  speech: { label: 'Speech and sound', plural: 'Speech and sound', what: 'Hears or speaks: speech to text, text to speech, a wake word' },
  other: { label: 'Other', plural: 'Other models', what: 'Any other model the robot runs' },
};

export const AI_FORMATS: readonly AiFormat[] = ['onnx', 'safetensors', 'gguf', 'tflite', 'pytorch', 'tensorrt', 'other'];
export const AI_FORMAT_INFO: Record<AiFormat, { label: string; what: string; read: boolean }> = {
  onnx: { label: 'ONNX', what: 'The graph and its weights in one open format: what ONNX Runtime and TensorRT run', read: true },
  safetensors: { label: 'safetensors', what: 'Weights alone, safe to open; the architecture is in the configuration beside it', read: true },
  gguf: { label: 'GGUF', what: 'A language model with its weights, as llama.cpp runs it', read: false },
  tflite: { label: 'TensorFlow Lite', what: 'A model for LiteRT / TensorFlow Lite, also on microcontrollers', read: false },
  pytorch: { label: 'PyTorch', what: 'A PyTorch checkpoint: weights as Python wrote them, loaded only by code that knows the architecture', read: false },
  tensorrt: { label: 'TensorRT engine', what: 'Built for one GPU and one TensorRT version: it runs only on the computer it was built for', read: false },
  other: { label: 'Other', what: 'Kept as it is', read: false },
};

const BY_ENDING: [RegExp, AiFormat][] = [
  [/\.onnx$/i, 'onnx'],
  [/\.safetensors$/i, 'safetensors'],
  [/\.gguf$/i, 'gguf'],
  [/\.tflite$/i, 'tflite'],
  [/\.(engine|plan|trt)$/i, 'tensorrt'],
  [/\.(pt|pth|ckpt)$/i, 'pytorch'],
  [/(^|\/)pytorch_model\.bin$/i, 'pytorch'],
];

/** What a file is, by its name; null for a file that is not a model itself (a configuration, a tokenizer). */
export const formatOfFile = (path: string): AiFormat | null => BY_ENDING.find(([ending]) => ending.test(path))?.[1] ?? null;

/** The file that is the model itself: the first format of AI_FORMATS any file has, and of those the largest. */
export function mainFile(files: readonly AiModelFile[]): { path: string; format: AiFormat } | null {
  for (const format of AI_FORMATS) {
    const of = files.filter((f) => formatOfFile(f.path) === format).sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
    if (of[0]) return { path: of[0].path, format };
  }
  const largest = [...files].sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path))[0];
  return largest ? { path: largest.path, format: 'other' } : null;
}

export const modelFolder = (id: string): string => `${AI_FOLDER}/models/${id}`;
export const modelPath = (id: string, file: string): string => `${modelFolder(id)}/${file}`;
/** Where a model's file is beside the code of the controller it runs on: what Run and Deploy copy, and what the generated interface names. */
export const deployedPath = (id: string, file: string): string => `models/${id}/${file}`;

export const modelBytes = (model: Pick<AiModel, 'files'>): number => model.files.reduce((sum, f) => sum + f.bytes, 0);
export const projectModels = (project: Project): AiModel[] => project.aiModels ?? [];

/** A model by its id or its name. */
export function aiModelOf(project: Project, ref: string): AiModel {
  const models = projectModels(project);
  const wanted = String(ref).trim().toLowerCase();
  const model = models.find((m) => m.id === wanted) ?? models.find((m) => m.name.toLowerCase() === wanted);
  if (!model) throw new Error(`The project has no AI model "${ref}".${models.length ? ` It has: ${models.map((m) => m.id).join(', ')}.` : ''}`);
  return model;
}

/** A file's place inside a model's folder: forward slashes, no way out of the folder, nothing a disk refuses. */
export function modelFileName(file: unknown): string {
  if (typeof file !== 'string') throw new Error('A file of a model is named by its path inside the model\'s folder.');
  const clean = file.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!clean || clean.length > 200 || clean.startsWith('/') || /(^|\/)\.\.?(\/|$)/.test(clean) || /[<>:"|?*\x00-\x1f]/.test(clean) || /[. ]$/.test(clean)) throw new Error(`"${file}" is not a file name a model can keep.`);
  return clean;
}

/** What a hub says a model is for (Hugging Face's pipeline tag), as one of the AI place's tasks. */
export function taskOfPipeline(tag: string | undefined): AiTask {
  if (!tag) return 'other';
  if (/robotics|reinforcement-learning/.test(tag)) return 'policy';
  if (/speech|audio|voice/.test(tag)) return 'speech';
  // A model that reads pictures and answers in words is a language model here; one that only reads pictures is vision.
  if (/image-text-to-text|visual-question|any-to-any/.test(tag)) return 'language';
  if (/image|video|object-detection|depth|segmentation|keypoint|mask-generation/.test(tag)) return 'vision';
  if (/text|question-answering|translation|summarization|fill-mask|feature-extraction|sentence-similarity|zero-shot-classification|conversational/.test(tag)) return 'language';
  return 'other';
}

/** A model may run on a part that is programmed, or that carries a compute profile and is not an accelerator alone. */
export const canRunModels = (def: ModuleDef | undefined): boolean => !!def && (!!def.programmable || (!!def.compute && def.compute.kind !== 'accelerator'));

/** The parts of the robot a model can be put on. */
export const modelHosts = (project: Project, lookup: ModuleLookup) => project.parts.filter((part) => canRunModels(lookup(part.moduleId)));

/** The models that run on one part. */
export const modelsOn = (project: Project, partId: string): AiModel[] => projectModels(project).filter((m) => m.runsOn === partId);

// ───────────────────────────── validation ─────────────────────────────

const words = (raw: unknown, what: string, max: number): string => {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error(`${what} must be text.`);
  if (raw.length > max) throw new Error(`${what} is at most ${max} characters.`);
  return raw.trim();
};
const optional = (raw: unknown, what: string, max: number): string | undefined => (raw === undefined || raw === null || raw === '' ? undefined : words(raw, what, max));
const positive = (raw: unknown, what: string, max: number): number => {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0 || raw > max) throw new Error(`${what} must be a number above 0, at most ${max}.`);
  return raw;
};

function tensors(raw: unknown, what: string): TensorSpec[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > 64) throw new Error(`${what} is a list of at most 64 tensors.`);
  return raw.map((t, i) => {
    const { name, dtype, shape } = (t ?? {}) as Record<string, unknown>;
    if (!Array.isArray(shape) || shape.length > 12 || !shape.every((d) => (typeof d === 'number' && Number.isInteger(d) && d >= 0) || (typeof d === 'string' && d.length > 0 && d.length <= 60))) throw new Error(`${what}[${i}].shape is a list of sizes, a name standing for a size that is not fixed.`);
    return { name: words(name ?? `tensor ${i}`, `${what}[${i}].name`, 200), dtype: words(dtype ?? 'unknown', `${what}[${i}].dtype`, 24), shape: shape as (number | string)[] };
  });
}

export function normalizeNeeds(raw: unknown): ModelNeeds | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('needs is { memory_GB?, accelerator_memory_GB?, performance? }.');
  const { memory_GB, accelerator_memory_GB, performance } = raw as Record<string, unknown>;
  const needs: ModelNeeds = {};
  if (memory_GB !== undefined && memory_GB !== null) needs.memory_GB = positive(memory_GB, 'needs.memory_GB', 4096);
  if (accelerator_memory_GB !== undefined && accelerator_memory_GB !== null) needs.accelerator_memory_GB = positive(accelerator_memory_GB, 'needs.accelerator_memory_GB', 4096);
  if (performance !== undefined && performance !== null) {
    const { value, unit, basis } = performance as Record<string, unknown>;
    needs.performance = { value: positive(value, 'needs.performance.value', 1e9), unit: words(unit, 'needs.performance.unit', 40), ...(optional(basis, 'needs.performance.basis', 160) ? { basis: optional(basis, 'needs.performance.basis', 160)! } : {}) };
  }
  return Object.keys(needs).length ? needs : undefined;
}

function origin(raw: unknown): ModelOrigin {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.kind === 'hub') {
    const repo = words(o.repo, 'origin.repo', 200);
    if (!/^[A-Za-z0-9][\w.-]*(\/[A-Za-z0-9][\w.-]*)?$/.test(repo)) throw new Error(`"${repo}" is not a repository of a model hub ("owner/name").`);
    return { kind: 'hub', hub: words(o.hub, 'origin.hub', 40), repo, ...(optional(o.revision, 'origin.revision', 80) ? { revision: optional(o.revision, 'origin.revision', 80)! } : {}) };
  }
  if (o.kind === 'file') return { kind: 'file', ...(optional(o.name, 'origin.name', 200) ? { name: optional(o.name, 'origin.name', 200)! } : {}) };
  if (o.kind === 'example' && o.example === 'status-light') return { kind: 'example', example: 'status-light' };
  throw new Error('origin gives a local file, model hub repository, or Studio example.');
}

/** One model, checked whole. Throws, in words, what is wrong with it. */
export function normalizeAiModel(raw: unknown): AiModel {
  const m = (raw ?? {}) as Record<string, unknown>;
  const id = String(m.id ?? '');
  if (!AI_MODEL_ID.test(id)) throw new Error(`"${id}" cannot name a model. ${AI_MODEL_ID_RULE}`);
  if (!AI_TASKS.includes(m.task as AiTask)) throw new Error(`task is one of ${AI_TASKS.join(', ')}.`);
  if (!Array.isArray(m.files) || !m.files.length) throw new Error(`Model ${id} has no files.`);
  if (m.files.length > MAX_AI_MODEL_FILES) throw new Error(`A model has at most ${MAX_AI_MODEL_FILES} files.`);
  const seen = new Set<string>();
  const files: AiModelFile[] = m.files.map((f) => {
    const { path, bytes, sha256 } = (f ?? {}) as Record<string, unknown>;
    const name = modelFileName(path);
    if (seen.has(name.toLowerCase())) throw new Error(`Model ${id} lists ${name} twice.`);
    seen.add(name.toLowerCase());
    if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 0) throw new Error(`${name}: bytes is its size on disk.`);
    if (sha256 !== undefined && !(typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256))) throw new Error(`${name}: sha256 is 64 hexadecimal digits.`);
    return { path: name, bytes, ...(sha256 ? { sha256 } : {}) };
  });
  const main = modelFileName(m.main);
  if (!files.some((f) => f.path === main)) throw new Error(`Model ${id}: "${main}" is not one of its files.`);
  if (!AI_FORMATS.includes(m.format as AiFormat)) throw new Error(`format is one of ${AI_FORMATS.join(', ')}.`);
  const count = m.parameters;
  if (count !== undefined && !(typeof count === 'number' && Number.isFinite(count) && count >= 0)) throw new Error('parameters is how many numbers the weights are.');
  const opset = m.opset;
  if (opset !== undefined && !(typeof opset === 'number' && Number.isInteger(opset) && opset >= 0 && opset < 1000)) throw new Error('opset is a whole number.');
  const missing = m.missing;
  if (missing !== undefined && !(Array.isArray(missing) && missing.length <= 64 && missing.every((x) => typeof x === 'string' && x.length <= 200))) throw new Error('missing is a list of file names.');
  const text = (key: string, max: number) => { const value = optional(m[key], key, max); return value ? { [key]: value } : {}; };
  const needs = normalizeNeeds(m.needs);
  const trial = m.trial === undefined ? undefined : normalizeTrialSummary(m.trial);
  const wiring = m.wiring === undefined ? undefined : normalizeWiring(m.wiring);
  const inputs = tensors(m.inputs, 'inputs');
  const outputs = tensors(m.outputs, 'outputs');
  return {
    id,
    name: words(m.name, 'name', 80),
    task: m.task as AiTask,
    ...text('description', 600),
    origin: origin(m.origin),
    ...text('license', 80),
    files,
    main,
    format: m.format as AiFormat,
    ...(inputs ? { inputs } : {}),
    ...(outputs ? { outputs } : {}),
    ...(count !== undefined ? { parameters: count as number } : {}),
    ...text('precision', 24),
    ...text('producer', 120),
    ...(opset !== undefined ? { opset: opset as number } : {}),
    ...text('architecture', 80),
    ...(Array.isArray(missing) && missing.length ? { missing: missing as string[] } : {}),
    ...(wiring ? { wiring } : {}),
    ...(typeof m.destination === 'string' && m.destination.length > 0 && m.destination.length <= 64 ? { destination: m.destination } : {}),
    ...text('runsOn', 80),
    ...(needs ? { needs } : {}),
    ...(trial ? { trial } : {}),
    ...text('notes', 2000),
    ...text('addedAt', 40),
  } as AiModel;
}

/** The models of a saved project: each checked, one that cannot be read left out rather than losing the project. */
export function normalizeAiModels(raw: unknown): AiModel[] {
  if (!Array.isArray(raw)) return [];
  const out: AiModel[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, MAX_AI_MODELS)) {
    try {
      const model = normalizeAiModel(item);
      if (seen.has(model.id)) continue;
      seen.add(model.id);
      out.push(model);
    } catch {
      // A model a newer version wrote, or a damaged entry: its files stay on disk.
    }
  }
  return out;
}

/** A model forgets the computer it ran on when that part goes; the model and its files stay. */
export function pruneAiModels(project: Project): void {
  if (!project.aiModels?.length) return;
  const parts = new Set(project.parts.map((p) => p.id));
  for (const model of project.aiModels) if (model.runsOn && !parts.has(model.runsOn)) delete model.runsOn;
}

// ───────────────────────────── what a model asks of its computer ─────────────────────────────

const GB = 1024 ** 3;

/** The size of the model's own weights, in GB: the least memory it takes — loaded, it takes more. */
export const weightsGB = (model: AiModel): number => (model.files.find((f) => f.path === model.main)?.bytes ?? 0) / GB;

/**
 * What a model asks of the computer it runs on, as the compute budget reads it (core/computeBudget.ts): what was
 * stated for it, else the size of its weights as the least memory it takes — said as that, never as a measurement.
 */
export function modelNeed(model: AiModel): ComputeNeed {
  const stated = model.needs?.memory_GB;
  const least = Math.ceil(weightsGB(model) * 100) / 100;
  return {
    what: stated !== undefined ? model.name : `${model.name} (its weights alone)`,
    ...(stated !== undefined ? { memory_GB: stated } : least > 0 ? { memory_GB: least } : {}),
    ...(model.needs?.accelerator_memory_GB !== undefined ? { accelerator_memory_GB: model.needs.accelerator_memory_GB } : {}),
    ...(model.needs?.performance ? { performance: model.needs.performance } : {}),
  };
}

/** The needs of every model, by the part it runs on. */
export function modelNeeds(project: Project): Record<string, ComputeNeed[]> {
  const needs: Record<string, ComputeNeed[]> = {};
  for (const model of projectModels(project)) if (model.runsOn) (needs[model.runsOn] ??= []).push(modelNeed(model));
  return needs;
}

// ───────────────────────────── words ─────────────────────────────

export function bytesText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} kB`;
  if (bytes < GB) return `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;
  return `${(bytes / GB).toFixed(2)} GB`;
}

export function parametersText(count: number): string {
  if (count < 1000) return String(count);
  if (count < 1e6) return `${(count / 1e3).toFixed(count < 1e4 ? 1 : 0)} thousand`;
  if (count < 1e9) return `${(count / 1e6).toFixed(count < 1e7 ? 1 : 0)} million`;
  return `${(count / 1e9).toFixed(2)} billion`;
}

/** A tensor in a line: "obs · float32 [1, 48]". */
export const tensorText = (t: TensorSpec): string => `${t.name} · ${t.dtype} [${t.shape.join(', ')}]`;

export function originText(origin: ModelOrigin): string {
  if (origin.kind === 'hub') return `${origin.hub === 'huggingface' ? 'Hugging Face' : origin.hub} · ${origin.repo}${origin.revision ? ` @ ${origin.revision.slice(0, 12)}` : ''}`;
  if (origin.kind === 'example') return 'Robot Studio example';
  return origin.name ? `A file of this computer · ${origin.name}` : 'A file of this computer';
}
