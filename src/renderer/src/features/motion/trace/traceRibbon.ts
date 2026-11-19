import type { Vec3 } from '@core/types';

/**
 * A trail as it is drawn (brief 199), pure: a ribbon along a run of points, facing the eye, its
 * head full width and fully lit, thinning and fading to nothing at its tail — as a streak of
 * light that dies away behind what draws it.
 */

/** How the light dies away along the trail: 0 at the tail, 1 at the head. */
export const fade = (u: number): number => Math.pow(Math.min(Math.max(u, 0), 1), 1.15);

/**
 * Writes the ribbon through `points` (tail first, head last) into `positions` (2 vertices a point, xyz) and `colors`
 * (rgba): `width` mm across at the head, `rgb` 0 … 1, `alpha` at the head. `eye` is where it is seen from. Returns how many
 * points were written.
 */
export function writeRibbon(points: readonly Vec3[], eye: Vec3, width: number, rgb: readonly number[], alpha: number, positions: Float32Array, colors: Float32Array): number {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n - 1, i + 1)]];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]];
    // Across the trail and across the line of sight: the ribbon is seen face on from wherever it is looked at.
    let s = [t[1] * v[2] - t[2] * v[1], t[2] * v[0] - t[0] * v[2], t[0] * v[1] - t[1] * v[0]];
    const len = Math.hypot(s[0], s[1], s[2]);
    s = len > 1e-9 ? s.map((x) => x / len) : [0, 0, 0];
    const u = n > 1 ? i / (n - 1) : 1;
    const half = (width / 2) * (0.2 + 0.8 * u);
    const lit = fade(u) * alpha;
    for (let side = 0; side < 2; side++) {
      const k = (i * 2 + side) * 3;
      const sign = side ? -half : half;
      positions[k] = p[0] + s[0] * sign;
      positions[k + 1] = p[1] + s[1] * sign;
      positions[k + 2] = p[2] + s[2] * sign;
      const c = (i * 2 + side) * 4;
      colors[c] = rgb[0];
      colors[c + 1] = rgb[1];
      colors[c + 2] = rgb[2];
      colors[c + 3] = lit;
    }
  }
  return n;
}

/** The triangles of a ribbon of `n` points: two between each point and the next. */
export function ribbonIndex(n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3];
    out.push(a, b, c, b, d, c);
  }
  return out;
}
