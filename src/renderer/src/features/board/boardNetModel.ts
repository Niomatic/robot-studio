import { pcbPads, ratsnest } from '@core/pcb';
import type { ModuleLookup, PinRef, Project } from '@core/types';

export interface BoardNetPin extends PinRef {
  name: string;
  partName: string;
  padNumbers: string[];
  placed: boolean;
}
export interface BoardNetRow {
  id: string;
  name: string;
  pins: BoardNetPin[];
  pads: number;
  tracks: number;
  vias: number;
  open: number;
  hasGeometry: boolean;
}

/** Receives the same board-scoped project used by the canvas; logical pins are not physical pads. */
export function boardNetModel(project: Project, lookup: ModuleLookup): BoardNetRow[] {
  const rows = new Map<string, BoardNetRow>(project.nets.map((net) => [net.id, {
    id: net.id, name: net.name, pins: [], pads: 0, tracks: 0, vias: 0, open: 0, hasGeometry: false,
  }]));
  const parts = new Map(project.parts.map((part) => [part.id, part]));
  const padsByPin = new Map<string, string[]>();
  for (const pad of pcbPads(project, lookup)) {
    const key = JSON.stringify([pad.partId, pad.pinId]);
    const numbers = padsByPin.get(key) ?? [];
    numbers.push(pad.number); padsByPin.set(key, numbers);
    const row = pad.netId && rows.get(pad.netId);
    if (row) { row.pads++; row.hasGeometry = true; }
  }
  for (const trace of project.pcb.traces) {
    const row = rows.get(trace.netId);
    if (row) { row.tracks++; row.hasGeometry = true; }
  }
  for (const via of project.pcb.vias) {
    const row = rows.get(via.netId);
    if (row) { row.vias++; row.hasGeometry = true; }
  }
  for (const rat of ratsnest(project, lookup)) {
    const row = rows.get(rat.netId); if (row) row.open++;
  }
  for (const net of project.nets) rows.get(net.id)!.pins = net.nodes.flatMap((node) => {
    const part = parts.get(node.partId);
    if (!part) return [];
    const pin = lookup(part.moduleId)?.pins?.find((item) => item.id === node.pinId);
    return [{ ...node, name: pin?.name ?? node.pinId, partName: part.name, padNumbers: padsByPin.get(JSON.stringify([node.partId, node.pinId])) ?? [], placed: !!project.pcb.placements[part.id] }];
  });
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
}
