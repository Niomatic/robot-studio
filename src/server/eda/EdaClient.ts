import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { CircuitElement, DrcFinding, RouteRequest, RouteResult } from '@core/boardCircuit';
import { WorkerHost } from '../threads/WorkerHost';
import { localEda, type EdaApi } from './Eda';
import type { GeometryFinding } from './geometryFindings';

/** The EDA core in a worker thread: routing a board takes seconds and must not stall the server. */
export class WorkerEda implements EdaApi {
  private host: WorkerHost;

  constructor(file: string) {
    this.host = new WorkerHost({ file, what: 'The EDA core', timeoutMs: 180_000 });
  }

  route(request: RouteRequest, options?: { toolsDir?: string }): Promise<RouteResult> {
    return this.host.call('route', [request, options]) as Promise<RouteResult>;
  }

  check(circuit: CircuitElement[], size: { width: number; height: number }): Promise<DrcFinding[]> {
    return this.host.call('check', [circuit, size]) as Promise<DrcFinding[]>;
  }

  checkGeometry(circuit: CircuitElement[], size: { width: number; height: number }): Promise<GeometryFinding[]> {
    return this.host.call('checkGeometry', [circuit, size]) as Promise<GeometryFinding[]>;
  }

  gerbers(circuit: CircuitElement[]): Promise<Record<string, string>> {
    return this.host.call('gerbers', [circuit]) as Promise<Record<string, string>>;
  }

  kicadPcb(circuit: CircuitElement[]): Promise<string> {
    return this.host.call('kicadPcb', [circuit]) as Promise<string>;
  }
}

/** In a worker thread when the built worker file sits next to the running bundle (the app); in the calling thread otherwise (the headless tests). */
export function createEda(): EdaApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'eda-worker.js') : '';
  return file && existsSync(file) ? new WorkerEda(file) : localEda;
}
