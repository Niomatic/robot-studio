import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { localKernel } from '../kernel/Kernel';
import { ProjectStore } from '../store';
import { SolidService } from './SolidService';

const part = { id: 'test.guarded', name: 'Guarded part', domain: 'mechanical', category: 'custom', specs: {}, solid: { features: [{ op: 'box', size: [10, 10, 10] }] } };

it('refuses a stale caller or an edit made while the kernel builds', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'robot-solid-guard-'));
  const store = new ProjectStore(dir);
  const service = new SolidService(store, { ...localKernel, build: async (...args) => {
    store.dispatch({ type: 'project.meta', name: 'Newer design' }, 'test');
    return localKernel.build(...args);
  } }, dir);
  await expect(service.defineModule(part, 'test', { source: { projectId: 'old-project', revision: 0 } })).rejects.toThrow('Nothing was stored');
  expect(store.rev).toBe(0);
  await expect(service.defineModule(part, 'test')).rejects.toThrow('Nothing was stored');
  expect(store.project.name).toBe('Newer design');
  expect(store.project.customModules).toHaveLength(0);
  store.flush();
});
