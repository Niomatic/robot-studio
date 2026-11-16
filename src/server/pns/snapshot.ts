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
  const copperNm = toNm(stackup.copperThickness), gapNm = toNm((stackup.thickness - copperLayers.length * stackup.copperThickness) / (copperLayers.length - 1));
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
    sizeNm: pointToNm([pcb.width, pcb.height]), layers: [...copperLayers], nets,
    // KiCad counts full outer copper and half the internal endpoint layers for path height.
    layerZNm: copperLayers.map((_, index) => index === 0 ? 0 : index === copperLayers.length - 1 ? copperLayers.length * copperNm + (copperLayers.length - 1) * gapNm : index * (gapNm + copperNm) + Math.floor(copperNm / 2)),
    pads: pcbPads(project, lookup).map((pad) => ({ id: `pad:${pad.key}`, key: pad.key, netId: pad.netId ?? null, atNm: pointToNm([pad.x, pad.y]), sizeNm: pointToNm(pad.size), drillNm: toNm(pad.drill), shape: pad.shape, rotation: pad.rotation })),
    holes: [...holes.map((hole) => ({ id: `board:${hole.id}`, atNm: pointToNm(hole.at), diameterNm: toNm(hole.diameter) })), ...moduleHoles],
    traces: pcb.traces.flatMap((trace) => trace.points.slice(1).flatMap((point, index) => {
      const start = pointToNm(trace.points[index]), end = pointToNm(point);
      if (start[0] === end[0] && start[1] === end[1]) return [];
      const id = `${trace.id}:${index}`;
      return [{ id, sourceId: id, netId: trace.netId, layer: trace.layer, widthNm: toNm(trace.width), pointsNm: [start, end] as [typeof start, typeof end] }];
    })),
    vias: pcb.vias.map((via) => ({ id: via.id, sourceId: via.id, netId: via.netId, atNm: pointToNm(via.at), drillNm: toNm(via.drill), diameterNm: toNm(via.diameter) })),
    ...((pcb.keepouts?.length ?? 0) ? { keepouts: pcb.keepouts!.map((keepout) => ({ id: keepout.id, layers: [...keepout.layers], polygonNm: { outer: keepout.polygon.outer.map(pointToNm), holes: keepout.polygon.holes.map((ring) => ring.map(pointToNm)) }, tracks: keepout.tracks, vias: keepout.vias, pads: keepout.pads, pours: keepout.pours })) } : {}),
    rules: { clearanceNm: toNm(rules.clearance), edgeClearanceNm: toNm(rules.edgeClearance), viaDrillNm: toNm(rules.viaDrill), viaDiameterNm: toNm(rules.viaDiameter) },
  };
}
