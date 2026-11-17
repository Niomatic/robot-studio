import type { PcbTrace, PcbVia, Project, Vec2 } from '@core/types';
import { pcbTraceAnchor } from '@core/pcbRouteAnchor';

/**
 * Existing copper is edited where it lies, as in Altium (brief 152): the body of a track segment slides across
 * itself (KiCad's Slide), an inside corner and a via move freely (KiCad's Drag).
 */
export type CopperHandle = 'segment' | 'corner' | 'via';

const same = (a: Vec2, b: Vec2) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

/**
 * The corners of a track that can be dragged: where it bends, and where it meets exactly one other segment of its
 * net on its layer — not on a via or a pad, which hold the copper in place. KiCad stores most tracks as single
 * segments, so most corners are joints of two of them.
 */
export function trackCorners(project: Project, trace: PcbTrace, fixed: Vec2[] = []): Vec2[] {
  const ends = project.pcb.traces.filter((item) => item.id !== trace.id && item.netId === trace.netId && item.layer === trace.layer && item.points.length > 1).flatMap((item) => [item.points[0], item.points[item.points.length - 1]]);
  const held = [...fixed, ...project.pcb.vias.filter((via) => via.netId === trace.netId).map((via) => via.at)];
  const last = trace.points.length - 1;
  return trace.points.filter((at, i) => !held.some((point) => same(point, at)) && (i > 0 && i < last || ends.filter((end) => same(end, at)).length === 1));
}

/**
 * A point on segment a–b near `at`, kept off its ends: KiCad drags a corner when an edit starts within half the
 * width of a segment's end, and slides the segment anywhere else.
 */
export function slideAnchor(a: Vec2, b: Vec2, at: Vec2, width: number): Vec2 {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  if (!length) return [a[0], a[1]];
  const margin = (width / 2 + .05) / length;
  if (margin >= .5) return [a[0] + dx / 2, a[1] + dy / 2];
  const t = Math.max(margin, Math.min(1 - margin, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (length * length)));
  return [a[0] + t * dx, a[1] + t * dy];
}

const cursors = new Map<number, string>();
const fallback = (degrees: number) => {
  const across = ((degrees + 90) % 180 + 180) % 180;
  return across < 22.5 || across >= 157.5 ? 'ew-resize' : across < 67.5 ? 'nwse-resize' : across < 112.5 ? 'ns-resize' : 'nesw-resize';
};

/** The cursor over a segment: a bar along it and an arrow to each side, turned to the segment's angle (5° steps). */
export function slideCursor(a: Vec2, b: Vec2): string {
  const degrees = ((Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI / 5) * 5) % 180 + 180) % 180;
  let cursor = cursors.get(degrees);
  if (!cursor) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><g transform='rotate(${degrees} 16 16)' fill='#111' stroke='#fff' stroke-width='1.4' stroke-linejoin='round'><path d='M16 2.5 21.5 8.5H17.6V12.4H14.4V8.5H10.5Z'/><path d='M16 29.5 21.5 23.5H17.6V19.6H14.4V23.5H10.5Z'/><rect x='4.5' y='14' width='23' height='4' rx='1'/></g></svg>`;
    cursor = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, ${fallback(degrees)}`;
    cursors.set(degrees, cursor);
  }
  return cursor;
}

/** After an edit the board's copper is numbered anew: the copper of that net now nearest to where it was let go. */
export function copperNear(project: Project, netId: string, at: Vec2, handle: CopperHandle): PcbTrace | PcbVia | null {
  let best: PcbTrace | PcbVia | null = null, distance = Infinity;
  const consider = (item: PcbTrace | PcbVia, d: number, reach: number) => { if (d <= reach && d < distance) { best = item; distance = d; } };
  if (handle === 'via') for (const via of project.pcb.vias) if (via.netId === netId) consider(via, Math.hypot(via.at[0] - at[0], via.at[1] - at[1]), via.diameter / 2 + .5);
  if (handle !== 'via') for (const trace of project.pcb.traces) if (trace.netId === netId && trace.points.length > 1) {
    const point = pcbTraceAnchor(trace, at);
    consider(trace, Math.hypot(point[0] - at[0], point[1] - at[1]), trace.width / 2 + .5);
  }
  return best;
}
