import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DriveFrame, DriveGrab, MotionRun } from '@core/drive';
import type { Mjcf } from '@core/mjcf';
import { WorkerHost } from '../threads/WorkerHost';
import { localDrive, type DriveApi } from './DriveApi';
import type { StandReport } from './SimEngine';

/** The physics engine in a worker thread: stepping a drive in real time, or standing the robot up after a change, never stalls the MCP server or the window. */
class WorkerDrive implements DriveApi {
  private host: WorkerHost;
  private trials: WorkerHost;

  constructor(file: string) {
    this.host = new WorkerHost({ file, what: 'The physics engine', timeoutMs: 10_000 });
    this.trials = new WorkerHost({ file, what: 'The drive base simulation', timeoutMs: 10_000, idleMs: 30_000 });
  }

  start(mjcf: Mjcf): Promise<DriveFrame> {
    return this.host.call('start', [mjcf]) as Promise<DriveFrame>;
  }

  advance(seconds: number, targets: Record<string, number>, grab?: DriveGrab | null, motion?: boolean, rates?: Record<string, number>): Promise<DriveFrame> {
    return this.host.call('advance', [seconds, targets, grab ?? null, motion ?? false, rates]) as Promise<DriveFrame>;
  }

  stop(): Promise<void> {
    return this.host.call('stop', []) as Promise<void>;
  }

  stand(mjcf: Mjcf, seconds?: number): Promise<StandReport> {
    return this.host.call('stand', [mjcf, seconds]) as Promise<StandReport>;
  }

  base(mjcf: Mjcf, targets: Record<string, number>, rates: Record<string, number>, seconds: number): Promise<MotionRun> {
    return this.trials.call('base', [mjcf, targets, rates, seconds]) as Promise<MotionRun>;
  }
}

/** In a worker thread when the built worker file sits next to the running bundle (the app); in the calling thread otherwise (the headless tests, or a dev session started before the worker was added). */
export function createDrive(): DriveApi {
  const file = typeof __dirname === 'string' ? join(__dirname, 'sim-worker.js') : '';
  return file && existsSync(file) ? new WorkerDrive(file) : localDrive;
}
