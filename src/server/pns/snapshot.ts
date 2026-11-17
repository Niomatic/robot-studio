import { projectForBoard } from '@core/boards';
import { padPosition, pcbPads } from '@core/pcb';
import { pcbNetRules } from '@core/pcbNetRules';
import { pcbConfiguration } from '@core/pcbConfiguration';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleLookup, Project } from '@core/types';
import { pointToNm, toNm, type PnsSnapshot } from './contract';

/** Exact current board geometry; purchased modules remain their actual physical pad interfaces. */
export function pnsSnapshot(source: Project, lookup: ModuleLookup, boardId?: string): PnsSnapshot {
  const project = projectForBoard(source, boardId), { pcb } = project;
  const { copperLayers, rules, holes, stackup } = pcbConfiguration(pcb);
  // KiCad's router sees a single-sided board as the two copper layers KiCad builds it with, the empty one closed (brief 156).
  const single = copperLayers.length === 1, layers = single ? ['top', 'bottom'] as const : copperLayers;
  // Each layer rounded to nm before it is added, as the heights always were, so a board's heights do not move by a nanometre.
  const copperNm = stackup.stack.copper.map((layer) => toNm(layer.thickness)), dielectricNm = stackup.stack.dielectrics.map((item) => toNm(item.thickness));
  const topNm = copperNm.map((_, index) => copperNm.slice(0, index).reduce((sum, value, j) => sum + value + dielectricNm[j], 0));
  const nets = project.nets.map((net) => {
    const selected = pcbNetRules(project, lookup, net.id);
    return { id: net.id, name: net.name, minWidthNm: toNm(selected.minWidth), ...(selected.classId ? { preferredWidthNm: toNm(selected.trackWidth), maxWidthNm: toNm(selected.maxWidth), clearanceNm: toNm(selected.clearance), viaDrillNm: toNm(selected.viaDrill), viaDiameterNm: toNm(selected.viaDiameter) } : {}) };
  });
  const known = new Set(nets.map((net) => net.id));
  for (const item of [...pcb.traces, ...pcb.vias]) if (!known.has(item.netId)) throw new Error(`Copper ${item.id} has no net on this board.`);
  const moduleHoles = Object.entries(pcb.placements).flatMap(([partId, placement]) => {
    const part = project.parts.find((part) => part.id === partId), def = part && lookup(part.moduleId);
    if (!def) throw new Error(`Cannot resolve PNS footprint ${partId}.`);
    return resolvedFootprint(def).holes.map((hole) => ({ id: `part:${partId}:${hole.id}`, atNm: pointToNm(padPosition(placement, hole.at)), diameterNm: toNm(hole.diameter) }));
  });
  return {
    sizeNm: pointToNm([pcb.width, pcb.height]), layers: [...layers], nets,
    // KiCad counts full outer copper and half the internal endpoint layers for path height.
    layerZNm: single ? [0, toNm(stackup.thickness)] : topNm.map((top, index) => index === 0 ? 0 : index === topNm.length - 1 ? top + copperNm[index] : top + Math.floor(copperNm[index] / 2)),
    pads: pcbPads(project, lookup).map((pad) => ({ id: `pad:${pad.key}`, key: pad.key, netId: pad.netId ?? null, atNm: pointToNm([pad.x, pad.y]), sizeNm: pointToNm(pad.size), drillNm: toNm(pad.drill), shape: pad.shape, rotation: pad.rotation })),
    holes: [...holes.map((hole) => ({ id: `board:${hole.id}`, atNm: pointToNm(hole.at), diameterNm: toNm(hole.diameter) })), ...moduleHoles],
    traces: pcb.traces.flatMap((trace) => trace.points.slice(1).flatMap((point, index) => {
      const start = pointToNm(trace.points[index]), end = pointToNm(point);
      if (start[0] === end[0] && start[1] === end[1]) return [];
      const id = `${trace.id}:${index}`;
      return [{ id, sourceId: id, netId: trace.netId, layer: trace.layer, widthNm: toNm(trace.width), pointsNm: [start, end] as [typeof start, typeof end] }];
    })),
    vias: pcb.vias.map((via) => ({ id: via.id, sourceId: via.id, netId: via.netId, atNm: pointToNm(via.at), drillNm: toNm(via.drill), diameterNm: toNm(via.diameter) })),
    ...((pcb.keepouts?.length ?? 0) || single ? { keepouts: [...(pcb.keepouts ?? []).map((keepout) => ({ id: keepout.id, layers: [...keepout.layers], polygonNm: { outer: keepout.polygon.outer.map(pointToNm), holes: keepout.polygon.holes.map((ring) => ring.map(pointToNm)) }, tracks: keepout.tracks, vias: keepout.vias, pads: keepout.pads, pours: keepout.pours })),
      ...(single ? [{ id: 'single_sided', layers: [copperLayers[0] === 'top' ? 'bottom' as const : 'top' as const], polygonNm: { outer: [[0, 0], [pcb.width, 0], [pcb.width, pcb.height], [0, pcb.height]].map((at) => pointToNm(at as [number, number])), holes: [] }, tracks: true, vias: true, pads: false, pours: true }] : [])] } : {}),
    rules: { clearanceNm: toNm(rules.clearance), edgeClearanceNm: toNm(rules.edgeClearance), viaDrillNm: toNm(rules.viaDrill), viaDiameterNm: toNm(rules.viaDiameter) },
  };
}
