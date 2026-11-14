import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { EdaApi } from '../eda/Eda';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { BoardService } from './BoardService';

it('rejects routing when a shared catalog definition changes without a project revision', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-route-catalog-')), store = new ProjectStore(folder);
  store.project = electricalFixture();
  const lookup = store.lookup;
  let changed = false, release!: () => void;
  Object.defineProperty(store, 'lookup', { get: () => (id: string) => {
    const def = lookup(id);
    return def && changed ? { ...def, description: 'Updated source rating during routing' } : def;
  } });
  const eda: EdaApi = { ...localEda, route: async () => {
    await new Promise<void>((resolve) => { release = resolve; });
    return { traces: [{ net: 'SIGNAL', width: .25, layer: 'top', points: [[20, 20], [40, 20]] }], vias: [], ms: 1 };
  } };
  const before = JSON.stringify(store.project.pcb), revision = store.rev;
  const routing = new BoardService(store, eda, join(folder, 'exports')).autoroute('test', 'PCB1');
  changed = true; release();
  await expect(routing).rejects.toThrow('design changed');
  expect(store.rev).toBe(revision);
  expect(JSON.stringify(store.project.pcb)).toBe(before);
});
