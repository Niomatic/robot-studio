import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import type { NativeRouteMode } from '@core/pcbNativeRouting';
import { localEda } from '../eda/Eda';
import { electricalFixture } from '../kicad/fixture';
import { locateKicad } from '../kicad/locator';
import { ProjectStore } from '../store';
import { PnsRoutingService } from './PnsRoutingService';

function fixture(mode: NativeRouteMode) {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-pns-advanced-')));
  store.project = electricalFixture();
  const project = store.project, def = project.customModules[0];
  def.geometry = { primitives: [] }; def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: .9, height: .9, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [.7, .7], drill: .3, shape: 'circle' }], courtyard: [[-.45, -.45], [.45, -.45], [.45, .45], [-.45, .45]] };
  project.parts = ['P1', 'N1', 'P2', 'N2'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'P', name: 'Positive signal', nodes: ['P1', 'P2'].map((partId) => ({ partId, pinId: 'SIG' })) }, { id: 'N', name: 'Companion signal', nodes: ['N1', 'N2'].map((partId) => ({ partId, pinId: 'SIG' })) }];
  project.pcb.width = 100; project.pcb.height = 50;
  project.pcb.placements = Object.fromEntries(([[5, 10], [5, 11], [75, 10], [mode === 'tune-skew' ? 80 : 75, 11]] as [number, number][]).map(([x, y], index) => [project.parts[index].id, { x, y, rotation: 0, side: 'top' as const }]));
  project.pcb.traces = mode === 'differential' ? [] : [
    { id: 'PSEG', netId: 'P', layer: 'top', width: .25, points: [[5, 10], [75, 10]] },
    { id: 'NSEG', netId: 'N', layer: 'top', width: .25, points: [[5, 11], [mode === 'tune-skew' ? 80 : 75, 11]] },
  ];
  project.pcb.routing = { pairs: [{ id: 'PAIR', name: 'Explicit signal pair', positiveNetId: 'P', negativeNetId: 'N', width: .25, gap: .75, viaGap: .75 }], lengthTargets: [{ netId: 'P', target: 80, tolerance: .1 }], pairTargets: [{ pairId: 'PAIR', length: { target: 80, tolerance: .1 }, skew: { target: 0, tolerance: .1 } }] };
  return store;
}

for (const mode of ['differential', 'tune-length', 'tune-pair', 'tune-skew'] as const) it('runs actual native ' + mode + ', rounded native measurements, native DRC and atomic Undo', async (context) => {
  const store = fixture(mode), service = new PnsRoutingService(store, localEda);
  try {
    const status = await service.status();
    if (!status.modes?.includes(mode) || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const before = structuredClone(store.project), revision = store.rev;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: 'P', mode, pairId: 'PAIR', at: mode === 'differential' ? [5, 10] : [15, 10], anchorId: mode === 'differential' ? 'P1.1' : 'PSEG:0', layer: 'top', tuning: { spacing: 1, minAmplitude: .5, maxAmplitude: 3 } });
    const moved = await service.operation(session.sessionId, 'move', mode === 'differential' ? { at: [75, 11], anchorId: 'N2.1' } : { at: [65, 10] });
    expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
    expect(moved.candidate.measurements?.mode).toBe(mode);
    if (mode !== 'differential') {
      await expect(service.operation(session.sessionId, 'fix', { at: [65, 10] })).rejects.toThrow(/Finish/);
      await expect(service.operation(session.sessionId, 'via', { layer: 'bottom' })).rejects.toThrow(/cannot add vias/);
      await expect(service.operation(session.sessionId, 'configure', { width: .3 })).rejects.toThrow();
    }
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(store.rev).toBe(revision + 1);
    if (mode !== 'differential') {
      const measured = result.candidate.measurements!;
      expect(measured.tuningStatus).toBe('tuned');
      expect(Math.abs((mode === 'tune-skew' ? measured.skew! : measured.length!) - measured.target!)).toBeLessThanOrEqual(measured.tolerance!);
      if (mode !== 'tune-length') expect(measured.skew).toBeCloseTo(measured.positiveLength! - measured.negativeLength!, 6);
      expect(result.candidate.traces.every((trace) => trace.sourceId === 'PSEG:0' || trace.sourceId === 'NSEG:0')).toBe(true);
    } else expect(result.candidate.connections).toHaveLength(2);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 90000);

it('retains actual tuning after a failed target, reconfigures the real native target and retries', async (context) => {
  const store = fixture('tune-pair'), service = new PnsRoutingService(store, localEda);
  try {
    if (!(await service.status()).modes?.includes('tune-pair') || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const before = structuredClone(store.project), revision = store.rev;
    const session = await service.begin({ boardId: 'PCB1', netId: 'P', mode: 'tune-pair', pairId: 'PAIR', at: [15, 10], anchorId: 'PSEG:0', layer: 'top', tuning: { target: 1000, spacing: 1, minAmplitude: .5, maxAmplitude: 3 } });
    await service.operation(session.sessionId, 'move', { at: [65, 10] });
    const failed = await service.finish(session.sessionId);
    expect(failed).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_tuning_target' }], candidate: { status: 'routing' } });
    expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
    await service.operation(session.sessionId, 'configure', { tuning: { target: 82 } });
    await service.operation(session.sessionId, 'move', { at: [65, 10] });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed).toMatchObject({ ok: true, candidate: { measurements: { target: 82, tuningStatus: 'tuned' } } });
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
  } finally { service.close(); store.flush(); }
}, 90000);

it('requires rounded native length within 1nm tolerance and permits correction to a buildable tolerance', async (context) => {
  const store = fixture('tune-length'), service = new PnsRoutingService(store, localEda);
  try {
    if (!(await service.status()).modes?.includes('tune-length') || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const before = structuredClone(store.project);
    const session = await service.begin({ boardId: 'PCB1', netId: 'P', mode: 'tune-length', at: [15, 10], anchorId: 'PSEG:0', layer: 'top', tuning: { target: 80, tolerance: .000001, spacing: 1, minAmplitude: .5, maxAmplitude: 3 } });
    await service.operation(session.sessionId, 'move', { at: [65, 10] });
    const failed = await service.finish(session.sessionId);
    expect(failed).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'pns_tuning_target' }], candidate: { status: 'routing' } });
    expect(store.project).toEqual(before);
    await service.operation(session.sessionId, 'configure', { tuning: { tolerance: .1 } });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed.ok).toBe(true);
    expect(committed.candidate.measurements?.tuningStatus).toBe('tuned');
  } finally { service.close(); store.flush(); }
}, 90000);

