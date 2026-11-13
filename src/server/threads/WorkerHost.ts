import { Worker } from 'node:worker_threads';

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

export interface WorkerHostOptions {
  /** The built worker file. */
  file: string;
  /** What runs in it, as it is named in error messages: "The geometry kernel". */
  what: string;
  /** A request that runs longer than this kills the worker. */
  timeoutMs: number;
  /** Replace the worker after this many requests, for engines that do not free their memory. */
  recycleAfter?: number;
}

/**
 * A heavy engine in a worker thread, so a long computation never stalls the MCP server or
 * the UI. Requests are `{ id, method, args }`, answers `{ id, ok, result | error }` (see
 * serve.ts). A request that runs too long kills the worker — the only way to cancel such
 * an engine — and the next request starts a fresh one.
 */
export class WorkerHost {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private served = 0;

  constructor(private options: WorkerHostOptions) {}

  call(method: string, args: unknown[]): Promise<unknown> {
    const { what, timeoutMs } = this.options;
    this.worker ??= this.start();
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(`${what} did not finish within ${timeoutMs / 1000} s and was stopped.`), timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.worker!.postMessage({ id, method, args });
    });
  }

  private start(): Worker {
    const { file, what, recycleAfter } = this.options;
    const worker = new Worker(file);
    worker.on('message', (m: { id: number; ok: boolean; result?: unknown; error?: string }) => {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.ok) p.resolve(m.result);
      else p.reject(new Error(m.error));
      if (recycleAfter && ++this.served >= recycleAfter && this.pending.size === 0) this.stop();
    });
    worker.on('error', (e: Error) => this.stop(`${what} crashed: ${e.message}`));
    worker.unref();
    return worker;
  }

  private stop(reason?: string): void {
    void this.worker?.terminate();
    this.worker = null;
    this.served = 0;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(reason ?? `${this.options.what} was restarted.`));
    }
    this.pending.clear();
  }
}
