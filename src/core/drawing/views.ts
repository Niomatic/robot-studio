import type { Topology } from '../solid';
import type { Bounds, FeatureTolerance, Projection, Vec3 } from '../types';
import type { ViewRequest } from './types';

/**
 * Which views a drawing shows, and from where. The main view looks along the thinnest
 * side of the part (a plate is drawn face on); the views around it follow from it by the
 * project's projection method; a section is cut through the hole that matters most.
 */

/** The main view: `u` to the right on paper, `v` up, `w` toward the viewer. Always along the part's own axes. */
export interface Frame {
  u: Vec3;
  v: Vec3;
  w: Vec3;
}

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const neg = (a: Vec3): Vec3 => [-a[0] || 0, -a[1] || 0, -a[2] || 0];

/** The extent of the bounds along a direction that lies along an axis: [from, to]. */
export function extent(bounds: Bounds, along: Vec3): [number, number] {
  const [a, b] = [dot(bounds.min, along), dot(bounds.max, along)];
  return [Math.min(a, b), Math.max(a, b)];
}

/** Looking along X (from the right), along Y (from the front) and along Z (from above). */
const FRAMES: Frame[] = [
  { u: [0, 1, 0], v: [0, 0, 1], w: [1, 0, 0] },
  { u: [1, 0, 0], v: [0, 0, 1], w: [0, -1, 0] },
  { u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1] },
];

/**
 * The main view looks along the axis most of the part's holes run along, so that it shows
 * them as circles; among equals — and for a part without holes, or when no topology is
 * given — along the thinnest side, Z before Y before X.
 */
export function mainFrame(bounds: Bounds, topology?: Topology): Frame {
  const size = bounds.max.map((n, i) => n - bounds.min[i]);
  const holes = topology ? roundHoles(topology) : [];
  const along = [0, 1, 2].map((k) => holes.filter((h) => Math.abs(h.axis[k]) > 0.999).length);
  const better = (k: number, than: number) => along[k] > along[than] || (along[k] === along[than] && size[k] < size[than]);
  return FRAMES[[1, 0].reduce((best, k) => (better(k, best) ? k : best), 2)];
}

/** The holes that go all the way round, read from the topology alone: a cylinder with a full circle of its radius on its axis. */
function roundHoles(topology: Topology): { center: Vec3; axis: Vec3; radius: number }[] {
  const rims = topology.edges.filter((e) => e.kind === 'circle' && e.center && e.radius && Math.abs(e.length_mm - 2 * Math.PI * e.radius) < 1e-2 * e.radius);
  return topology.faces.flatMap((f) => {
    if (f.kind !== 'cylinder' || !f.hole || !f.radius) return [];
    const onAxis = rims.some((e) => {
      const d: Vec3 = [e.center![0] - f.center[0], e.center![1] - f.center[1], e.center![2] - f.center[2]];
      const along = dot(d, f.axis);
      return Math.abs(e.radius! - f.radius!) < 1e-3 && Math.hypot(d[0] - f.axis[0] * along, d[1] - f.axis[1] * along, d[2] - f.axis[2] * along) < 1e-2;
    });
    return onAxis ? [{ center: f.center, axis: f.axis, radius: f.radius }] : [];
  });
}

/**
 * Where the section is cut: the plane square to `v` through the axis of a hole — one that
 * carries a tolerance of its own before any other, the widest among equals — or through
 * the middle of the part when no hole lies that way.
 */
export function sectionAt(frame: Frame, bounds: Bounds, topology: Topology, tolerances: FeatureTolerance[] = []): number {
  const toleranced = (radius: number) => tolerances.some((t) => t.feature === 'hole' && Math.abs(t.diameter - radius * 2) < 1e-3);
  const [lo, hi] = extent(bounds, frame.v);
  const holes = roundHoles(topology)
    .filter((h) => Math.abs(dot(h.axis, frame.v)) < 1e-6)
    .map((h) => ({ ...h, at: dot(h.center, frame.v) }))
    // A plane that only grazes the part cuts nothing.
    .filter((h) => h.at > lo + 1e-3 && h.at < hi - 1e-3)
    .sort((a, b) => Number(toleranced(b.radius)) - Number(toleranced(a.radius)) || b.radius - a.radius);
  return holes.length ? holes[0].at : (lo + hi) / 2;
}

/** The isometric view never turns with the main view: the part as it stands, Z up, seen from the front right. */
const ISO: Pick<ViewRequest, 'out' | 'right'> = { out: [1, -1, 1], right: [1, 1, 0] };

export type ViewId = 'main' | 'plan' | 'side' | 'section' | 'iso';

/**
 * The views of a sheet. `plan` is the part seen from above the main view and `section`
 * the same view cut at `cutAt`; `side` is the view drawn to the right of the main view —
 * seen from the left in first-angle projection, from the right in third-angle.
 */
export function viewRequests(frame: Frame, projection: Projection, cutAt: number): (ViewRequest & { id: ViewId })[] {
  const { u, v, w } = frame;
  return [
    { id: 'main', out: w, right: u, hidden: true },
    { id: 'plan', out: v, right: u, hidden: true },
    projection === 'first' ? { id: 'side', out: neg(u), right: w, hidden: true } : { id: 'side', out: u, right: neg(w), hidden: true },
    { id: 'section', out: v, right: u, hidden: false, cutAt },
    { id: 'iso', ...ISO, hidden: false },
  ];
}
