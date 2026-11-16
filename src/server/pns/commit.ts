import { applyCommand } from '@core/commands';
import { projectForBoard } from '@core/boards';
import { connectedPcbPads, pcbPads } from '@core/pcb';
import type { DrcFinding } from '@core/boardCircuit';
import type { ModuleLookup, Project } from '@core/types';
import type { PcbZoneFill } from '@core/pcbZones';
import type { DesignSnapshot } from '../kicad/snapshot';
import { pointToNm, toNm, type PnsActiveRoute, type PnsSnapshot, type ValidatedPnsCandidate } from './contract';
import { validateCandidate } from './validate';

/** Match the native segment partition before comparing existing local rule findings. */
export function segmentedPnsBoard(project: Project): Project {
  return { ...project, pcb: { ...project.pcb, traces: project.pcb.traces.flatMap((trace) => trace.points.slice(1).map((point, index) => ({ ...trace, id: `${trace.id}:${index}`, points: [trace.points[index], point] }))) } };
}

/** A shove may add connections, but must preserve every previously connected pad group. */
export function disconnectedPadGroups(before: Project, after: Project, lookup: ModuleLookup): DrcFinding[] {
  const next = new Map(connectedPcbPads(after, lookup).map((net) => [net.netId, net.groups]));
  const pads = pcbPads(before, lookup), problems: DrcFinding[] = [];
  for (const net of connectedPcbPads(before, lookup)) for (const group of net.groups) {
    if (group.length < 2 || next.get(net.netId)?.some((current) => group.every((pad) => current.includes(pad)))) continue;
    const pad = pads.find((pad) => pad.key === group[0]);
    problems.push({ kind: 'pns_connectivity', message: `${before.nets.find((item) => item.id === net.netId)?.name ?? net.netId}: native routing would disconnect ${group.join(', ')}.`, ...(pad ? { at: [pad.x, pad.y] } : {}) });
  }
  return problems;
}

/** An explicit pad-to-pad finish must fulfil that connection, even on an initially open net. */
export function unfulfilledPadIntent(project: Project, lookup: ModuleLookup, netId: string, intent?: { fromPad: string; toPad: string }): DrcFinding[] {
  if (!intent || connectedPcbPads(project, lookup).find((net) => net.netId === netId)?.groups.some((group) => group.includes(intent.fromPad) && group.includes(intent.toPad))) return [];
  const pad = pcbPads(project, lookup).find((pad) => pad.key === intent.toPad);
  return [{ kind: 'pns_endpoint', message: `The native path did not connect ${intent.fromPad} to ${intent.toPad}.`, ...(pad ? { at: [pad.x, pad.y] } : {}) }];
}

/** Rule checks must see the exact rounded copper that the canonical command will store. */
export function preparePnsCommit(snapshot: DesignSnapshot, candidate: ValidatedPnsCandidate, input: PnsSnapshot, routeNetId: string, intent?: { fromPad: string; toPad: string }, active?: PnsActiveRoute, zoneFill?: PcbZoneFill) {
  const command = {
    type: 'pcb.route.set' as const, projectId: snapshot.source.projectId, boardId: snapshot.source.boardId,
    traces: candidate.traces.map(({ net, layer, width, points }) => ({ net, layer, width, points })),
    vias: candidate.vias.map(({ net, at, drill, diameter }) => ({ net, at, drill, diameter })),
    ...(zoneFill ? { zoneFill } : {}),
  };
  const proposed = applyCommand(snapshot.systemProject, command, snapshot.lookup).project;
  const board = projectForBoard(proposed, snapshot.source.boardId);
  const rounded = validateCandidate({
    status: candidate.status,
    activeLayer: candidate.activeLayer,
    traces: board.pcb.traces.map((trace, index) => ({ id: candidate.traces[index].id, sourceId: candidate.traces[index].sourceId, netId: trace.netId, layer: trace.layer, widthNm: toNm(trace.width), pointsNm: trace.points.map(pointToNm) })),
    vias: board.pcb.vias.map((via, index) => ({ id: candidate.vias[index].id, sourceId: candidate.vias[index].sourceId, netId: via.netId, atNm: pointToNm(via.at), drillNm: toNm(via.drill), diameterNm: toNm(via.diameter) })),
  }, input, routeNetId, active);
  rounded.measurements = candidate.measurements;
  rounded.connections = candidate.connections;
  const paired = (candidate.connections ?? []).flatMap((item) => unfulfilledPadIntent(board, snapshot.lookup, item.netId, { fromPad: input.pads.find((pad) => pad.id === item.fromPadId)!.key, toPad: input.pads.find((pad) => pad.id === item.toPadId)!.key }));
  return { command, board, candidate: rounded, problems: [...disconnectedPadGroups(snapshot.project, board, snapshot.lookup), ...unfulfilledPadIntent(board, snapshot.lookup, routeNetId, intent), ...paired] };
}
