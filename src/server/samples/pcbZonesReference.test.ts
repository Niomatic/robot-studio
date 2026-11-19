import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { projectForBoard } from '@core/boards';
import { ratsnest } from '@core/pcb';
import { currentPcbZoneFill, pcbZoneFillSource, type PcbZoneFill } from '@core/pcbZones';
import { pointInPcbPolygon } from '@core/pcbZoneGeometry';
import { HEXAPOD } from '@core/samples/hexapod';
import { buildH1PcbRegions } from '@core/samples/hexapod/pcbRegions';
import { h1PcbEngineering } from '@core/samples/hexapod/pcbEngineering';
import { h1PcbNetClasses } from '@core/samples/hexapod/pcbNetClasses';
import { routeRequest, type RouteResult } from '@core/boardCircuit';
import type { NativeRouteReply } from '@core/pcbNativeRouting';
import type { Pcb } from '@core/types';
import { applyCommand } from '@core/commands';
import { localEda } from '../eda/Eda';
import { ProjectStore } from '../store';
import { fillNativeZones, locateZoneEngine, stitchNativeVias } from '../zones/provider';
import { stitchingJob, stitchingVias } from '@core/pcbStitching';
import { h1Stitching } from '@core/samples/hexapod/pcbFinishing';

const referencePath = resolve('src/core/samples/hexapod/pcbZonesFill.json');
const routingReferencePath = resolve('src/core/samples/hexapod/pcbRouting.json');
const stitchingReferencePath = resolve('src/core/samples/hexapod/pcbStitching.json');
const writing = process.env.ROBOT_STUDIO_WRITE_ZONE_REFERENCE === '1';

