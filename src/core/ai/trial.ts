/**
 * Trying a model here (package AI3): running it on this computer to see that it loads, what comes out and what a
 * call costs. Pure: what is asked of a runtime, what it answers, and what of that is kept with the model.
 * The numbers are this computer's — never the robot's.
 */
import type { AiFormat, AiModel } from './types';

/** What a model is fed when nobody gives its inputs. */
export type TrialFill = 'random' | 'zeros' | 'ones';
export const TRIAL_FILLS: TrialFill[] = ['random', 'zeros', 'ones'];
export const TRIAL_FILL_INFO: Record<TrialFill, { label: string; what: string }> = {
  random: { label: 'Random', what: 'Numbers between −1 and 1, the same every time (whole-number inputs get zeros).' },
  zeros: { label: 'Zeros', what: 'Every input all zeros.' },
  ones: { label: 'Ones', what: 'Every input all ones.' },
};

export const MAX_TRIAL_RUNS = 1000;
export const MAX_TRIAL_THREADS = 64;
/** The most numbers given for one input: they travel to the runtime's process as text. */
export const MAX_TRIAL_VALUES = 1 << 20;
/** The name a size goes by when the model does not name it. */
export const UNNAMED_SIZE = '?';

export interface TrialSpec {
  fill?: TrialFill;
  /** The seed of the random numbers (1 when left out). */
  seed?: number;
  /** A size for each dimension the model leaves open, by its name ("batch"); "?" for one without a name. 1 when not given. */
  sizes?: Record<string, number>;
  /** The numbers of an input, by its name, row by row: they take the place of the fill for that input. */
  values?: Record<string, number[]>;
  /** How many timed calls after the first (20 when left out). */
  runs?: number;
  /** Threads the runtime computes with (1 when left out: a number that does not depend on what else the computer does). */
  threads?: number;
}

export interface TrialInput {
  name: string;
  dtype: string;
  shape: number[];
  fill: TrialFill | 'given';
}

/** What came out of one output, in a few numbers: never the whole tensor. */
export interface TrialOutput {
  name: string;
  dtype: string;
  shape: number[];
  count: number;
  min?: number;
  max?: number;
  mean?: number;
  /** How many of its numbers are NaN or infinite. */
  nonFinite: number;
  /** Its first numbers. */
  preview: (number | string)[];
}

export interface TrialResult {
  /** ISO time it was run. */
  at: string;
  runtime: { id: string; name: string; version: string; provider: string; threads: number };
  machine: { cpu: string; cores: number; platform: string; arch: string };
  load_ms: number;
  /** The first call, which also sets the runtime up. */
  first_ms: number;
  /** The timed calls after it. */
  runs: number;
  median_ms: number;
  min_ms: number;
  max_ms: number;
  /** Of the runtime's process: before the model was loaded, at its highest, and the difference — the runtime's own share included. */
  memory: { baseline_MB: number; peak_MB: number; model_MB: number };
  inputs: TrialInput[];
  outputs: TrialOutput[];
  /** Of the model file it was measured on. */
  sha256?: string;
}

/** What is kept with the model in the project: the measurement in a line, and what it was measured on. */
export interface TrialSummary {
  at: string;
  /** "ONNX Runtime 1.31.1 · CPU, 1 thread" */
  runtime: string;
  /** The processor of the computer it was measured on. */
  machine: string;
  load_ms: number;
  /** The median of the timed calls. */
  call_ms: number;
  memory_MB: number;
  runs: number;
  /** Every number that came out is a number (none NaN or infinite). */
  finite: boolean;
  sha256?: string;
}

/** A runtime of this computer, as the window and agents are told of it. */
export interface RuntimeState {
  id: string;
  name: string;
  /** The formats it runs. */
  formats: AiFormat[];
  installed: boolean;
  version?: string;
  /** What it computes on here. */
  provider: string;
  /** Why it cannot run, and what to do. */
  problem?: string;
}

const whole = (value: unknown, name: string, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error(`${name} is a whole number from ${min} to ${max}.`);
  return value;
};

