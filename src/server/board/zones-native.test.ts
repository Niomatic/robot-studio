import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ratsnest } from '@core/pcb';
import { attachPcbZoneFill, currentPcbZoneFill, pcbZoneFillStatus } from '@core/pcbZones';
import { boardCircuit } from '@core/boardCircuit';
import { localEda } from '../eda/Eda';
import { fixtureLookup } from '../kicad/fixture';
import { nativeBoardDrc } from '../kicad/boardDrc';
import { PnsRoutingService } from '../pns/PnsRoutingService';
import { locatePns } from '../pns/locator';
import { ProjectStore } from '../store';
import { zoneFixture } from '../zones/fixture';
import { fillNativeZones, locateZoneEngine } from '../zones/provider';
import { nativeRegionGerbers } from './nativeRegionOutputs';
import { checkBoardCopper } from './checkBoardCopper';
import { BoardService } from './BoardService';
import { RoutePathService } from './routePath';

it('checks a real track ending in native plane copper and plots actual regions in Gerbers', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = zoneFixture(), lookup = fixtureLookup(project);
  project.pcb.traces = [{ id: 'TR1', netId: 'GND', layer: 'top', width: .25, points: [[5, 10], [8, 12]] }];
  const native = await fillNativeZones(project, lookup, localEda);
  attachPcbZoneFill(project, lookup, native.fill, native.fill.source);
  expect(ratsnest(project, lookup)).toEqual([]);
  const findings = await checkBoardCopper(project, lookup, localEda);
  expect(findings).toEqual([]);
  const plotted = await nativeRegionGerbers(project, lookup, localEda);
  const copper = Object.entries(plotted.files).find(([name]) => /F_Cu\.gbr$/.test(name));
  expect(copper).toBeDefined();
  expect(copper![1]).toContain('G36*');
  expect(copper![1]).toContain('G37*');
  expect(Object.keys(plotted.files).some((name) => name.endsWith('.drl'))).toBe(true);
  expect(plotted.fill?.source).toBe(native.fill.source);
}, 60000);

it('stores native keepout detour and refilled ground connectivity together in one Undo', async (context) => {
  if (!(await locateZoneEngine()).supported || !(await locatePns()).available) { context.skip(); return; }
  const project = zoneFixture();
  // A board that rebuilds its regions after every change refills them with the route (brief 158).
  project.pcb.regionRebuild = 'auto';
  project.parts.push({ ...project.parts[2], id: 'J4', name: 'J4' });
  project.nets[1].nodes.push({ partId: 'J4', pinId: 'SIG' });
  project.pcb.placements.J4 = { x: 28, y: 10, rotation: 0, side: 'top' };
  const lookup = fixtureLookup(project), native = await fillNativeZones(project, lookup, localEda);
  attachPcbZoneFill(project, lookup, native.fill, native.fill.source);
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-route-')));
  store.project = project;
  const service = new PnsRoutingService(store, localEda), before = structuredClone(project);
  try {
    const session = await service.begin({ boardId: 'PCB1', netId: 'SIG', layer: 'top', at: [15, 10], anchorId: 'J3.1' });
    await service.operation(session.sessionId, 'move', { at: [28, 10], anchorId: 'J4.1' });
    const result = await service.finish(session.sessionId, 'test');
    expect(result.ok, JSON.stringify(result.problems)).toBe(true);
    expect(store.project.pcb.traces.length).toBeGreaterThan(1);
    expect(currentPcbZoneFill(store.project, store.lookup)).not.toBeNull();
    expect(ratsnest(store.project, store.lookup)).toEqual([]);
    const after = structuredClone(store.project);
    expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
    expect(store.redo('test')).toBe(true); expect(store.project).toEqual(after);
    expect((await nativeBoardDrc(store.project, store.lookup, localEda)).findings.filter((finding) => finding.severity === 'error')).toEqual([]);
  } finally { service.close(); store.flush(); }
}, 60000);

it('rejects whole-board copper that violates a real keepout before replacing existing copper', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-autoroute-')));
  store.project = zoneFixture();
  const before = structuredClone(store.project);
  const eda = { ...localEda, route: async () => ({ traces: [{ net: 'SIGNAL', layer: 'top' as const, width: .25, points: [[15, 10], [28, 10]] as [number, number][] }], vias: [], ms: 1 }) };
  const service = new BoardService(store, eda, join(store.dataDir, 'exports'));
  try {
    const result = await service.autoroute('test');
    expect(result.ok).toBe(false);
    expect(result.problems.some((finding) => /keepout|disallowed|not allowed/i.test(finding.message))).toBe(true);
    expect(store.project).toEqual(before);
  } finally { store.flush(); }
}, 60000);

it('rejects a manual foreign-net path that severs an existing native ground plane connection, on a board that rebuilds its regions after every change', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-plane-split-')));
  store.project = zoneFixture(); store.project.pcb.regionRebuild = 'auto';
  const native = await fillNativeZones(store.project, store.lookup, localEda);
  attachPcbZoneFill(store.project, store.lookup, native.fill, native.fill.source);
  expect(ratsnest(store.project, store.lookup)).toEqual([]);
  const before = structuredClone(store.project);
  try {
    const result = await new RoutePathService(store, localEda).check({ net: 'SIGNAL', stretches: [{ layer: 'top', points: [[7.5, .75], [7.5, 19.25]] }], width: .25 }, 'test');
    expect(result.ok).toBe(false);
    expect(result.problems.some((finding) => finding.kind === 'pns_connectivity')).toBe(true);
    expect(store.project).toEqual(before);
  } finally { store.flush(); }
}, 60000);

it('stores a path at once while regions are rebuilt only when asked; the rebuild then shows the plane it cut (brief 158)', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-zone-manual-')));
  store.project = zoneFixture();
  const native = await fillNativeZones(store.project, store.lookup, localEda);
  attachPcbZoneFill(store.project, store.lookup, native.fill, native.fill.source);
  const ground = () => ratsnest(store.project, store.lookup).filter((line) => line.net === 'GND');
  try {
    const result = await new RoutePathService(store, localEda).check({ net: 'SIGNAL', stretches: [{ layer: 'top', points: [[7.5, .75], [7.5, 19.25]] }], width: .25 }, 'test');
    expect(result.ok, JSON.stringify(result.problems)).toBe(true);
    // The regions are out of date; until they are rebuilt, their last fill still joins the ground pads.
    expect(pcbZoneFillStatus(store.project, store.lookup)).toBe('stale');
    expect(ground()).toEqual([]);
    const rebuilt = await fillNativeZones(store.project, store.lookup, localEda);
    attachPcbZoneFill(store.project, store.lookup, rebuilt.fill, rebuilt.fill.source);
    expect(ground().length).toBeGreaterThan(0);
  } finally { store.flush(); }
}, 60000);
