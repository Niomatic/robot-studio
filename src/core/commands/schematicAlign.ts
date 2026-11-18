import { PCB_ALIGNS, type PcbAlign } from '../pcbAlign';
import { SCH, partSymbolLayout } from '../schematic';
import type { ModuleLookup, Project } from '../types';
import { partOf } from './shared';

/** Aligns or distributes symbols of a sheet by their boxes (brief 166), as one Undo step: the PCB's words (brief 159). */
export type SchematicAlignCommand = { type: 'schematic.align'; ids: string[]; how: PcbAlign };

type Box = [number, number, number, number];
const snap = (v: number) => Math.round(v / SCH.grid) * SCH.grid;
const centre = (box: Box, axis: 0 | 1) => (box[axis] + box[axis + 2]) / 2;

/** How far each symbol moves: align needs two symbols, distribute three (the outermost stay, the rest spaced by their centres). */
export function alignedSymbols(boxes: { id: string; box: Box }[], how: PcbAlign): Record<string, [number, number]> {
  if (!PCB_ALIGNS.includes(how)) throw new Error(`Align is one of ${PCB_ALIGNS.join(', ')}.`);
  const distribute = how === 'distributeX' || how === 'distributeY';
  if (boxes.length < (distribute ? 3 : 2)) throw new Error(distribute ? 'Distributing needs three symbols or more.' : 'Aligning needs two symbols or more.');
  const all: Box = [Math.min(...boxes.map(({ box }) => box[0])), Math.min(...boxes.map(({ box }) => box[1])), Math.max(...boxes.map(({ box }) => box[2])), Math.max(...boxes.map(({ box }) => box[3]))];
  const by: Record<string, [number, number]> = {};
  if (distribute) {
    const axis = how === 'distributeX' ? 0 : 1, sorted = [...boxes].sort((a, b) => centre(a.box, axis) - centre(b.box, axis));
    const first = centre(sorted[0].box, axis), step = (centre(sorted.at(-1)!.box, axis) - first) / (sorted.length - 1);
    sorted.forEach((item, i) => { const d = snap(first + step * i - centre(item.box, axis)); by[item.id] = axis ? [0, d] : [d, 0]; });
    return by;
  }
  for (const { id, box } of boxes) {
    by[id] = how === 'left' ? [snap(all[0] - box[0]), 0] : how === 'right' ? [snap(all[2] - box[2]), 0]
      : how === 'top' ? [0, snap(all[1] - box[1])] : how === 'bottom' ? [0, snap(all[3] - box[3])]
        : how === 'centerX' ? [snap(centre(all, 0) - centre(box, 0)), 0] : [0, snap(centre(all, 1) - centre(box, 1))];
  }
  return by;
}

export function applySchematicAlignCommand(p: Project, cmd: SchematicAlignCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (!Array.isArray(cmd.ids)) throw new Error('Name the symbols to align.');
  const ids = [...new Set(cmd.ids)];
  const boxes = ids.map((id) => {
    const part = partOf(p, id);
    const layout = partSymbolLayout(p, lookup, part);
    if (!layout) throw new Error(`${id} has no symbol on the schematic: it has no electrical pins.`);
    const at = part.schematic ?? { x: 60, y: 40 };
    return { id, box: [at.x + layout.body.x0, at.y + layout.body.y0, at.x + layout.body.x1, at.y + layout.body.y1] as Box };
  });
  const by = alignedSymbols(boxes, cmd.how);
  for (const id of ids) {
    const part = partOf(p, id), [dx, dy] = by[id];
    const at = part.schematic ?? { x: 60, y: 40 };
    part.schematic = { ...at, x: at.x + dx, y: at.y + dy };
  }
  // A run drawn by hand between two symbols that moved alike moves with them; any other turns a corner at its pin.
  for (const wires of Object.values(p.schematicWires ?? {})) for (const wire of wires) {
    const [a, b] = [by[wire.from.partId], by[wire.to.partId]];
    if (a && b && a[0] === b[0] && a[1] === b[1] && (a[0] || a[1])) wire.via = wire.via.map(([x, y]) => [x + a[0], y + a[1]]);
  }
  return { moved: ids.filter((id) => by[id][0] || by[id][1]), how: cmd.how };
}
