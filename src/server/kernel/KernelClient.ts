import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { Feature } from '@core/solid';
import { localKernel, type BuildResult, type ExportFormat, type KernelApi, type PairQuery, type PairResult } from './Kernel';

const TIMEOUT_MS = 120_000;
/** shortcut: kernel shapes are not freed one by one; the worker is replaced after this many requests instead. Free them individually if a single session ever needs thousands of rebuilds a minute. */
const RECYCLE_AFTER = 150;

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
}

/**
 * The kernel in a worker thread, so a heavy boolean or a large STEP file never stalls
 * the MCP server or the UI. A request that runs too long kills the worker — that is the
 * only way to cancel the kernel — and the next request starts a fresh one.
 */
class WorkerKernel implements KernelApi {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private served = 0;

  constructor(private file: string) {}

  build(features: Feature[], assets: Record<string, Uint8Array>): Promise<BuildResult> {
    return this.call('build', [features, assets]) as Promise<BuildResult>;
  }

  exportAs(features: Feature[], assets: Record<string, Uint8Array>, format: ExportFormat): Promise<Uint8Array> {
    return this.call('exportAs', [features, assets, format]) as Promise<Uint8Array>;
  }

  interference(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<PairResult[]> {
    return this.call('interference', [shapes, assets, pairs]) as Promise<PairResult[]>;
  }

  private start(): Worker {
    const worker = new Worker(this.file);
    worker.on('message', (m: { id: number; ok: boolean; result?: unknown; error?: string }) => {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.ok) p.resolve(m.result);
      else p.reject(new Error(m.error));
      if (++this.served >= RECYCLE_AFTER && this.pending.size === 0) this.stop();
    });
    worker.on('error', (e: Error) => this.stop(`The geometry kernel crashed: ${e.message}`));
    worker.unref();
    return worker;
  }

  private stop(reason?: string): void {
    void this.worker?.terminate();
    this.worker = null;
    this.served = 0;
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(reason ?? 'The geometry kernel was restarted.'));
    }
    this.pending.clear();
  }

  private call(method: keyof KernelApi, args: unknown[]): Promise<unknown> {
    this.worker ??= this.start();
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(`The geometry kernel did not finish within ${TIMEOUT_MS / 1000} s and was stopped.`), TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      this.worker!.postMessage({ id, method, args });
    });
  }
}

/**
 * The kernel to use: in a worker thread when the built worker file sits next to the
 * running bundle (the app), in the calling thread otherwise (the headless tests).
 */
export function createKernel(): KernelApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'kernel-worker.js') : '';
  return file && existsSync(file) ? new WorkerKernel(file) : localKernel;
}
