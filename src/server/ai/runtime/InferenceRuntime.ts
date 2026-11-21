import type { RuntimeState, TrialResult, TrialSpec } from '@core/ai/trial';
import type { AiFormat } from '@core/ai/types';

/** Where a run stands: loading the model, or which of its timed calls it is on. */
export interface TrialProgress {
  phase: 'load' | 'run';
  done?: number;
  of?: number;
}

/** What a runtime answers: the measurement, without when it was made and on which file — the caller's to add. */
export type TrialRun = Omit<TrialResult, 'at' | 'sha256'>;

/** A model kept loaded, to be called again and again: what playing a policy needs. Close it when done — it is a process. */
export interface InferenceSession {
  /** The model's inputs as the runtime takes them: a size the model leaves open is 1. */
  readonly inputs: { name: string; dtype: string; shape: number[] }[];
  readonly outputs: string[];
  /** One call: every input's numbers by its name, row by row; every output's numbers by its name. */
  run(feeds: Record<string, number[]>): Promise<Record<string, number[]>>;
  /** Whether this runtime still owns a reachable process. */
  alive?(): boolean;
  close(): void;
}

/**
 * A runtime that runs a model file on this computer (package AI3). One runtime a file, listed where the server
 * starts; what runs them (ModelTrials), the MCP tools and the window read only this — so the next runtime is a file
 * and a line. Robot Studio implements no inference engine: a runtime here starts somebody else's.
 */
export interface InferenceRuntime {
  readonly id: string;
  readonly name: string;
  /** The formats it runs. */
  readonly formats: AiFormat[];
  /** Whether it can run here, and if not, why and what to do. */
  state(): RuntimeState;
  run(file: string, spec: TrialSpec, opts?: { signal?: AbortSignal; onProgress?: (progress: TrialProgress) => void }): Promise<TrialRun>;
  /** Loads the model and keeps it, for calling it step by step. */
  open(file: string, opts?: { signal?: AbortSignal }): Promise<InferenceSession>;
}
