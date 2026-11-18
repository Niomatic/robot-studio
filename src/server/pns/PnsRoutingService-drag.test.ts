import { expect, it, vi } from 'vitest';
import { ratsnest } from '@core/pcb';
import { normalizePcbNetClasses } from '@core/pcbNetClasses';
import { attachPcbZoneFill, currentPcbZoneFill, normalizePcbKeepout, normalizePcbZone } from '@core/pcbZones';
import { localEda } from '../eda/Eda';
import { PnsRoutingService } from './PnsRoutingService';
import { copperDragFixture, viaDragFixture } from './dragFixture';
import { nativeRouteDrc } from './nativeDrc';
import { locatePns, PNS_SOURCE_COMMIT, PNS_VERSION } from './locator';
import { resolvePnsDrag } from './drag';
import { pnsSnapshot } from './snapshot';
import { fillNativeZones } from '../zones/provider';

it('resolves only canonical source copper and exposes honest native gesture constraints', () => {
  const store = viaDragFixture();
  try {
    const board = pnsSnapshot(store.project, store.lookup), args = { kind: 'slide' as const, anchorId: 'V1', at: [15, 10] as [number, number], layer: 'top' as const };
    expect(() => resolvePnsDrag(board, args)).toThrow(/use Drag/);
    expect(() => resolvePnsDrag(board, { ...args, anchorId: 'pad:J1.1' })).toThrow(/canonical/);
    expect(() => resolvePnsDrag(board, { ...args, anchorId: 'A0:0', layer: 'bottom' })).toThrow(/source layer/);
    expect(() => resolvePnsDrag(board, { ...args, anchorId: 'A0:0', kind: 'drag', behavior: 'shove' })).toThrow(/Highlight/);
    expect(resolvePnsDrag(board, { ...args, anchorId: 'A0:0', kind: 'drag' }).behavior).toBe('highlight');
  } finally { store.flush(); }
});

it('rejects an old hash-pinned helper without Drag capability before initializing it', async () => {
  const store = copperDragFixture(), call = vi.fn(async () => ({ engine: 'kicad-pns', version: PNS_VERSION, sourceCommit: PNS_SOURCE_COMMIT })), close = vi.fn();
  const service = new PnsRoutingService(store, localEda, { createProcess: () => ({ call: call as any, close }) });
  try {
    await expect(service.beginDrag({ anchorId: 'A1:0', at: [15, 10], layer: 'top', kind: 'slide' })).rejects.toThrow(/does not support slide/);
    expect(call.mock.calls).toHaveLength(1); expect(close).toHaveBeenCalled();
  } finally { service.close(); store.flush(); }
});

it('slides with actual foreign class-clearance shoving, preserves both connections and commits one Undo/Redo', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = copperDragFixture(), service = new PnsRoutingService(store, localEda);
  store.project.pcb.netClasses = normalizePcbNetClasses({ classes: [{ id: 'foreign', name: 'Foreign clearance', minWidth: .5, trackWidth: .5, maxWidth: .5, clearance: .4 }], assignments: [{ netId: 'B', classId: 'foreign' }] });
  try {
    const before = structuredClone(store.project), rev = store.rev;
    const start = await service.beginDrag({ anchorId: 'A1:0', at: [15, 10], layer: 'top', kind: 'slide' });
    expect(start.gesture).toBe('slide');
    for (const operation of ['via', 'back', 'flip', 'configure'] as const) await expect(service.operation(start.sessionId, operation, {})).rejects.toThrow(/one cursor/);
    await expect(service.operation(start.sessionId, 'fix', { at: [15, 12] })).rejects.toThrow(/one checked Finish/);
    const preview = await service.operation(start.sessionId, 'move', { at: [15, 12] });
    expect(preview.candidate.traces.some(trace => trace.netId === 'B' && trace.points.some(point => point[1] > 12))).toBe(true);
    expect(store.project).toEqual(before); expect(store.rev).toBe(rev);
    const result = await service.finish(start.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true); expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.rev).toBe(rev + 1); const committed = structuredClone(store.project);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    expect(store.redo('test')).toBe(true); expect(store.project).toEqual(committed);
  } finally { service.close(); store.flush(); }
}, 60000);

