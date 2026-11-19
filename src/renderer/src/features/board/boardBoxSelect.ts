import { placedBox } from '@core/pcbAlign';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { ModuleLookup, Project, Vec2 } from '@core/types';

/**
 * What a box drawn on the board selects (briefs 159, 187), as on the schematic and in Altium: drawn left to right it takes what
 * lies wholly inside, right to left whatever it touches. Components by their courtyards; tracks of the layers given by their
 * centre lines; vias by their lands. Pure, so it is tested alone.
 */
type Box = { x0: number; y0: number; x1: number; y1: number };
const boxOf = (from: Vec2, to: Vec2): Box => ({ x0: Math.min(from[0], to[0]), y0: Math.min(from[1], to[1]), x1: Math.max(from[0], to[0]), y1: Math.max(from[1], to[1]) });
const inside = (box: Box, [x, y]: Vec2) => x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;

/** Whether a segment meets a box: an end inside it, or the segment crossing one of its sides (Liang–Barsky). */
export function segmentMeetsBox(box: Box, a: Vec2, b: Vec2): boolean {
  if (inside(box, a) || inside(box, b)) return true;
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - box.x0], [dx, box.x1 - a[0]], [-dy, a[1] - box.y0], [dy, box.y1 - a[1]]] as [number, number][]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

export function partsInBox(project: Project, lookup: ModuleLookup, from: Vec2, to: Vec2): string[] {
  const box = boxOf(from, to), touching = to[0] < from[0];
  return Object.keys(project.pcb.placements).filter((id) => {
    const placed = placedBox(project, lookup, id);
    if (!placed) return false;
    return touching ? placed[0] <= box.x1 && placed[2] >= box.x0 && placed[1] <= box.y1 && placed[3] >= box.y0 : placed[0] >= box.x0 && placed[2] <= box.x1 && placed[1] >= box.y0 && placed[3] <= box.y1;
  });
}

/** The tracks of `layers` and the vias a box selects, by id. */
export function copperInBox(project: Project, from: Vec2, to: Vec2, layers: readonly PcbCopperLayer[], kinds: { tracks: boolean; vias: boolean }): string[] {
  const box = boxOf(from, to), touching = to[0] < from[0];
  const tracks = !kinds.tracks ? [] : project.pcb.traces.filter((trace) => layers.includes(trace.layer) && (touching
    ? trace.points.some((point, i) => i > 0 && segmentMeetsBox(box, trace.points[i - 1], point)) || trace.points.length === 1 && inside(box, trace.points[0])
    : trace.points.every((point) => inside(box, point))));
  const vias = !kinds.vias || !layers.length ? [] : project.pcb.vias.filter(({ at: [x, y], diameter }) => {
    const r = diameter / 2;
    if (!touching) return x - r >= box.x0 && x + r <= box.x1 && y - r >= box.y0 && y + r <= box.y1;
    const dx = x - Math.max(box.x0, Math.min(x, box.x1)), dy = y - Math.max(box.y0, Math.min(y, box.y1));
    return dx * dx + dy * dy <= r * r;
  });
  return [...tracks.map((trace) => trace.id), ...vias.map((via) => via.id)];
}
