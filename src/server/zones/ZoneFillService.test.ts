import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pcbZoneFillSource } from '@core/pcbZones';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { ZoneFillService } from './ZoneFillService';
import { fillNativeZones, type NativeZoneResult } from './provider';

vi.mock('./provider', () => ({ fillNativeZones: vi.fn(), locateZoneEngine: vi.fn() }));
let store: ProjectStore, service: ZoneFillService;
beforeEach(() => {
  store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-service-'))); store.project = electricalFixture();
  service = new ZoneFillService(store, localEda); vi.mocked(fillNativeZones).mockReset();
});
afterEach(() => { service.close(); store.flush(); });
function output(): NativeZoneResult {
  return { fill: { source: pcbZoneFillSource(store.project, store.lookup), engine: 'kicad', version: '10.0.8', zones: [] }, boardText: '', origin: [0, 0], findings: [] };
}
function pending() {
  let resolve!: (value: NativeZoneResult) => void, reject!: (value: Error) => void;
  const promise = new Promise<NativeZoneResult>((yes, no) => { resolve = yes; reject = no; });
  vi.mocked(fillNativeZones).mockReturnValueOnce(promise);
  return { resolve, reject };
}

it('stores verified fill as one Undo while preserving a non-stale completed job', async () => {
  const before = structuredClone(store.project), revision = store.rev;
  vi.mocked(fillNativeZones).mockResolvedValueOnce(output());
  const job = service.start({ projectId: store.project.id, boardId: 'PCB1' }, 'test');
  await vi.waitFor(() => expect(service.job(job.id).status).toBe('completed'));
  const result = service.job(job.id).result!;
  expect(service.job(job.id).stale).toBe(false);
  expect(result).toMatchObject({ stale: false, result: { zones: 0 } });
  expect(store.project.pcb.zoneFill).toEqual(result.fill); expect(store.rev).toBe(revision + 1);
  expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
});

it.each(['revision', 'catalog', 'physical', 'project'] as const)('aborts and discards a late native result when %s changes', async (change) => {
  const gate = pending(), native = output(), job = service.start();
  if (change === 'revision') store.rev++;
  if (change === 'catalog') store.project.customModules[0].name += ' changed';
  if (change === 'physical') store.project.pcb.traces[0].width = .6;
  if (change === 'project') store.project.id += '-other';
  store.emit(change === 'catalog' ? 'catalog' : 'project');
  expect(vi.mocked(fillNativeZones).mock.calls[0][3]?.signal?.aborted).toBe(true);
  gate.resolve(native); await vi.waitFor(() => expect(service.job(job.id).status).toBe('cancelled'));
  expect(service.job(job.id).stale).toBe(true); expect(store.project.pcb.zoneFill).toBeUndefined();
});

it('stops a running fill when a newer one of the board is asked for (brief 154)', async () => {
  const first = pending(), older = service.start();
  expect(vi.mocked(fillNativeZones).mock.calls[0][3]?.signal?.aborted).toBe(false);
  pending(); const newer = service.start();
  expect(vi.mocked(fillNativeZones).mock.calls[0][3]?.signal?.aborted).toBe(true);
  first.resolve(output());
  await vi.waitFor(() => expect(service.job(older.id)).toMatchObject({ status: 'cancelled', error: 'A newer fill of this board took its place.' }));
  expect(service.job(newer.id).status).toBe('running');
});

it('retains failures for polling and permits a new job after failure', async () => {
  const gate = pending(), job = service.start();
  gate.reject(new Error('Native fill failed'));
  await vi.waitFor(() => expect(service.job(job.id)).toMatchObject({ status: 'failed', error: 'Native fill failed' }));
  vi.mocked(fillNativeZones).mockResolvedValueOnce(output());
  expect((await service.fill()).stale).toBe(false);
});

it('explicit cancellation never publishes a successful late result', async () => {
  const gate = pending(), native = output(), job = service.start();
  service.cancel(job.id); gate.resolve(native);
  await vi.waitFor(() => expect(service.job(job.id).status).toBe('cancelled'));
  expect(store.project.pcb.zoneFill).toBeUndefined();
});
