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
import { nativeRouteDrc } from './nativeDrc';

function crossingFixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-native-crossing-')));
  store.project = electricalFixture();
  const project = store.project, def = project.customModules[0];
  def.geometry = { primitives: [] };
  def.pins = [{ id: 'SIG', name: 'Signal', kind: 'passive' }];
  def.footprint = { width: 1.6, height: 1.6, pads: [{ number: '1', pinId: 'SIG', at: [0, 0], size: [1.2, 1.2], drill: .6, shape: 'circle' }], courtyard: [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]] };
  project.parts = ['J1', 'J2', 'J3', 'J4'].map((id) => ({ id, name: id, moduleId: def.id, position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = [{ id: 'N1', name: 'NET_A', nodes: ['J1', 'J2'].map((partId) => ({ partId, pinId: 'SIG' })) }, { id: 'N2', name: 'NET_B', nodes: ['J3', 'J4'].map((partId) => ({ partId, pinId: 'SIG' })) }];
  project.pcb.width = 30; project.pcb.height = 20; project.pcb.rules = { signalWidth: .5, powerWidth: .5, clearance: .2, edgeClearance: .5 };
  project.pcb.placements = Object.fromEntries(([[5, 3], [25, 3], [2, 5.6], [28, 5.6]] as [number, number][]).map(([x, y], index) => [`J${index + 1}`, { x, y, rotation: 0, side: 'top' as const }]));
  project.pcb.traces = [{ id: 'TR1', netId: 'N2', layer: 'top', width: .5, points: [[2, 5.6], [28, 5.6]] }];
  return store;
}

it('routes on actual pinned PNS, validates rounded copper with native KiCad and commits one Undo', async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-native-pns-')));
  store.project = electricalFixture(); store.project.pcb.traces = [];
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), revision = store.rev, [first, last] = store.project.parts;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: store.project.nets[0].id, at: [20, 20], layer: 'top', anchorId: `${first.id}.SIG` });
    await service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${last.id}.SIG` });
    expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces.length).toBeGreaterThan(0);
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(store.rev).toBe(revision + 1);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

for (const explicit of [false, true]) it('restores real active PNS after a gate failure and permits correction; explicit terminal fix: ' + explicit, async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-native-restore-')));
  store.project = electricalFixture(); store.project.pcb.traces = [];
  let checks = 0;
  const service = new PnsRoutingService(store, localEda, { nativeDrc: async (...args) => ++checks === 1 ? [{ kind: 'injected_gate_failure', message: 'Exercise recovery after terminal native commit.' }] : nativeRouteDrc(...args) });
  try {
    const before = structuredClone(store.project), revision = store.rev, [first, last] = store.project.parts;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: store.project.nets[0].id, at: [20, 20], layer: 'top', anchorId: `${first.id}.SIG` });
    await service.operation(session.sessionId, 'move', { at: [30, 25] });
    await service.operation(session.sessionId, 'fix', { at: [30, 25] });
    await service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${last.id}.SIG` });
    if (explicit) await service.operation(session.sessionId, 'fix', { at: [40, 20], anchorId: `${last.id}.SIG`, finish: true });
    const failed = await service.finish(session.sessionId);
    expect(failed).toMatchObject({ ok: false, stale: false, problems: [{ kind: 'injected_gate_failure' }], candidate: { status: 'routing' } });
    expect(store.project).toEqual(before); expect(store.rev).toBe(revision);
    await service.operation(session.sessionId, 'back', {});
    await service.operation(session.sessionId, 'configure', { width: .3 });
    await service.operation(session.sessionId, 'move', { at: [40, 20], anchorId: `${last.id}.SIG` });
    const committed = await service.finish(session.sessionId);
    expect(committed.problems).toEqual([]); expect(committed).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces.every((trace) => trace.width === .3)).toBe(true);
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(checks).toBe(2);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