it('drags actual four-layer via fanout and restores an editable native checkpoint after a gate failure', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = viaDragFixture(); let checks = 0;
  const service = new PnsRoutingService(store, localEda, { nativeDrc: async (...args) => ++checks === 1 ? [{ kind: 'injected_gate', message: 'Exercise real native drag checkpoint restoration.' }] : nativeRouteDrc(...args) });
  try {
    const before = structuredClone(store.project), rev = store.rev;
    const start = await service.beginDrag({ anchorId: 'V1', at: [15, 10], layer: 'inner2', kind: 'drag' });
    await service.operation(start.sessionId, 'move', { at: [16, 13] });
    const failed = await service.finish(start.sessionId);
    expect(failed).toMatchObject({ ok: false, stale: false, gesture: 'drag', candidate: { status: 'routing' }, problems: [{ kind: 'injected_gate' }] });
    expect(store.project).toEqual(before); expect(store.rev).toBe(rev);
    await service.operation(start.sessionId, 'move', { at: [16, 12] });
    const result = await service.finish(start.sessionId);
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true);
    expect(store.project.pcb.vias).toHaveLength(1); expect(store.project.pcb.vias[0].at).toEqual([16, 12]);
    expect(new Set(store.project.pcb.traces.map(trace => trace.layer))).toEqual(new Set(['top', 'inner2']));
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

it('cancels a real preview and refuses a source revision changed during Drag', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = copperDragFixture(), service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), rev = store.rev;
    const first = await service.beginDrag({ anchorId: 'A1:0', at: [15, 10], layer: 'top', kind: 'slide' });
    await service.operation(first.sessionId, 'move', { at: [15, 12] }); service.cancel(first.sessionId);
    expect(store.project).toEqual(before); expect(store.rev).toBe(rev);
    const second = await service.beginDrag({ anchorId: 'A1:0', at: [15, 10], layer: 'top', kind: 'slide' });
    store.dispatch({ type: 'pcb.place', partId: 'J1', x: 5, y: 4 }, 'test');
    const changed = structuredClone(store.project), result = await service.finish(second.sessionId);
    expect(result.stale).toBe(true); expect(result.ok).toBe(false); expect(store.project).toEqual(changed);
  } finally { service.close(); store.flush(); }
}, 60000);

it('uses actual free-angle corner Drag and preserves source width, layers and connected pads', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = copperDragFixture(), service = new PnsRoutingService(store, localEda);
  store.project.nets = store.project.nets.slice(0, 1); store.project.parts = store.project.parts.slice(0, 2);
  store.project.pcb.traces = store.project.pcb.traces.filter(item => item.netId === 'A');
  delete store.project.pcb.placements.J3; delete store.project.pcb.placements.J4;
  try {
    const start = await service.beginDrag({ anchorId: 'A1:0', at: [10, 10], layer: 'top', kind: 'drag' });
    await service.operation(start.sessionId, 'move', { at: [11, 13] });
    const result = await service.finish(start.sessionId);
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true); expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.project.pcb.traces.every(trace => trace.width === .5 && trace.layer === 'top' && trace.netId === 'A')).toBe(true);
    expect(store.project.pcb.traces.some(trace => { const [a, b] = trace.points, dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); return dx > 0 && dy > 0 && Math.abs(dx - dy) > .001; })).toBe(true);
  } finally { service.close(); store.flush(); }
}, 60000);

it('blocks a real rule-area collision, then commits corrected Slide and fresh native plane fill together', async context => {
  if (!(await locatePns()).available) { context.skip(); return; }
  const store = copperDragFixture(), pcb = store.project.pcb;
  pcb.zones = [normalizePcbZone({ id: 'ZA', netId: 'A', layer: 'top', polygon: { outer: [[1, 1], [29, 1], [29, 19], [1, 19]], holes: [] }, connection: 'solid', islandRemoval: 'never' }, pcb)];
  pcb.keepouts = [normalizePcbKeepout({ id: 'K1', layers: ['top'], polygon: { outer: [[13, 14], [17, 14], [17, 17], [13, 17]], holes: [] } }, pcb)];
  pcb.regionRebuild = 'auto';
  const filled = await fillNativeZones(store.project, store.lookup, localEda);
  attachPcbZoneFill(store.project, store.lookup, filled.fill, filled.fill.source);
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), rev = store.rev;
    const start = await service.beginDrag({ anchorId: 'A1:0', at: [15, 10], layer: 'top', kind: 'slide', behavior: 'highlight' });
    const blocked = await service.operation(start.sessionId, 'move', { at: [15, 15] });
    expect(blocked.candidate.status).toBe('blocked');
    expect((await service.finish(start.sessionId)).ok).toBe(false); expect(store.project).toEqual(before); expect(store.rev).toBe(rev);
    await service.operation(start.sessionId, 'move', { at: [15, 11] });
    const result = await service.finish(start.sessionId);
    expect(result.problems).toEqual([]); expect(result.ok).toBe(true);
    expect(currentPcbZoneFill(store.project, store.lookup)).not.toBeNull(); expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.rev).toBe(rev + 1); expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);
