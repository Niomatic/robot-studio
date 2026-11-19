import { Worker } from 'node:worker_threads';

interface Request {
  id: number;
  method: string;
  args: unknown[];
  resolve(value: unknown): void;
  reject(error: Error): void;
}

export interface WorkerHostOptions {
  /** The built worker file. */
  file: string;
  /** What runs in it, as it is named in error messages: "The geometry kernel". */
  what: string;
  /** A request the worker has been on for longer than this kills the worker. */
  timeoutMs: number;
  /** Replace the worker after this many requests, for engines that do not free their memory. */
  recycleAfter?: number;
  /** Let the worker go when it has had nothing to do for this long: a thread that is only needed in bursts does not stay. */
  idleMs?: number;
}

/**
 * A heavy engine in a worker thread, so a long computation never stalls the MCP server or
 * the UI. Requests are `{ id, method, args }`, answers `{ id, ok, result | error }` (see
 * serve.ts).
 *
 * The worker is handed one request at a time, in the order they were asked (`first` puts
 * one ahead of those waiting). So the time limit of a request runs from the moment the
 * worker starts on it, not while it waits its turn; and a request that runs too long — the
 * worker is killed, the only way to stop such an engine — is the only one that fails: it is
 * answered with an error, and the requests behind it run on a fresh worker. (They used to
 * be posted all at once, each with its limit running: one long request then failed every
 * request waiting behind it.)
 */
export class WorkerHost {
  private worker: Worker | null = null;
  private waiting: Request[] = [];
  private running: (Request & { timer: NodeJS.Timeout }) | null = null;
  private seq = 0;
  private served = 0;
  private idle: NodeJS.Timeout | null = null;

  constructor(private options: WorkerHostOptions) {}

  call(method: string, args: unknown[], options: { first?: boolean } = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const request: Request = { id: ++this.seq, method, args, resolve, reject };
      if (options.first) this.waiting.unshift(request);
      else this.waiting.push(request);
      this.next();
    });
  }

  /** How much it has to do: the request the worker is on, and those waiting. */
  get load(): number {
    return this.waiting.length + (this.running ? 1 : 0);
  }

  private next(): void {
    if (this.running) return;
    const request = this.waiting.shift();
    if (!request) return this.rest();
    if (this.idle) clearTimeout(this.idle);
    this.idle = null;
    const { what, timeoutMs } = this.options;
    const worker = (this.worker ??= this.start());
    const timer = setTimeout(() => this.fail(worker, `${what} did not finish within ${timeoutMs / 1000} s and was stopped.`), timeoutMs);
    this.running = { ...request, timer };
    try {
      worker.postMessage({ id: request.id, method: request.method, args: request.args });
    } catch (e) {
      // What cannot be handed over is that request's own failure; the worker is as it was.
      clearTimeout(timer);
      this.running = null;
      request.reject(e instanceof Error ? e : new Error(String(e)));
      this.next();
    }
  }

  private start(): Worker {
    const { file, what, recycleAfter } = this.options;
    const worker = new Worker(file);
    worker.on('message', (m: { id: number; ok: boolean; result?: unknown; error?: string }) => {
      const run = this.running;
      if (this.worker !== worker || !run || run.id !== m.id) return;
      clearTimeout(run.timer);
      this.running = null;
      if (recycleAfter && ++this.served >= recycleAfter) this.retire(worker);
      if (m.ok) run.resolve(m.result);
      else run.reject(new Error(m.error));
      this.next();
    });
    worker.on('error', (e: Error) => this.fail(worker, `${what} crashed: ${e.message}`));
    worker.on('exit', () => this.fail(worker, `${what} stopped unexpectedly.`));
    worker.unref();
    return worker;
  }

  /** Nothing left to do: after `idleMs` of that, the worker is let go. */
  private rest(): void {
    const { idleMs } = this.options;
    const worker = this.worker;
    if (!idleMs || !worker || this.idle) return;
    this.idle = setTimeout(() => {
      this.idle = null;
      if (this.worker === worker && !this.running) this.retire(worker);
    }, idleMs);
    this.idle.unref?.();
  }

  /** Lets go of a worker that is on nothing; the next request starts a fresh one. */
  private retire(worker: Worker): void {
    this.worker = null;
    this.served = 0;
    void worker.terminate();
  }

  /** The worker is lost (killed for running too long, crashed, gone): the request it was on fails, those waiting go on with a fresh one. */
  private fail(worker: Worker, reason: string): void {
    // A worker that was already replaced has nothing left to answer.
    if (this.worker !== worker) return;
    const run = this.running;
    this.running = null;
    this.retire(worker);
    if (run) {
      clearTimeout(run.timer);
      run.reject(new Error(reason));
    }
    this.next();
  }
}
