import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { WorkerHost } from '../threads/WorkerHost';
import { localCompute, type ComputeApi, type ComputeOptions } from './ComputeApi';

/** At most this many threads lay wires, and never more than half the machine's. */
const MAX_LANES = 4;

/**
 * ComputeApi in worker threads: a distance field of a large part takes a second, laying a robot's wires more — which
 * the server's thread must not wait out. Wires are independent of each other, so their jobs are shared out between a
 * few threads (the one with the least to do takes the next); everything else goes to the first. A thread that has had
 * nothing to do for a minute is let go, and started again when it is needed.
 */
export class WorkerCompute implements ComputeApi {
  private hosts: WorkerHost[];
  readonly lanes: number;

  constructor(file: string, lanes = Math.max(1, Math.min(MAX_LANES, Math.floor(availableParallelism() / 2)))) {
    this.lanes = lanes;
    this.hosts = Array.from({ length: lanes }, () => new WorkerHost({ file, what: 'The background computation', timeoutMs: 120_000, idleMs: 60_000 }));
  }

  private get free(): WorkerHost {
    return this.hosts.reduce((best, host) => (host.load < best.load ? host : best));
  }

  distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell?: number) {
    return this.hosts[0].call('distanceField', [mesh, cell]) as ReturnType<ComputeApi['distanceField']>;
  }

  kicadProject(input: Parameters<ComputeApi['kicadProject']>[0]) {
    return this.hosts[0].call('kicadProject', [input]) as ReturnType<ComputeApi['kicadProject']>;
  }

  layWires(job: Parameters<ComputeApi['layWires']>[0], options?: ComputeOptions) {
    return this.free.call('layWires', [job], { first: options?.urgent }) as ReturnType<ComputeApi['layWires']>;
  }

  clashWires(job: Parameters<ComputeApi['clashWires']>[0], options?: ComputeOptions) {
    return this.free.call('clashWires', [job], { first: options?.urgent }) as ReturnType<ComputeApi['clashWires']>;
  }

  toolpathSummary(bytes: Uint8Array, machine?: Parameters<ComputeApi['toolpathSummary']>[1]) {
    return this.free.call('toolpathSummary', [bytes, machine]) as ReturnType<ComputeApi['toolpathSummary']>;
  }
}

/** In worker threads when the built worker sits next to the running bundle (the app); in the calling thread otherwise (the headless tests, a dev session started before the worker existed). */
export function createCompute(): ComputeApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'compute-worker.js') : '';
  return file && existsSync(file) ? new WorkerCompute(file) : localCompute;
}
