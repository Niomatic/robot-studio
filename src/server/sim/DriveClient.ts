import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DriveFrame } from '@core/drive';
import type { Mjcf } from '@core/mjcf';
import { WorkerHost } from '../threads/WorkerHost';
import { localDrive, type DriveApi } from './DriveApi';

/** The physics drive in a worker thread: stepping in real time never stalls the MCP server or the window. */
class WorkerDrive implements DriveApi {
  private host: WorkerHost;

  constructor(file: string) {
    this.host = new WorkerHost({ file, what: 'The physics engine', timeoutMs: 10_000 });
  }

  start(mjcf: Mjcf): Promise<DriveFrame> {
    return this.host.call('start', [mjcf]) as Promise<DriveFrame>;
  }

  advance(seconds: number, targets: Record<string, number>): Promise<DriveFrame> {
    return this.host.call('advance', [seconds, targets]) as Promise<DriveFrame>;
  }

  stop(): Promise<void> {
    return this.host.call('stop', []) as Promise<void>;
  }
}

/** In a worker thread when the built worker file sits next to the running bundle (the app); in the calling thread otherwise (the headless tests, or a dev session started before the worker was added). */
export function createDrive(): DriveApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'sim-worker.js') : '';
  return file && existsSync(file) ? new WorkerDrive(file) : localDrive;
}
