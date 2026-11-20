/** A piece of work the server does in the background (brief 154), as the window and agents are told about it. */
export interface BackgroundJob {
  id: number;
  /** One piece of work: a newer job of the same key takes this one's place. */
  key: string;
  label: string;
  /** What it is doing now. */
  detail?: string;
  /** The share done, 0–1; null while that is not known. */
  progress: number | null;
  /** When it started, in ms since 1970. */
  startedAt: number;
  cancellable: boolean;
  /** The place of the window it belongs to. */
  place?: 'robot' | 'motion' | 'schematic' | 'pcb' | 'code' | 'ai' | 'parts' | 'project' | 'build';
}

/** A job that ends this quickly is not worth a flicker at the foot of the window. */
export const JOB_SHOWN_AFTER_MS = 300;
