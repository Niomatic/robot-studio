import type { Vec2 } from '../types';
import type { Curve2 } from './types';

/**
 * The points of a view a dimension is put on (brief 211): the ends and middles of its lines, the centres, ends and
 * quarter points of its arcs — what a person's pointer and an agent's numbers are snapped to, so that a dimension
 * stands on the part and not beside it.
 */

export type SnapKind = 'end' | 'mid' | 'centre' | 'quadrant';
export interface SnapPoint {
  p: Vec2;
  kind: SnapKind;
}

const at = (c: Vec2, r: number, deg: number): Vec2 => [c[0] + r * Math.cos((deg * Math.PI) / 180), c[1] + r * Math.sin((deg * Math.PI) / 180)];
const key = (p: Vec2) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`;

export function snapPoints(curves: Curve2[]): SnapPoint[] {
  const out = new Map<string, SnapPoint>();
  const add = (p: Vec2, kind: SnapKind) => {
    const k = key(p);
    // A centre or an end says more than a middle on the same spot.
    if (!out.has(k) || out.get(k)!.kind === 'mid') out.set(k, { p, kind });
  };
  for (const c of curves) {
    if (c.kind === 'line') {
      add(c.a, 'end');
      add(c.b, 'end');
      add([(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2], 'mid');
    } else if (c.kind === 'poly') {
      add(c.points[0], 'end');
      add(c.points[c.points.length - 1], 'end');
    } else {
      add(c.c, 'centre');
      const full = c.to - c.from >= 359.99;
      if (!full) {
        add(at(c.c, c.r, c.from), 'end');
        add(at(c.c, c.r, c.to), 'end');
      }
      for (const q of [0, 90, 180, 270]) {
        const rel = (((q - c.from) % 360) + 360) % 360;
        if (full || rel <= c.to - c.from) add(at(c.c, c.r, q), 'quadrant');
      }
    }
  }
  return [...out.values()];
}

/** The snap point nearest `p`, within `tol`. */
export function nearestSnap(p: Vec2, points: SnapPoint[], tol: number): SnapPoint | null {
  let best: SnapPoint | null = null;
  let d = tol;
  for (const s of points) {
    const e = Math.hypot(s.p[0] - p[0], s.p[1] - p[1]);
    if (e <= d) [best, d] = [s, e];
  }
  return best;
}

/** The circle or arc whose rim or centre is nearest `p`, within `tol`. */
export function nearestCircle(p: Vec2, curves: Curve2[], tol: number): Extract<Curve2, { kind: 'arc' }> | null {
  let best: Extract<Curve2, { kind: 'arc' }> | null = null;
  let d = tol;
  for (const c of curves) {
    if (c.kind !== 'arc') continue;
    const fromCentre = Math.hypot(p[0] - c.c[0], p[1] - c.c[1]);
    const e = Math.min(Math.abs(fromCentre - c.r), fromCentre);
    if (e <= d) [best, d] = [c, e];
  }
  return best;
}

/** The straight line nearest `p`, within `tol`. */
export function nearestLine(p: Vec2, curves: Curve2[], tol: number): Extract<Curve2, { kind: 'line' }> | null {
  let best: Extract<Curve2, { kind: 'line' }> | null = null;
  let d = tol;
  for (const c of curves) {
    if (c.kind !== 'line') continue;
    const [dx, dy] = [c.b[0] - c.a[0], c.b[1] - c.a[1]];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - c.a[0]) * dx + (p[1] - c.a[1]) * dy) / len2));
    const e = Math.hypot(p[0] - (c.a[0] + t * dx), p[1] - (c.a[1] + t * dy));
    if (e <= d) [best, d] = [c, e];
  }
  return best;
}
