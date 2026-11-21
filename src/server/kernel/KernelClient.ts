import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DistanceResult } from '@core/clearance';
import type { DrawingGeometry, ViewRequest } from '@core/drawing/types';
import type { Feature, Topology } from '@core/solid';
import { WorkerHost } from '../threads/WorkerHost';
import { localKernel, type BuildResult, type ExportFormat, type KernelApi, type PairQuery, type PairResult, type SnapshotResult } from './Kernel';

/** The kernel in a worker thread, so a heavy boolean or a large STEP file never stalls the server. */
class WorkerKernel implements KernelApi {
  // shortcut: kernel shapes are not freed one by one; the worker is replaced after 150 requests instead. Free them individually if a single session ever needs thousands of rebuilds a minute.
  private host: WorkerHost;

  constructor(file: string) {
    this.host = new WorkerHost({ file, what: 'The geometry kernel', timeoutMs: 120_000, recycleAfter: 150 });
  }

  build(features: Feature[], assets: Record<string, Uint8Array>): Promise<BuildResult> {
    return this.host.call('build', [features, assets]) as Promise<BuildResult>;
  }

  snapshot(features: Feature[], assets: Record<string, Uint8Array>, featureOwners = false): Promise<SnapshotResult> {
    return this.host.call('snapshot', [features, assets, featureOwners]) as Promise<SnapshotResult>;
  }

  exportAs(features: Feature[], assets: Record<string, Uint8Array>, format: ExportFormat): Promise<Uint8Array> {
    return this.host.call('exportAs', [features, assets, format]) as Promise<Uint8Array>;
  }

  topology(features: Feature[], assets: Record<string, Uint8Array>): Promise<Topology> {
    return this.host.call('topology', [features, assets]) as Promise<Topology>;
  }

  interference(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<PairResult[]> {
    return this.host.call('interference', [shapes, assets, pairs]) as Promise<PairResult[]>;
  }

  distance(shapes: Record<string, Feature[]>, assets: Record<string, Uint8Array>, pairs: PairQuery[]): Promise<DistanceResult[]> {
    return this.host.call('distance', [shapes, assets, pairs]) as Promise<DistanceResult[]>;
  }

  drawing(features: Feature[], assets: Record<string, Uint8Array>, views: ViewRequest[]): Promise<DrawingGeometry> {
    return this.host.call('drawing', [features, assets, views]) as Promise<DrawingGeometry>;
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