it('routes real paired vias across four layers and preserves both physical pad-pair connections', async (context) => {
  const store = fixture('differential'); store.project.pcb.stackup = { copperLayers: 4, thickness: 2.4 };
  const service = new PnsRoutingService(store, localEda);
  try {
    if (!(await service.status()).modes?.includes('differential') || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const before = structuredClone(store.project);
    const session = await service.begin({ boardId: 'PCB1', netId: 'P', mode: 'differential', pairId: 'PAIR', at: [5, 10], anchorId: 'P1.1', layer: 'top' });
    await service.operation(session.sessionId, 'move', { at: [30, 20] });
    await service.operation(session.sessionId, 'fix', { at: [30, 20] });
    await service.operation(session.sessionId, 'back', {});
    await service.operation(session.sessionId, 'move', { at: [30, 10] });
    const via = await service.operation(session.sessionId, 'via', { layer: 'inner2' });
    expect(via.candidate.vias.map((item) => item.netId).sort()).toEqual(['N', 'P']);
    await service.operation(session.sessionId, 'move', { at: [75, 10], anchorId: 'P2.1' });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed.ok).toBe(true);
    expect(committed.candidate.connections).toHaveLength(2);
    expect(store.project.pcb.traces.some((trace) => trace.layer === 'inner2')).toBe(true);
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 90000);

it('normalizes actual native skew to P minus N even when tuning the negative member to a negative target', async (context) => {
  const store = fixture('tune-skew'), service = new PnsRoutingService(store, localEda);
  try {
    if (!(await service.status()).modes?.includes('tune-skew') || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const session = await service.begin({ boardId: 'PCB1', netId: 'N', mode: 'tune-skew', pairId: 'PAIR', at: [15, 11], anchorId: 'NSEG:0', layer: 'top', tuning: { target: -8, spacing: 1, minAmplitude: .5, maxAmplitude: 3 } });
    await service.operation(session.sessionId, 'move', { at: [65, 11] });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed).toMatchObject({ ok: true, candidate: { measurements: { target: -8, tuningStatus: 'tuned' } } });
    const measured = committed.candidate.measurements!;
    expect(measured.skew).toBeCloseTo(measured.positiveLength! - measured.negativeLength!, 6);
    expect(Math.abs(measured.skew! + 8)).toBeLessThanOrEqual(.1);
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
  } finally { service.close(); store.flush(); }
}, 90000);

it('restores the authoritative Top layer after paired Via and Back with no preview heads', async (context) => {
  const store = fixture('differential'); store.project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  const service = new PnsRoutingService(store, localEda);
  try {
    if (!(await service.status()).modes?.includes('differential') || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
    const session = await service.begin({ boardId: 'PCB1', netId: 'P', mode: 'differential', pairId: 'PAIR', at: [5, 10], anchorId: 'P1.1', layer: 'top' });
    const step = (operation: 'move' | 'fix' | 'via' | 'back', params: unknown) => service.operation(session.sessionId, operation, params).catch((error) => { throw new Error(`${operation}: ${error.message}`); });
    await step('move', { at: [30, 10] });
    await step('fix', { at: [30, 10] });
    const via = await step('via', { layer: 'inner2' });
    expect(via.candidate).toMatchObject({ activeLayer: 'inner2' }); expect(via.candidate.vias).toHaveLength(2);
    const back = await step('back', {});
    expect(back.candidate).toMatchObject({ activeLayer: 'top', heads: [], vias: [] });
    const top = back.candidate.traces.find((trace) => trace.layer === 'top' && trace.netId === 'P')!;
    expect(top).toBeDefined();
    const moved = await service.operation(session.sessionId, 'move', { at: top.points.at(-1)!, anchorId: top.id }).catch((error) => { throw new Error(`${error.message}; visible Top anchor: ${JSON.stringify(top)}`); });
    expect(moved.candidate.activeLayer).toBe('top');
    await step('via', { layer: 'inner2' });
    await step('move', { at: [75, 10], anchorId: 'P2.1' });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed.ok).toBe(true);
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
  } finally { service.close(); store.flush(); }
}, 90000);
