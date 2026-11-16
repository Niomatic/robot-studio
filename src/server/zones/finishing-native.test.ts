import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { projectForBoard } from '@core/boards';
import { connectedPcbPads, pcbPads, ratsnest } from '@core/pcb';
import { currentPcbZoneFill } from '@core/pcbZones';
import { pointInPcbPolygon } from '@core/pcbZoneGeometry';
import { stitchingVias } from '@core/pcbStitching';
import { HEXAPOD } from '@core/samples/hexapod';
import { h1Stitching } from '@core/samples/hexapod/pcbFinishing';
import { buildH1PcbRegions } from '@core/samples/hexapod/pcbRegions';
import { localEda } from '../eda/Eda';
import { ProjectStore } from '../store';
import { locateZoneEngine } from './provider';
import { ZoneFillService } from './ZoneFillService';

it('makes KiCad teardrops and DRC-checked stitching vias on the real H1 board, as one Undo step', async (context) => {
  if (!(await locateZoneEngine()).supported) { context.skip(); return; }
  const store = new ProjectStore(join(mkdtempSync(join(tmpdir(), 'robot-finishing-')), 'data'));
  store.openCopy(resolve('samples', HEXAPOD.id), 'finishing-test');
  buildH1PcbRegions((command) => store.dispatch(command, 'finishing-test'), store.project, store.lookup);
  const before = structuredClone(store.project.pcb), stitching = h1Stitching(projectForBoard(store.project, 'PCB1'));
  const service = new ZoneFillService(store, localEda);
  const started = performance.now();
  const result = await service.fill({ boardId: 'PCB1', stitching }, 'finishing-test');
  console.info(`H1 stitching: ${result.stitched?.vias} vias kept, ${result.stitched?.rejected} rejected by KiCad, ${result.fill?.teardrops?.reduce((sum, entry) => sum + entry.polygons.length, 0)} teardrops, ${Math.round(performance.now() - started)} ms`);
  if (result.findings.length) console.info(JSON.stringify(result.findings.map(({ code, message }) => ({ code, message })), null, 2));
  expect(result.stale).toBe(false);
  expect(result.findings, 'KiCad DRC must stay clean with teardrops and stitching').toEqual([]);
  const pcb = projectForBoard(store.project, 'PCB1').pcb, vias = stitchingVias(pcb, 'SGND');
  expect(vias.length).toBe(result.stitched!.vias);
  expect(vias.length).toBeGreaterThan(20);
  // Every via sits in KiCad's ground copper on both sides, and the fill is current for the board as stored.
  const fill = currentPcbZoneFill(store.project, store.lookup, 'PCB1')!;
  expect(fill).not.toBeNull();
  for (const zoneId of ['ZGND', 'ZGNDT']) {
    const zone = fill.zones.find((entry) => entry.zoneId === zoneId)!;
    for (const via of vias) expect(zone.polygons.some((polygon) => pointInPcbPolygon(via.at, polygon)), `${via.id} in ${zoneId}`).toBe(true);
  }
  // Teardrops are KiCad's copper on signal joints; none on ground pads, which lie in their own pours.
  const teardrops = fill.teardrops ?? [];
  expect(teardrops.length).toBeGreaterThan(0);
  const ground = store.project.nets.find((net) => net.name === 'GND')!.id;
  expect(teardrops.every((entry) => entry.netId !== ground && entry.polygons.length)).toBe(true);
  // Routing copper, placements and connectivity are untouched; only stitching vias were added.
  expect(pcb.traces).toEqual(before.traces);
  expect(pcb.vias.filter((via) => !via.stitch)).toEqual(before.vias.filter((via) => !via.stitch));
  expect(ratsnest(projectForBoard(store.project, 'PCB1'), store.lookup)).toEqual([]);
  expect(connectedPcbPads(projectForBoard(store.project, 'PCB1'), store.lookup).find((net) => net.netId === ground)!.groups).toHaveLength(1);
  expect(pcbPads(projectForBoard(store.project, 'PCB1'), store.lookup).length).toBeGreaterThan(0);
  store.undo('finishing-test');
  expect(projectForBoard(store.project, 'PCB1').pcb.vias).toEqual(before.vias);
  service.close();
}, 400000);
