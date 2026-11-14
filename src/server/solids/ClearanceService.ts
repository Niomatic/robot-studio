import { createHash } from 'node:crypto';
import { clearanceIssue } from '@core/clearance';
import { relativeMove, toWorld } from '@core/interference';
import { moduleFeatures } from '@core/solidShape';
import type { KernelApi } from '../kernel/Kernel';
import type { ProjectStore } from '../store';
import type { SolidService } from './SolidService';

/** Exact measurements are queries on one project snapshot; they never move its parts. */
export class ClearanceService {
  constructor(private store: ProjectStore, private kernel: KernelApi, private solids: SolidService) {}

  async measure(a: string, b: string, minimum_mm = 0) {
    if (!Number.isFinite(minimum_mm) || minimum_mm < 0) throw new Error('Minimum clearance must be a finite number of millimetres, at least 0.');
    if (a === b) throw new Error('Choose two different parts to measure.');
    const { project, lookup, rev } = this.store;
    const parts = [a, b].map((id) => {
      const part = project.parts.find((p) => p.id === id);
      if (!part) throw new Error(`Part "${id}" does not exist.`);
      const def = lookup(part.moduleId);
      if (!def) throw new Error(`Module "${part.moduleId}" is missing.`);
      const features = moduleFeatures(def);
      if (!features.length) throw new Error(`${id} has no solid geometry to measure.`);
      const key = createHash('sha256').update(JSON.stringify(features)).digest('hex');
      return { part, def, features, key };
    });
    const [first, second] = parts;
    const shapes = Object.fromEntries(parts.map((p) => [p.key, p.features]));
    const assets = this.solids.assetsFor(parts.flatMap((p) => p.features));
    const [result] = await this.kernel.distance(shapes, assets, [{ a: first.key, b: second.key, move: relativeMove(first.part, second.part) }]);
    if (!result) throw new Error('The CAD kernel did not return the measurement.');
    const issue = clearanceIssue(a, b, result, minimum_mm, first.part, (id) => parts.find((p) => p.part.id === id)?.def.name ?? id);
    const stale = this.store.project.id !== project.id || this.store.rev !== rev || parts.some(({ part, key }) => {
      const current = this.store.lookup(part.moduleId);
      return !current || createHash('sha256').update(JSON.stringify(moduleFeatures(current))).digest('hex') !== key;
    });
    return {
      source: { projectId: project.id, revision: rev }, a, b, minimum_mm, frame: 'world' as const, stale,
      ...result,
      ...(result.status !== 'failed' ? { pointA: toWorld(first.part, result.pointA), pointB: toWorld(first.part, result.pointB) } : {}),
      ok: !stale && result.status !== 'failed' && result.status !== 'overlap' && result.distance_mm >= minimum_mm,
      issues: issue ? [issue] : [],
    };
  }
}