it('checks real H1 pours and mounting keepouts before writing its exact-source native fill reference', async (context) => {
  const engine = await locateZoneEngine();
  if (!engine.supported) {
    if (writing) throw new Error(engine.error ?? 'The native KiCad zone engine is unavailable.');
    context.skip(); return;
  }
  const directory = mkdtempSync(join(tmpdir(), 'robot-h1-zone-reference-'));
  const store = new ProjectStore(join(directory, 'data'));
  store.openCopy(resolve('samples', HEXAPOD.id), 'zone-reference-test');
  store.dispatch({ type: 'pcb.configure', boardId: 'PCB1', configuration: { engineering: h1PcbEngineering(store.project) } }, 'zone-reference-test');
  // Regions are made afresh, in the order the generator makes them: a region's place in the list is part of the source.
  for (const zone of store.project.pcb.zones ?? []) store.dispatch({ type: 'pcb.zone.remove', boardId: 'PCB1', id: zone.id }, 'zone-reference-test');
  for (const keepout of store.project.pcb.keepouts ?? []) store.dispatch({ type: 'pcb.keepout.remove', boardId: 'PCB1', id: keepout.id }, 'zone-reference-test');
  buildH1PcbRegions((command) => store.dispatch(command, 'zone-reference-test'), store.project, store.lookup);
  store.dispatch({ type: 'pcb.configure', boardId: 'PCB1', configuration: { netClasses: h1PcbNetClasses(store.project, store.lookup) } }, 'zone-reference-test');
  let edit: { before: Pick<Pcb, 'traces' | 'vias'>; after: Pick<Pcb, 'traces' | 'vias'>; result: NativeRouteReply } | undefined;
  if (writing && process.env.ROBOT_STUDIO_H1_ROUTING_EDIT) {
    edit = JSON.parse(readFileSync(resolve(process.env.ROBOT_STUDIO_H1_ROUTING_EDIT), 'utf8')) as typeof edit;
    expect(edit!.result.ok).toBe(true); expect(edit!.result.problems).toEqual([]);
    expect(store.project.pcb.traces).toEqual(edit!.before.traces); expect(store.project.pcb.vias).toEqual(edit!.before.vias);
    const placements = structuredClone(store.project.pcb.placements), copper = edit!.result.candidate;
    store.dispatch({ type: 'pcb.route.set', boardId: 'PCB1', traces: copper.traces.map(({ net, layer, width, points }) => ({ net, layer, width, points })), vias: copper.vias.map(({ net, at, drill, diameter }) => ({ net, at, drill, diameter })) }, 'zone-reference-test');
    expect(store.project.pcb.traces).toEqual(edit!.after.traces); expect(store.project.pcb.vias).toEqual(edit!.after.vias);
    expect(store.project.pcb.placements).toEqual(placements);
  }
  // As the generator builds it: routed copper first, then KiCad's stitching, then its fill (with teardrops).
  if (store.project.pcb.stitching?.some((item) => item.id === 'SGND')) store.dispatch({ type: 'pcb.stitching.remove', boardId: 'PCB1', id: 'SGND' }, 'zone-reference-test');
  const routed = projectForBoard(store.project, 'PCB1'), stitchSource = pcbZoneFillSource(store.project, store.lookup, 'PCB1');
  const stitching = h1Stitching(routed);
  const stitched = await stitchNativeVias(routed, store.lookup, localEda, stitchingJob(routed, stitching));
  expect(stitched.findings, 'Stitching must leave the H1 native DRC clean.').toEqual([]);
  expect(stitched.vias.length).toBeGreaterThan(20);
  store.dispatch({ type: 'pcb.stitching.set', boardId: 'PCB1', stitching, vias: stitched.vias }, 'zone-reference-test');
  expect(stitchingVias(store.project.pcb, 'SGND')).toHaveLength(stitched.vias.length);
  const before = structuredClone(store.project), local = projectForBoard(store.project, 'PCB1');
  const result = await fillNativeZones(local, store.lookup, localEda);
  expect(store.project).toEqual(before);
  writeFileSync(join(directory, 'native-board.kicad_pcb'), result.boardText);
  writeFileSync(join(directory, 'native-findings.json'), JSON.stringify(result.findings, null, 2));
  console.info(`Actual H1 zones evidence: ${directory}; ${result.findings.length} native findings.`);
  if (result.findings.length) console.info(JSON.stringify(result.findings.map(({ code, message, items }) => ({ code, message, items })), null, 2));
  expect(result.findings, 'The H1 native DRC must be clean before promoting a fill reference.').toEqual([]);
  expect(result.fill.zones.map((zone) => zone.zoneId).sort()).toEqual(['Z3V3', 'ZGND', 'ZGNDT']);
  expect(result.fill.teardrops?.length, 'KiCad must make H1 teardrops on its signal joints.').toBeGreaterThan(0);
  // Ground pads lie in ground pours on both sides: KiCad gives them none, judged on the pours' own fill.
  expect(result.fill.teardrops!.filter((entry) => entry.netId === stitching.netId)).toEqual([]);
  for (const zone of result.fill.zones) expect(zone.polygons.length, `${zone.zoneId} must contain actual filled copper.`).toBeGreaterThan(0);
  const mounts = (local.pcb.holes ?? []).filter((hole) => hole.id.startsWith('CHASSIS'));
  expect(mounts).toHaveLength(4); expect(local.pcb.keepouts).toHaveLength(4);
  const ground = result.fill.zones.find((zone) => zone.zoneId === 'ZGND')!;
  const voids = ground.polygons.flatMap((polygon, polygonIndex) => polygon.holes.map((hole, holeIndex) => ({ polygonIndex, holeIndex, hole })));
  const actualMountHoles = new Set<string>();
  for (const mount of mounts) {
    const hole = voids.find((void_) => pointInPcbPolygon(mount.at, { outer: void_.hole, holes: [] }));
    expect(hole, `${mount.id} must have a real native cutout.`).toBeDefined();
    actualMountHoles.add(`${hole!.polygonIndex}:${hole!.holeIndex}`);
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) expect(ground.polygons.some((polygon) => pointInPcbPolygon([mount.at[0] + dx, mount.at[1] + dy], polygon)), `${mount.id} washer clearance must remain copper-free.`).toBe(false);
  }
  expect(actualMountHoles.size).toBe(4);
  expect(result.fill.source).toBe(pcbZoneFillSource(store.project, store.lookup, 'PCB1'));
  store.dispatch({ type: 'pcb.zoneFill.set', boardId: 'PCB1', fill: result.fill, expectedSource: result.fill.source }, 'zone-reference-test');
  expect(currentPcbZoneFill(store.project, store.lookup, 'PCB1')).not.toBeNull();
  expect(ratsnest(projectForBoard(store.project, 'PCB1'), store.lookup)).toEqual([]);
  expect(Object.values(store.project.pcb.placements).some((placement) => placement.locked)).toBe(false);
  if (writing) {
    const routing = JSON.parse(readFileSync(routingReferencePath, 'utf8')) as { request: unknown; result: RouteResult };
    if (edit) {
      const netName = (netId: string) => routed.nets.find((net) => net.id === netId)!.name;
      routing.result.traces = routed.pcb.traces.map(({ netId, layer, width, points }) => ({ net: netName(netId), layer, width, points }));
      routing.result.vias = routed.pcb.vias.map(({ netId, at, drill, diameter }) => ({ net: netName(netId), at, drill, diameter }));
    }
    const checked = applyCommand(before, { type: 'pcb.route.set', traces: routing.result.traces, vias: routing.result.vias }, store.lookup).project;
    expect(checked.pcb.traces).toEqual(before.pcb.traces);
    expect(checked.pcb.vias).toEqual(before.pcb.vias.filter((via) => !via.stitch));
    routing.request = routeRequest(routed, store.lookup);
    writeFileSync(stitchingReferencePath, JSON.stringify({ source: stitchSource, stitching, vias: stitched.vias }, null, 2) + '\n');
    writeFileSync(routingReferencePath, JSON.stringify(routing, null, 2) + '\n');
    writeFileSync(referencePath, JSON.stringify(result.fill, null, 2) + '\n');
  }
  if (existsSync(referencePath)) {
    const reference = JSON.parse(readFileSync(referencePath, 'utf8')) as PcbZoneFill;
    expect(reference.source).toBe(result.fill.source);
    expect(reference).toMatchObject({ engine: 'kicad', version: '10.0.8' });
  }
  store.flush();
}, 180000);
