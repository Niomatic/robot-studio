import type { FeatureRef, FeatureTolerance, MakingStep, Vec3 } from '../types';
import type { CylinderFace } from './types';

/**
 * Holes and round bosses as a drawing names them. The kernel gives cylindrical faces;
 * a bore is what those add up to on one axis: the faces of one diameter that together go
 * all the way round. A fillet never does, so it is not one.
 */

export interface Bore {
  kind: 'hole' | 'shaft';
  diameter: number;
  /** The direction of its axis, and its middle on that axis, in the part's own frame. */
  axis: Vec3;
  center: Vec3;
  length: number;
  /** A hole open at both ends. */
  through: boolean;
}

const round = (n: number): number => Math.round(n * 1000) / 1000 || 0;
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (p: Vec3, axis: Vec3, t: number): Vec3 => [round(p[0] + axis[0] * t), round(p[1] + axis[1] * t), round(p[2] + axis[2] * t)];
const TOUCH = 1e-3;
/**
 * How much of the turn the faces of a stretch have to cover. A hole that another hole crosses
 * has lost some of its wall and is still a hole; a slot's round end or a fillet has half a
 * turn at most. A boss has to go all the way round: the round end of an arm is not one.
 */
const ROUND = { hole: 0.7, shaft: 0.98 };

interface Piece {
  lo: number;
  hi: number;
  sweep: number;
  closedLo: boolean;
  closedHi: boolean;
}

export function boresOf(cylinders: CylinderFace[]): Bore[] {
  // Faces on one line, of one radius and one kind, belong together; the axis is turned to point one agreed way.
  const lines = new Map<string, { axis: Vec3; foot: Vec3; radius: number; hole: boolean; pieces: Piece[] }>();
  for (const c of cylinders) {
    const flip = (c.axis.find((n) => Math.abs(n) > 1e-6) ?? 1) < 0;
    const axis = (flip ? c.axis.map((n) => -n || 0) : c.axis) as Vec3;
    const at = dot(c.center, axis);
    const foot = along(c.center, axis, -at);
    const key = [c.hole, round(c.radius), ...axis.map(round), ...foot.map((n) => Math.round(n * 100))].join('|');
    const line = lines.get(key) ?? { axis, foot, radius: c.radius, hole: c.hole, pieces: [] };
    const [from, to, closed] = flip ? [-c.to, -c.from, [c.closed?.[1], c.closed?.[0]]] : [c.from, c.to, c.closed ?? []];
    line.pieces.push({ lo: at + from, hi: at + to, sweep: c.sweep, closedLo: !!closed[0], closedHi: !!closed[1] });
    lines.set(key, line);
  }
  const out: Bore[] = [];
  for (const line of lines.values()) {
    const closedAt = (t: number, end: 'lo' | 'hi') => line.pieces.some((p) => Math.abs(p[end] - t) < TOUCH && (end === 'lo' ? p.closedLo : p.closedHi));
    const add = ([lo, hi]: [number, number]) =>
      out.push({ kind: line.hole ? 'hole' : 'shaft', diameter: round(line.radius * 2), axis: line.axis, center: along(line.foot, line.axis, (lo + hi) / 2), length: round(hi - lo), through: line.hole && !closedAt(lo, 'lo') && !closedAt(hi, 'hi') });
    // Between two neighbouring ends of pieces the cover is constant: a stretch counts when its pieces go all the way round.
    const stops = [...new Set(line.pieces.flatMap((p) => [round(p.lo), round(p.hi)]))].sort((a, b) => a - b);
    const runs: [number, number][] = [];
    let open = false;
    for (let i = 0; i + 1 < stops.length; i++) {
      const cover = line.pieces.filter((p) => p.lo <= stops[i] + TOUCH && p.hi >= stops[i + 1] - TOUCH).reduce((sum, p) => sum + p.sweep, 0);
      if (cover < ROUND[line.hole ? 'hole' : 'shaft']) open = false;
      else if (open) runs[runs.length - 1][1] = stops[i + 1];
      else {
        runs.push([stops[i], stops[i + 1]]);
        open = true;
      }
    }
    // One drill makes every stretch of a hole on one line: where it only crosses empty space (a slot, the gap between two walls) it is still one hole.
    const oneHole = line.hole && runs.length > 1 && runs.every(([lo, hi], i) => (i === 0 || !closedAt(lo, 'lo')) && (i === runs.length - 1 || !closedAt(hi, 'hi')));
    for (const run of oneHole ? [[runs[0][0], runs[runs.length - 1][1]] as [number, number]] : runs) add(run);
  }
  return out;
}

/** How far a point is from the axis of a bore. */
function offAxis(bore: Bore, p: Vec3): number {
  const d: Vec3 = [p[0] - bore.center[0], p[1] - bore.center[1], p[2] - bore.center[2]];
  const t = dot(d, bore.axis);
  return Math.hypot(d[0] - bore.axis[0] * t, d[1] - bore.axis[1] * t, d[2] - bore.axis[2] * t);
}

/** How near its axis a tolerance's `near` point has to be to mean this bore. */
const NEAR_MM = 0.05;

const matches = (t: FeatureRef, bore: Bore): boolean => t.feature === bore.kind && Math.abs(t.diameter - bore.diameter) < 1e-3 && (!t.near || offAxis(bore, t.near) < NEAR_MM);

/** The tolerance a bore carries: the one that names it by a point on its axis before the one for its whole diameter. */
export const toleranceOf = (bore: Bore, tolerances: FeatureTolerance[]): FeatureTolerance | undefined =>
  tolerances.find((t) => t.near && matches(t, bore)) ?? tolerances.find((t) => !t.near && matches(t, bore));

/** Tolerances — or any other references to round features — that found no bore to apply to: the part changed, or the diameter or the point is off. */
export const unmatched = <T extends FeatureRef>(bores: Bore[], refs: T[]): T[] => refs.filter((t) => !bores.some((b) => matches(t, b)));

/** The step of a route that works on a bore: the last one that names it, by its place in the route; -1 when none does (it is made with the part's shape). */
export const stepOn = (bore: Bore, steps: MakingStep[]): number => steps.findLastIndex((s) => s.on?.some((r) => matches(r, bore)));

/** A feature tolerance in a line, for messages: "hole Ø8 H7 near [0, 0, -40]". */
export const describeTolerance = (t: FeatureTolerance): string => `${t.feature} Ø${t.diameter}${t.fit ? ` ${t.fit}` : ''}${t.thread ? ` ${t.thread}` : ''}${t.near ? ` near [${t.near.join(', ')}]` : ''}`;
