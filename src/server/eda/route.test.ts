import { expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BoardService } from '../board/BoardService';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import type { EdaApi } from './Eda';

it('does not report a dense or incomplete route as clean when its engine leaves copper open', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'robot-route-incomplete-'));
  const store = new ProjectStore(folder);
  store.project = electricalFixture();
  const eda = { route: async () => ({ traces: [], vias: [], ms: 1 }), check: async () => [] } as unknown as EdaApi;
  const result = await new BoardService(store, eda, join(folder, 'exports')).autoroute('test');
  expect(result.ok).toBe(false);
  expect(result.unrouted.length).toBeGreaterThan(0);
});
