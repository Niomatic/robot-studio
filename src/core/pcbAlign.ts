import { padPosition } from './pcb';
import { resolvedFootprint } from './pcbFootprint';
import type { ModuleLookup, PcbPlacement, Project } from './types';

/**
 * Aligning and distributing components (brief 159), as Altium's Align tools: by the boxes of their courtyards as they lie
 * on the board, to the box of all of them. Pure: which placement each part moves to.
 */
export const PCB_ALIGNS = ['left', 'right', 'top', 'bottom', 'centerX', 'centerY', 'distributeX', 'distributeY'] as const;
export type PcbAlign = typeof PCB_ALIGNS[number];
export const PCB_ALIGN_NAMES: Record<PcbAlign, string> = {
  left: 'Align left edges', right: 'Align right edges', top: 'Align top edges', bottom: 'Align bottom edges',
  centerX: 'Align centres in a column', centerY: 'Align centres in a row', distributeX: 'Distribute across', distributeY: 'Distribute down',
};

type Box = [number, number, number, number];

/** A placed part's courtyard as it lies on the board: its box. */
export function placedBox(project: Project, lookup: ModuleLookup, partId: string): Box | null {
  const placement = project.pcb.placements[partId], part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  if (!placement || !def) return null;
  const points = resolvedFootprint(def).courtyard.map((point) => padPosition(placement, point));
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Where each part goes. Align needs two parts, distribute three: the outermost stay, the rest are spaced by their centres. */
export function alignedPlacements(project: Project, lookup: ModuleLookup, ids: readonly string[], how: PcbAlign): { partId: string; x: number; y: number }[] {
  if (!PCB_ALIGNS.includes(how)) throw new Error(`Align is one of ${PCB_ALIGNS.join(', ')}.`);
  const parts = [...new Set(ids)].map((id) => {
    const box = placedBox(project, lookup, id);
    if (!box) throw new Error(`${id} is not placed on this board.`);
    return { id, box, at: project.pcb.placements[id] as PcbPlacement };
  });
  const distribute = how === 'distributeX' || how === 'distributeY';
  if (parts.length < (distribute ? 3 : 2)) throw new Error(distribute ? 'Distributing needs three components or more.' : 'Aligning needs two components or more.');
  const all: Box = [Math.min(...parts.map(({ box }) => box[0])), Math.min(...parts.map(({ box }) => box[1])), Math.max(...parts.map(({ box }) => box[2])), Math.max(...parts.map(({ box }) => box[3]))];
  const round = (value: number) => +value.toFixed(3);
  const shift = (part: typeof parts[number], dx: number, dy: number) => ({ partId: part.id, x: round(part.at.x + dx), y: round(part.at.y + dy) });
  const centre = (box: Box, axis: 0 | 1) => (box[axis] + box[axis + 2]) / 2;
  if (distribute) {
    const axis = how === 'distributeX' ? 0 : 1, sorted = [...parts].sort((a, b) => centre(a.box, axis) - centre(b.box, axis));
    const first = centre(sorted[0].box, axis), step = (centre(sorted.at(-1)!.box, axis) - first) / (sorted.length - 1);
    return sorted.map((part, i) => { const by = first + step * i - centre(part.box, axis); return shift(part, axis ? 0 : by, axis ? by : 0); });
  }
  return parts.map((part) => {
    const { box } = part;
    switch (how) {
      case 'left': return shift(part, all[0] - box[0], 0);
      case 'right': return shift(part, all[2] - box[2], 0);
      case 'top': return shift(part, 0, all[1] - box[1]);
      case 'bottom': return shift(part, 0, all[3] - box[3]);
      // centerX: one column, the same X; centerY: one row, the same Y.
      case 'centerX': return shift(part, centre(all, 0) - centre(box, 0), 0);
      default: return shift(part, 0, centre(all, 1) - centre(box, 1));
    }
  });
}
