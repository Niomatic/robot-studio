import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import { normalizePcbZone, pcbZoneFillStatus } from '@core/pcbZones';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { ZoneFillService } from './ZoneFillService';
import { locateZoneEngine } from './provider';

it('commits actual native fill connectivity as one guarded Undo and retains a current job', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-native-service-')));
  store.project = electricalFixture();
  const pcb = store.project.pcb;
  pcb.traces = [];
  pcb.zones = [normalizePcbZone({ id: 'connected', layer: 'top', netId: store.project.nets[0].id, polygon: { outer: [[1, 1], [pcb.width - 1, 1], [pcb.width - 1, pcb.height - 1], [1, pcb.height - 1]], holes: [] } }, pcb)];
  const service = new ZoneFillService(store, localEda), before = structuredClone(store.project), revision = store.rev;
  try {
    expect(ratsnest(store.project, store.lookup)).toHaveLength(1);
    const job = service.start({ projectId: store.project.id, boardId: 'PCB1' }, 'native-test');
    await expect.poll(() => service.job(job.id).status, { timeout: 45000 }).toBe('completed');
    const result = service.job(job.id);
    expect(result.stale).toBe(false); expect(result.result?.stale).toBe(false);
    expect(result.result?.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
    expect(pcbZoneFillStatus(store.project, store.lookup)).toBe('current');
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(store.rev).toBe(revision + 1);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    expect(service.job(job.id).stale).toBe(true);
  } finally { service.close(); store.flush(); }
}, 60000);
