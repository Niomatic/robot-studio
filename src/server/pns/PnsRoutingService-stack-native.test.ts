import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { locateKicad } from '../kicad/locator';
import { ProjectStore } from '../store';
import { locatePns } from './locator';
import { PnsRoutingService } from './PnsRoutingService';

// KiCad's own Push & Shove on the deeper stacks (brief 156): an inner layer of an eight- and a ten-layer board.
for (const [count, layer] of [[8, 'inner6'], [10, 'inner8']] as const) it(`routes on ${layer} of a ${count}-layer board with actual PNS and commits one Undo`, async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), `robot-native-pns-${count}-`)));
  store.project = electricalFixture(); store.project.pcb.traces = [];
  store.project.pcb.stackup = { copperLayers: count, thickness: 1.6, copperThickness: .035 };
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), [first, last] = store.project.parts;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: store.project.nets[0].id, at: [20, 20], layer, anchorId: `${first.id}.SIG` });
    await service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${last.id}.SIG` });
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces.length).toBeGreaterThan(0);
    expect(store.project.pcb.traces.every((trace) => trace.layer === layer)).toBe(true);
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 90000);
