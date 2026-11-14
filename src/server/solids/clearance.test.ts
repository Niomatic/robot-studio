import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { localKernel } from '../kernel/Kernel';
import { ProjectStore } from '../store';
import { ClearanceService } from './ClearanceService';
import { SolidService } from './SolidService';

let store: ProjectStore;
let service: ClearanceService;
let solids: SolidService;

beforeAll(() => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-clearance-'));
  store = new ProjectStore(dir);
  solids = new SolidService(store, localKernel, dir);
  store.dispatch({ type: 'module.define', module: {
    id: 'test.clearance-box', name: 'Test box', domain: 'mechanical', category: 'custom', specs: {},
    geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 10] } }] },
  } }, 'test');
  store.dispatch({ type: 'part.add', moduleId: 'test.clearance-box', position: [100, 20, 30] }, 'test');
  store.dispatch({ type: 'part.add', moduleId: 'test.clearance-box', position: [113, 20, 30] }, 'test');
  service = new ClearanceService(store, localKernel, solids);
});

afterAll(() => store?.flush());

describe('placed-part clearance', () => {
  it('reports exact world points and a shortfall without editing the project', async () => {
    const rev = store.rev;
    const report = await service.measure('P1', 'P2', 4);
    expect(report.status).toBe('separated');
    if (report.status === 'failed') throw new Error(report.error);
    expect(report.distance_mm).toBeCloseTo(3, 5);
    expect(report.pointA[0]).toBeCloseTo(105, 5);
    expect(report.pointB[0]).toBeCloseTo(108, 5);
    expect(report.issues[0].parts).toEqual(['P1', 'P2']);
    expect(report.ok).toBe(false);
    expect(report.stale).toBe(false);
    expect(store.rev).toBe(rev);
    expect((await service.measure('P1', 'P2', 2)).ok).toBe(true);
  });

  it('rejects invalid targets and gaps before calling the kernel', async () => {
    await expect(service.measure('P1', 'P1')).rejects.toThrow('different');
    await expect(service.measure('P1', 'missing')).rejects.toThrow('does not exist');
    await expect(service.measure('P1', 'P2', NaN)).rejects.toThrow('finite');
  });

  it('marks a snapshot stale if the design changes during measurement', async () => {
    const delayed = new ClearanceService(store, { ...localKernel, distance: async (...args) => {
      store.dispatch({ type: 'project.meta', name: 'Edited during measurement' }, 'test');
      return localKernel.distance(...args);
    } }, solids);
    const report = await delayed.measure('P1', 'P2');
    expect(report.stale).toBe(true);
    expect(report.ok).toBe(false);
  });

  it('marks changed library geometry stale even when the project revision did not change', async () => {
    const module = { id: 'test.clearance-library', name: 'Library box', domain: 'mechanical', category: 'custom', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [10, 10, 10] } }] } };
    store.defineLibraryModule(module);
    const first = store.dispatch({ type: 'part.add', moduleId: module.id, position: [0, 0, 30] }, 'test').id as string;
    const second = store.dispatch({ type: 'part.add', moduleId: module.id, position: [13, 0, 30] }, 'test').id as string;
    const rev = store.rev;
    const delayed = new ClearanceService(store, { ...localKernel, distance: async (...args) => {
      store.defineLibraryModule({ ...module, geometry: { primitives: [{ shape: { type: 'box', size: [12, 10, 10] } }] } });
      return localKernel.distance(...args);
    } }, solids);
    const report = await delayed.measure(first, second, 2);
    expect(store.rev).toBe(rev);
    expect(report.stale).toBe(true);
    expect(report.ok).toBe(false);
    if (report.status === 'failed') throw new Error(report.error);
    expect(report.distance_mm).toBeCloseTo(3, 5);
    const current = await service.measure(first, second, 2);
    expect(current.stale).toBe(false);
    expect(current.ok).toBe(false);
    if (current.status === 'failed') throw new Error(current.error);
    expect(current.distance_mm).toBeCloseTo(1, 5);
  });
});
