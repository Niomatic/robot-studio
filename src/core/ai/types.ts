/**
 * The robot's AI models (brief 220): what the AI place makes and manages, and the Code place only uses. A model is
 * project data — what it is, where it came from, what it reads and gives, which computer of the robot it runs on —
 * and its files (weights, configuration) are bytes on disk in the project's `ai/models/<id>/` folder.
 */

import type { TrialSummary } from './trial';
import type { PolicyWiring } from './wiring';

/** What a model is for: how the AI place groups them. */
export type AiTask = 'policy' | 'vision' | 'language' | 'speech' | 'other';

/** The format of the file that is the model. Only some are read (core/ai/inspect.ts); the rest are kept as they are. */
export type AiFormat = 'onnx' | 'safetensors' | 'gguf' | 'tflite' | 'pytorch' | 'tensorrt' | 'other';

/** One input or output of a model. A dimension that is not fixed is its name ("batch"), or "?" when it has none. */
export interface TensorSpec {
  name: string;
  /** "float32", "int64", "uint8" … as numpy names them. */
  dtype: string;
  shape: (number | string)[];
}

/** Where a model came from. A file's own path on the computer it came from is not kept — only its name. */
export type ModelOrigin =
  | { kind: 'file'; name?: string }
  /** A model hub: which one ("huggingface"), the repository, and the exact revision the files were taken at. */
  | { kind: 'hub'; hub: string; repo: string; revision?: string }
  | { kind: 'example'; example: 'status-light' };

export interface AiModelFile {
  /** Inside the model's folder, with forward slashes: "policy.onnx", "tokenizer/vocab.json". */
  path: string;
  bytes: number;
  /** Of the bytes on disk, when it was worked out (a download checked against its hub's own; a file brought in). */
  sha256?: string;
}

/** What a model is stated to need of the computer it runs on (core/compute.ts ComputeNeed, the part that is a model's own). */
export interface ModelNeeds {
  memory_GB?: number;
  accelerator_memory_GB?: number;
  performance?: { value: number; unit: string; basis?: string };
}

export interface AiModel {
  /** Names it and its folder: lowercase letters, digits and "-". */
  id: string;
  name: string;
  task: AiTask;
  description?: string;
  origin: ModelOrigin;
  /** As its publisher names it: "apache-2.0", "mit", "cc-by-nc-4.0". */
  license?: string;
  files: AiModelFile[];
  /** The file that is the model itself (its weights; for ONNX also its graph): one of `files`. */
  main: string;
  format: AiFormat;
  // ── read from the file (core/ai/inspect.ts); absent for a format that is not read ──
  inputs?: TensorSpec[];
  outputs?: TensorSpec[];
  /** How many numbers its weights are. */
  parameters?: number;
  /** The dominant type of its weights: "float32", "float16", "int8". */
  precision?: string;
  /** What wrote the file ("pytorch 2.5.1"), and for ONNX its opset. */
  producer?: string;
  opset?: number;
  /** Its architecture, as its configuration names it ("resnet", "ACT", "gr00t_n1"). */
  architecture?: string;
  /** Files an ONNX model names for its weights that are not among its files. */
  missing?: string[];
  /** A policy's wiring, read from the description its exporter wrote beside it (core/ai/wiring.ts): what each input and output is, the joints in order, how often it is called. */
  wiring?: PolicyWiring;
  // ── where it runs ──
  /** Selected deployment destination. If absent, the lifecycle opens on This computer. */
  destination?: string;
  /** The computer of the robot it runs on: a part that is programmable or carries a compute profile. */
  runsOn?: string;
  needs?: ModelNeeds;
  /** The last time it was run on a computer of the studio (core/ai/trial.ts): what a call cost there — never the robot's figure. */
  trial?: TrialSummary;
  notes?: string;
  /** ISO time it was brought into the project. */
  addedAt?: string;
}
