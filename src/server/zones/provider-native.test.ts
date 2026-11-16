import { expect, it } from 'vitest';
import { normalizePcbKeepout } from '@core/pcbZones';
import { localEda } from '../eda/Eda';
import { fixtureLookup } from '../kicad/fixture';
import { fillNativeZones, locateZoneEngine } from './provider';
import { zoneFixture } from './fixture';

it('fills real native thermal copper, clearance, polygon and keepout holes without changing source geometry', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = zoneFixture(), before = structuredClone(project), lookup = fixtureLookup(project);
  const result = await fillNativeZones(project, lookup, localEda);
  expect(project).toEqual(before);
  expect(result.fill).toMatchObject({ engine: 'kicad', version: '10.0.8', zones: [{ zoneId: 'GNDplane', netId: 'GND', layer: 'top' }] });
  const polygons = result.fill.zones[0].polygons;
  expect(polygons).toHaveLength(1);
  expect(polygons[0].holes.length).toBeGreaterThanOrEqual(5);
  expect(result.boardText).toContain('(filled_polygon');
  expect(result.boardText).toContain('(keepout');
  expect(result.boardText).toContain('(thermal_gap 0.3)');
  expect(result.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
}, 60000);

it('refills around actual through-vias without calling the native layerless via-width assertion', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = zoneFixture();
  project.pcb.vias = [{ id: 'existingVia', netId: 'GND', at: [7, 10], drill: .4, diameter: .8 }];
  const result = await fillNativeZones(project, fixtureLookup(project), localEda);
  expect(result.boardText).toContain('(via');
  expect(result.fill.zones[0].polygons.length).toBeGreaterThan(0);
  expect(result.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
}, 60000);

it('uses actual native solid connection, priority, island removal and inner-layer rules', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = zoneFixture(), pcb = project.pcb;
  pcb.stackup = { copperLayers: 4, thickness: 1.6 };
  pcb.zones![0] = { ...pcb.zones![0], connection: 'solid', layer: 'inner2', priority: 7, islandRemoval: 'area', minIslandArea: 2 };
  pcb.keepouts![0].layers = ['inner2'];
  const result = await fillNativeZones(project, fixtureLookup(project), localEda);
  expect(result.fill.zones[0].layer).toBe('inner2');
  expect(result.fill.zones[0].polygons.length).toBeGreaterThan(0);
  expect(result.boardText).toContain('(priority 7)');
  expect(result.boardText).toContain('(island_area_min 2)');
  expect(result.boardText).toContain('In2.Cu');
  expect(result.findings.filter((finding) => finding.severity === 'error')).toEqual([]);
}, 60000);

it('actually removes disconnected islands according to the saved native island policy', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const project = zoneFixture(), zone = project.pcb.zones![0];
  project.pcb.keepouts = [normalizePcbKeepout({ id: 'split', layers: ['top'], polygon: { outer: [[19, 0], [20, 0], [20, 20], [19, 20]], holes: [] } }, project.pcb)];
  zone.islandRemoval = 'never';
  const retained = await fillNativeZones(project, fixtureLookup(project), localEda);
  expect(retained.fill.zones[0].polygons).toHaveLength(2);
  zone.islandRemoval = 'always';
  const removed = await fillNativeZones(project, fixtureLookup(project), localEda);
  expect(removed.fill.zones[0].polygons).toHaveLength(1);
  expect(removed.fill.zones[0].polygons[0].outer.every(([x]) => x <= 19)).toBe(true);
}, 60000);
