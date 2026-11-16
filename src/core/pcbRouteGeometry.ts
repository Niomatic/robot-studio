import type { PcbCopperLayer } from './pcbConfiguration';
import type { Vec2 } from './types';

export type PcbRouteMode = 'free' | 'orthogonal' | '45';
export interface PcbRouteStretch { layer: PcbCopperLayer; points: Vec2[] }

const samePoint = (a: Vec2, b: Vec2) => a[0] === b[0] && a[1] === b[1];

/** Remove redundant vertices without rounding endpoints or erasing a deliberate reversal. */
export function simplifyRoutePoints(points: readonly Vec2[]): Vec2[] {
  const result: Vec2[] = [];
  for (const point of points) {
    if (result.length && samePoint(result[result.length - 1], point)) continue;
    result.push([point[0], point[1]]);
    while (result.length >= 3) {
      const [a, b, c] = result.slice(-3);
      const x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = c[0] - b[0], y2 = c[1] - b[1];
      const cross = x1 * y2 - y1 * x2;
      // Only absorb floating-point arithmetic noise, not a small intentional bend.
      const tolerance = 16 * Number.EPSILON * (Math.abs(x1 * y2) + Math.abs(y1 * x2));
      if (Math.abs(cross) > tolerance || x1 * x2 + y1 * y2 <= 0) break;
      result.splice(result.length - 2, 1);
    }
  }
  return result;
}

/** Interaction geometry only: the caller snaps the cursor, and pad endpoints stay exact. */
export function routeLeg(from: Vec2, to: Vec2, mode: PcbRouteMode, alternate = false): Vec2[] {
  if (mode === 'free') return simplifyRoutePoints([from, to]);
  let corner: Vec2;
  if (mode === 'orthogonal') corner = alternate ? [from[0], to[1]] : [to[0], from[1]];
  else {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    if (Math.abs(dx) === Math.abs(dy)) return simplifyRoutePoints([from, to]);
    if (Math.abs(dx) >= Math.abs(dy)) {
      const x = Math.sign(dx) * Math.abs(dy);
      corner = alternate ? [to[0] - x, from[1]] : [from[0] + x, to[1]];
    } else {
      const y = Math.sign(dy) * Math.abs(dx);
      corner = alternate ? [from[0], to[1] - y] : [to[0], from[1] + y];
    }
  }
  return simplifyRoutePoints([from, corner, to]);
}