it('really shoves a connected foreign-net track, preserves its pad group and commits the native result', async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = crossingFixture(), project = store.project;
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(project), revision = store.rev;
    const session = await service.begin({ projectId: project.id, boardId: 'PCB1', netId: 'N1', at: [5, 3], layer: 'top', anchorId: 'J1.1' });
    await service.operation(session.sessionId, 'move', { at: [5, 5] });
    await service.operation(session.sessionId, 'fix', { at: [5, 5] });
    const preview = await service.operation(session.sessionId, 'move', { at: [25, 5] });
    expect(preview.candidate.traces.filter((trace) => trace.netId === 'N2').some((trace) => trace.sourceId === 'TR1:0' && trace.points.some((point) => point[1] > 5.6))).toBe(true);
    expect(store.project).toEqual(before);
    await service.operation(session.sessionId, 'fix', { at: [25, 5] });
    await service.operation(session.sessionId, 'move', { at: [25, 3], anchorId: 'J2.1' });
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces.filter((trace) => trace.netId === 'N2')).toHaveLength(3);
    expect(ratsnest(store.project, store.lookup)).toEqual([]); expect(store.rev).toBe(revision + 1);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

it('commits the exact GUI Walkaround detour despite its incremental native track_dangling report', async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = crossingFixture(), service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), revision = store.rev;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: 'N1', at: [5, 3], layer: 'top', width: .5, behavior: 'walkaround', anchorId: 'J1.1' });
    await service.operation(session.sessionId, 'move', { at: [5, 3] });
    await service.operation(session.sessionId, 'move', { at: [25, 8] });
    await service.operation(session.sessionId, 'fix', { at: [25, 8], finish: false });
    await service.operation(session.sessionId, 'move', { at: [25, 8] });
    await service.operation(session.sessionId, 'move', { at: [25, 3], anchorId: 'pad:J2.1' });
    const fixed = await service.operation(session.sessionId, 'fix', { at: [25, 3], anchorId: 'pad:J2.1', finish: true });
    expect(fixed.candidate.traces.filter((trace) => trace.netId === 'N1')).toHaveLength(6);
    expect(store.project).toEqual(before);
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces).toHaveLength(7); expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.rev).toBe(revision + 1); expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

it('connects an explicit THT target after a four-layer via, Back and repeated via', async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = crossingFixture(); store.project.pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project);
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: 'N1', at: [5, 3], layer: 'top', width: .5, anchorId: 'J1.1' });
    await service.operation(session.sessionId, 'move', { at: [10, 3] });
    await service.operation(session.sessionId, 'fix', { at: [10, 3] });
    const firstVia = await service.operation(session.sessionId, 'via', { layer: 'inner2' });
    expect(firstVia.candidate.vias).toHaveLength(1);
    const back = await service.operation(session.sessionId, 'back', {});
    expect(back.candidate.vias).toHaveLength(0); expect(back.candidate.heads?.at(-1)?.layer).toBe('top');
    await service.operation(session.sessionId, 'via', { layer: 'inner2' });
    await service.operation(session.sessionId, 'move', { at: [25, 3], anchorId: 'J2.1' });
    const fixed = await service.operation(session.sessionId, 'fix', { at: [25, 3], anchorId: 'J2.1', finish: true });
    const committed = await service.finish(session.sessionId, 'test');
    expect(committed.problems, JSON.stringify({ back: back.candidate, final: fixed.candidate })).toEqual([]); expect(committed).toMatchObject({ ok: true, stale: false });
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);

for (const behavior of ['shove', 'walkaround', 'highlight'] as const) it('allows a fixed free Enter stub with actual native DRC in ' + behavior, async (context) => {
  if (!(await locatePns()).available || (await locateKicad()).version !== '10.0.8') { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-native-stub-')));
  store.project = electricalFixture(); store.project.pcb.traces = [];
  const service = new PnsRoutingService(store, localEda);
  try {
    const before = structuredClone(store.project), revision = store.rev;
    const session = await service.begin({ projectId: store.project.id, boardId: 'PCB1', netId: store.project.nets[0].id, at: [20, 20], layer: 'top', behavior, anchorId: `${store.project.parts[0].id}.SIG` });
    await service.operation(session.sessionId, 'move', { at: [30, 20] });
    await service.operation(session.sessionId, 'fix', { at: [30, 20] });
    const result = await service.finish(session.sessionId, 'test');
    expect(result.problems).toEqual([]); expect(result).toMatchObject({ ok: true, stale: false });
    expect(store.project.pcb.traces).toHaveLength(1); expect(ratsnest(store.project, store.lookup)).toHaveLength(1);
    expect(store.rev).toBe(revision + 1); expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  } finally { service.close(); store.flush(); }
}, 60000);
