import { EventEmitter } from 'node:events';
import type { BackgroundJob } from '@core/jobs';

/** What a job is: one key at a time, newest first. */
export interface JobSpec {
  /** One piece of work: "pcb.fill:PCB1", "diagnostics". A newer job of the same key supersedes the one before. */
  key: string;
  /** What the person reads: "Filling copper pours". */
  label: string;
  /** The place it belongs to, when it belongs to one. */
  place?: BackgroundJob['place'];
  /** Waits this long first; another job of the same key meanwhile takes its place and this one never starts. */
  debounceMs?: number;
  /** "supersede" (default) aborts the running job of the same key; "queue" waits for it — work that must not be torn halfway. */
  mode?: 'supersede' | 'queue';
  /** Whether the person may stop it from the window. */
  cancellable?: boolean;
  /** Aborting this aborts the job too (a session that ends). */
  signal?: AbortSignal;
}

export interface JobContext {
  readonly signal: AbortSignal;
  /** Where it stands: a share done (0–1) or null while that is not known, and what it is doing now. */
  progress(value: number | null, detail?: string): void;
  /** Throws the reason once the job was superseded or cancelled; call it between steps. */
  check(): void;
}

/** The reason a job stopped early. Callers that started it again let this one go quietly (isJobAbort). */
export class JobAborted extends Error {
  constructor(readonly why: 'superseded' | 'cancelled', label: string) {
    super(why === 'superseded' ? `${label}: started again with newer input.` : `${label}: stopped.`);
    this.name = 'AbortError';
  }
}
export const isJobAbort = (error: unknown): boolean => error instanceof JobAborted || error instanceof Error && error.name === 'AbortError';

interface Entry { job: BackgroundJob; controller: AbortController; done: Promise<unknown> }

/**
 * The server's background work, so that nothing long runs unseen or twice (brief 154). Every job has a key: a newer one
 * aborts (or waits for) the one before, quick repeats are debounced into one, and every job says where it stands. The
 * window draws them in the strip at its foot and an agent lists them; "change" fires on every change.
 */
export class Jobs extends EventEmitter {
  private running = new Map<string, Entry>();
  private waiting = new Map<string, { timer: NodeJS.Timeout; reject: (error: Error) => void }>();
  private seq = 0;

  get list(): BackgroundJob[] {
    return [...this.running.values()].map((entry) => ({ ...entry.job })).sort((a, b) => a.startedAt - b.startedAt);
  }

  run<T>(spec: JobSpec, work: (job: JobContext) => Promise<T>): Promise<T> {
    const pending = this.waiting.get(spec.key);
    if (pending) { clearTimeout(pending.timer); this.waiting.delete(spec.key); pending.reject(new JobAborted('superseded', spec.label)); }
    if (!spec.debounceMs) return this.start(spec, work);
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { this.waiting.delete(spec.key); this.start(spec, work).then(resolve, reject); }, spec.debounceMs);
      timer.unref?.();
      this.waiting.set(spec.key, { timer, reject });
    });
  }

  /** Stops a job the person or an agent no longer wants. False when it is not running or cannot be stopped. */
  cancel(id: number): boolean {
    const entry = [...this.running.values()].find((item) => item.job.id === id);
    if (!entry?.job.cancellable) return false;
    entry.controller.abort(new JobAborted('cancelled', entry.job.label));
    return true;
  }

  private async start<T>(spec: JobSpec, work: (job: JobContext) => Promise<T>): Promise<T> {
    const before = this.running.get(spec.key);
    if (before && (spec.mode ?? 'supersede') === 'supersede') before.controller.abort(new JobAborted('superseded', before.job.label));
    if (before && spec.mode === 'queue') await before.done.catch(() => undefined);
    const controller = new AbortController();
    const outer = spec.signal, follow = () => controller.abort(outer?.reason ?? new JobAborted('cancelled', spec.label));
    if (outer?.aborted) follow(); else outer?.addEventListener('abort', follow, { once: true });
    const job: BackgroundJob = { id: ++this.seq, key: spec.key, label: spec.label, progress: null, startedAt: Date.now(), cancellable: spec.cancellable ?? false, ...(spec.place ? { place: spec.place } : {}) };
    const context: JobContext = {
      signal: controller.signal,
      progress: (value, detail) => {
        if (controller.signal.aborted) return;
        job.progress = value === null ? null : Math.max(0, Math.min(1, value));
        if (detail !== undefined) job.detail = detail;
        this.emit('change');
      },
      check: () => { if (controller.signal.aborted) throw controller.signal.reason instanceof Error ? controller.signal.reason : new JobAborted('cancelled', spec.label); },
    };
    const done = (async () => { context.check(); return work(context); })();
    const entry: Entry = { job, controller, done };
    this.running.set(spec.key, entry);
    this.emit('change');
    try { return await done; }
    finally {
      outer?.removeEventListener('abort', follow);
      // A job that was superseded has already left its key to the newer one.
      if (this.running.get(spec.key) === entry) this.running.delete(spec.key);
      this.emit('change');
    }
  }
}