/** How to call the model, checked. Throws, in words, what is wrong with it. */
export function normalizeTrialSpec(raw: unknown): TrialSpec {
  const s = (raw ?? {}) as Record<string, unknown>;
  const spec: TrialSpec = {};
  if (s.fill !== undefined) {
    if (!TRIAL_FILLS.includes(s.fill as TrialFill)) throw new Error(`fill is one of ${TRIAL_FILLS.join(', ')}.`);
    spec.fill = s.fill as TrialFill;
  }
  if (s.seed !== undefined) spec.seed = whole(s.seed, 'seed', 0, 0xffffffff);
  if (s.runs !== undefined) spec.runs = whole(s.runs, 'runs', 1, MAX_TRIAL_RUNS);
  if (s.threads !== undefined) spec.threads = whole(s.threads, 'threads', 1, MAX_TRIAL_THREADS);
  if (s.sizes !== undefined) {
    if (!s.sizes || typeof s.sizes !== 'object' || Array.isArray(s.sizes)) throw new Error('sizes gives a size for each open dimension by its name: { "batch": 1 }.');
    const entries = Object.entries(s.sizes as Record<string, unknown>);
    if (entries.length > 32) throw new Error('sizes names at most 32 dimensions.');
    spec.sizes = Object.fromEntries(entries.map(([name, size]) => [name, whole(size, `The size of "${name}"`, 1, 1 << 20)]));
  }
  if (s.values !== undefined) {
    if (!s.values || typeof s.values !== 'object' || Array.isArray(s.values)) throw new Error('values gives the numbers of an input by its name: { "obs": [0.1, 0.2, …] }.');
    const entries = Object.entries(s.values as Record<string, unknown>);
    if (entries.length > 32) throw new Error('values names at most 32 inputs.');
    spec.values = Object.fromEntries(
      entries.map(([name, list]) => {
        if (!Array.isArray(list) || list.length > MAX_TRIAL_VALUES || !list.every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error(`The values of "${name}" are a list of at most ${MAX_TRIAL_VALUES.toLocaleString('en')} numbers.`);
        return [name, list as number[]];
      }),
    );
  }
  return spec;
}

const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** A measurement kept with a model; one that cannot be read is no measurement (never a reason to lose the model). */
export function normalizeTrialSummary(raw: unknown): TrialSummary | undefined {
  const t = (raw ?? {}) as Record<string, unknown>;
  if (typeof t.at !== 'string' || t.at.length > 40 || typeof t.runtime !== 'string' || typeof t.machine !== 'string') return undefined;
  if (!number(t.load_ms) || !number(t.call_ms) || !number(t.memory_MB) || !number(t.runs)) return undefined;
  const sha = typeof t.sha256 === 'string' && /^[0-9a-f]{64}$/.test(t.sha256) ? t.sha256 : undefined;
  return { at: t.at, runtime: t.runtime.slice(0, 120), machine: t.machine.slice(0, 120), load_ms: t.load_ms, call_ms: t.call_ms, memory_MB: t.memory_MB, runs: t.runs, finite: t.finite !== false, ...(sha ? { sha256: sha } : {}) };
}

export const runtimeText = (r: TrialResult['runtime']): string => `${r.name} ${r.version} · ${r.provider.toUpperCase()}, ${r.threads} thread${r.threads === 1 ? '' : 's'}`;

/** What of a result is kept with the model. */
export const trialSummary = (r: TrialResult): TrialSummary => ({
  at: r.at,
  runtime: runtimeText(r.runtime),
  machine: r.machine.cpu,
  load_ms: r.load_ms,
  call_ms: r.median_ms,
  memory_MB: r.memory.model_MB,
  runs: r.runs,
  finite: r.outputs.every((o) => !o.nonFinite),
  ...(r.sha256 ? { sha256: r.sha256 } : {}),
});

/** Whether the model's file is still the one that was measured. */
export function trialCurrent(model: AiModel): boolean {
  if (!model.trial) return false;
  const now = model.files.find((f) => f.path === model.main)?.sha256;
  return !model.trial.sha256 || !now || model.trial.sha256 === now;
}

/** The sizes the model's inputs leave open, by name, as Robot Studio read them from its file. */
export function openSizes(model: AiModel): string[] {
  const names = new Set<string>();
  for (const input of model.inputs ?? []) for (const d of input.shape) if (typeof d !== 'number' || d < 1) names.add(typeof d === 'string' && d ? d : UNNAMED_SIZE);
  return [...names];
}

/** A duration as a person reads it: "14 µs", "2.3 ms", "1.2 s". */
export function durationText(ms: number): string {
  if (ms < 1) {
    const us = ms * 1000;
    return `${us < 10 ? us.toFixed(1) : Math.round(us)} µs`;
  }
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(2) : ms < 100 ? ms.toFixed(1) : Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
}

/** How often it could be called in a second, on what it was measured on. */
export function rateText(call_ms: number): string {
  const rate = 1000 / Math.max(call_ms, 1e-6);
  if (rate >= 1e6) return `${(rate / 1e6).toFixed(1)} million a second`;
  if (rate >= 1000) return `${Math.round(rate / 1000).toLocaleString('en')} thousand a second`;
  return `${rate >= 10 ? Math.round(rate) : rate.toFixed(1)} a second`;
}

export const memoryText = (mb: number): string => (mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`);

/** A result as an agent reads it: every figure with its unit and what it is of. */
export const trialWords = (r: TrialResult): Record<string, string> => ({
  ran: `${runtimeText(r.runtime)}, on ${r.machine.cpu}`,
  call: `${durationText(r.median_ms)} (the median of ${r.runs} calls, ${durationText(r.min_ms)} to ${durationText(r.max_ms)}): ${rateText(r.median_ms)}`,
  firstCall: durationText(r.first_ms),
  load: durationText(r.load_ms),
  memory: `${memoryText(r.memory.model_MB)} gained by the runtime's process from loading and running it, the runtime's own share included (${memoryText(r.memory.peak_MB)} at its highest)`,
});

/** A measurement in a line: "14 µs a call · loads in 62 ms · 24 MB". */
export const trialLine = (t: TrialSummary): string => `${durationText(t.call_ms)} a call · loads in ${durationText(t.load_ms)} · ${memoryText(t.memory_MB)}`;

/** A model's last trial for a list: the line, what ran it and on what, and whether its file changed since. */
export const triedHereText = (model: AiModel): string | undefined =>
  model.trial ? `${trialLine(model.trial)} (${model.trial.runtime}, on ${model.trial.machine})${trialCurrent(model) ? '' : ' — its file changed since'}` : undefined;
