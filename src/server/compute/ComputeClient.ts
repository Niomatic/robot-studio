import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { WorkerHost } from '../threads/WorkerHost';
import { localCompute, type ComputeApi } from './ComputeApi';

/** ComputeApi in a worker thread: a distance field of a large part takes a second, which the server's thread must not wait out. */
export class WorkerCompute implements ComputeApi {
  private host: WorkerHost;

  constructor(file: string) {
    this.host = new WorkerHost({ file, what: 'The background computation', timeoutMs: 120_000 });
  }

  distanceField(mesh: { positions: Float32Array; indices: Uint32Array }, cell?: number) {
    return this.host.call('distanceField', [mesh, cell]) as ReturnType<ComputeApi['distanceField']>;
  }

  kicadProject(input: Parameters<ComputeApi['kicadProject']>[0]) {
    return this.host.call('kicadProject', [input]) as ReturnType<ComputeApi['kicadProject']>;
  }
}

/** In a worker thread when the built worker sits next to the running bundle (the app); in the calling thread otherwise (the headless tests, a dev session started before the worker existed). */
export function createCompute(): ComputeApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'compute-worker.js') : '';
  return file && existsSync(file) ? new WorkerCompute(file) : localCompute;
}
