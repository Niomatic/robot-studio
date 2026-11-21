import { DEG2RAD, v3 } from '@core/math';
import { sampleSpline } from '@core/geometry2d/spline';
import type { Feature, Sketch } from '@core/solid';
import type { Vec2, Vec3 } from '@core/types';
import { featureAtPath, outlineSource } from '../historyOutline';

// Mesh hit positions are float32. Include a small margin when a click lands on a source boundary.
const EPS = 1e-5;
const splineRings = new WeakMap<Vec2[], Vec2[]>();
const between = (n: number, a: number, b: number) => n >= Math.min(a, b) - EPS && n <= Math.max(a, b) + EPS;

function insideSketch(sketch: Sketch, u: number, v: number) {
  const x = u - (sketch.at?.[0] ?? 0), y = v - (sketch.at?.[1] ?? 0);
  if (sketch.type === 'circle') return Math.hypot(x, y) <= sketch.radius + EPS;
  if (sketch.type === 'rect') {
    const radius = sketch.radius ?? 0;
    const dx = Math.max(0, Math.abs(x) - sketch.width / 2 + radius);
    const dy = Math.max(0, Math.abs(y) - sketch.height / 2 + radius);
    return Math.hypot(dx, dy) <= radius + EPS;
  }
  let ring = sketch.points;
  if (sketch.type === 'spline') {
    let sampled = splineRings.get(ring);
    if (!sampled) { sampled = sampleSpline(ring, .005); splineRings.set(ring, sampled); }
    ring = sampled;
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    if (between(x, ax, bx) && between(y, ay, by) && Math.abs(dx * (y - ay) - dy * (x - ax)) <= EPS * Math.hypot(dx, dy)) return true;
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * dx / dy) inside = !inside;
  }
  return inside;
}

/** A finite source footprint can disambiguate an OCCT face shared by several original operations. */
function coversPoint(features: Feature[], path: number[], point: Vec3): boolean | undefined {
  const source = outlineSource(features, path);
  if (!source || source.faceOwner !== null) return undefined;
  const p = v3(point);
  // The source is local geometry followed by its nested and enclosing placements in build order.
  for (let i = source.steps.length - 1; i > 0; i--) {
    const f = source.steps[i];
    if (f.op === 'translate') p.sub(v3(f.by));
    if (f.op === 'rotate') {
      const pivot = v3(f.about ?? [0, 0, 0]);
      p.sub(pivot).applyAxisAngle(v3(f.axis ?? [0, 0, 1]).normalize(), -f.angle * DEG2RAD).add(pivot);
    }
  }
  const f = source.steps[0];
  switch (f.op) {
    case 'box':
      p.sub(v3(f.center ?? [0, 0, 0]));
      return p.toArray().every((n, i) => Math.abs(n) <= f.size[i] / 2 + EPS);
    case 'sphere':
      return p.distanceTo(v3(f.center ?? [0, 0, 0])) <= f.radius + EPS;
    case 'cylinder': {
      const axis = v3(f.axis ?? [0, 0, 1]).normalize();
      p.sub(v3(f.base ?? [0, 0, 0]));
      const height = p.dot(axis);
      return between(height, 0, f.height) && p.addScaledVector(axis, -height).length() <= f.radius + EPS;
    }
    case 'extrude': {
      const offset = f.offset ?? 0;
      const height = f.plane === 'YZ' ? p.x : f.plane === 'XZ' ? p.y : p.z;
      const uv: Vec2 = [f.plane === 'YZ' ? p.y : p.x, (f.plane ?? 'XY') === 'XY' ? p.y : p.z];
      return between(height, offset, offset + f.height) && insideSketch(f.sketch, ...uv);
    }
  }
}

export function sharedFaceTarget(features: Feature[], owners: number[][], point: Vec3): number[] | undefined {
  const primary = owners[0];
  if (owners.length < 2) return primary;
  for (const path of owners) {
    const f = featureAtPath(features, path);
    if (f?.op === 'translate' || f?.op === 'rotate' || f?.op === 'externalThread' && f.representation !== 'modeled') continue;
    const covered = coversPoint(features, path, point);
    if (covered) return path;
    // Without the source footprint the original ordering is the only defensible preference.
    if (covered === undefined) break;
  }
  return primary;
}
