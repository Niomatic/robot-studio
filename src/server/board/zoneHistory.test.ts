import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { currentPcbZoneFill, normalizePcbZone, pcbZoneFillSource, pcbZoneFillStatus, type PcbZoneFill } from '@core/pcbZones';
import { electricalFixture } from '../kicad/fixture';
import { ProjectStore } from '../store';
import { applyCommand, type Command } from '@core/commands';

it('preserves canonical region locks and source-bound cache through Undo/Redo, reopen and package copy', () => {
  const directory = mkdtempSync(join(tmpdir(), 'robot-zone-history-'));
  const store = new ProjectStore(directory); store.project = electricalFixture();
  const zone = normalizePcbZone({ id: 'Z1', netId: store.project.nets[0].id, layer: 'top', polygon: { outer: [[5, 5], [60, 5], [60, 30], [5, 30]] } }, store.project.pcb);
  store.dispatch({ type: 'pcb.zone.set', boardId: 'PCB1', zone, expected: null }, 'test');
  store.dispatch({ type: 'pcb.zone.lock', boardId: 'PCB1', id: 'Z1', locked: true, expected: zone }, 'test');
  expect(store.project.pcb.zones![0].locked).toBe(true);
  expect(store.undo('test')).toBe(true); expect(store.project.pcb.zones![0].locked).toBeUndefined();
  expect(store.redo('test')).toBe(true); expect(store.project.pcb.zones![0].locked).toBe(true);
  const source = pcbZoneFillSource(store.project, store.lookup, 'PCB1');
  // Geometry-only persistence fixture; the provider's real KiCad tests prove filling.
  const fill: PcbZoneFill = { source, engine: 'kicad', version: '10.0.8', zones: [{ zoneId: zone.id, netId: zone.netId, layer: zone.layer, polygons: [zone.polygon] }] };
  store.dispatch({ type: 'pcb.zoneFill.set', boardId: 'PCB1', fill, expectedSource: source }, 'test');
  expect(currentPcbZoneFill(store.project, store.lookup)).not.toBeNull();
  expect(store.undo('test')).toBe(true); expect(store.project.pcb.zoneFill).toBeUndefined();
  expect(store.redo('test')).toBe(true); store.flush();
  const reopened = new ProjectStore(directory);
  expect(reopened.project.pcb.zones![0].locked).toBe(true); expect(currentPcbZoneFill(reopened.project, reopened.lookup)).not.toBeNull();
  expect(() => reopened.dispatch({ type: 'pcb.zone.remove', id: 'Z1' }, 'test')).toThrow(/locked/);
  const oldId = reopened.project.id, packagePath = reopened.folderPath;
  reopened.openCopy(packagePath, 'test');
  expect(reopened.project.id).not.toBe(oldId); expect(currentPcbZoneFill(reopened.project, reopened.lookup)).not.toBeNull();
  const partId = reopened.project.parts[0].id, placement = reopened.project.pcb.placements[partId];
  reopened.dispatch({ type: 'pcb.place', partId, x: placement.x + 1, y: placement.y }, 'test');
  expect(pcbZoneFillStatus(reopened.project, reopened.lookup)).toBe('stale');
  reopened.flush();
  const moved = new ProjectStore(directory);
  expect(pcbZoneFillStatus(moved.project, moved.lookup)).toBe('stale');
  expect(() => moved.dispatch({ type: 'pcb.zoneFill.set', fill, expectedSource: source }, 'test')).toThrow(/changed while/);
  moved.flush();
});

it('commits rounded routed copper and its matching refill as one complete Undo/Redo step', () => {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-route-zone-history-'))); store.project = electricalFixture();
  store.project.pcb.zones = [normalizePcbZone({ id: 'Z1', netId: store.project.nets[0].id, layer: 'top', polygon: { outer: [[5, 5], [60, 5], [60, 30], [5, 30]] } }, store.project.pcb)];
  const before = structuredClone(store.project);
  const route: Extract<Command, { type: 'pcb.route.set' }> = { type: 'pcb.route.set', traces: [{ net: store.project.nets[0].id, layer: 'top', width: .25001, points: [[20, 20], [30.00001, 25], [40, 20]] }], vias: [] };
  const rounded = applyCommand(store.project, route, store.lookup).project, zone = rounded.pcb.zones![0];
  const fill: PcbZoneFill = { source: pcbZoneFillSource(rounded, store.lookup), engine: 'kicad', version: '10.0.8', zones: [{ zoneId: zone.id, netId: zone.netId, layer: zone.layer, polygons: [zone.polygon] }] };
  store.dispatch({ ...route, zoneFill: fill }, 'test');
  expect(currentPcbZoneFill(store.project, store.lookup)).not.toBeNull(); expect(store.project.pcb.traces[0].points[1]).toEqual([30, 25]);
  expect(store.undo('test')).toBe(true); expect(store.project).toEqual(before);
  expect(store.redo('test')).toBe(true); expect(currentPcbZoneFill(store.project, store.lookup)).not.toBeNull();
  store.flush();
});
