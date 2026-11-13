import type { Feature } from './solid';
import type { ModuleDef, Primitive, Vec2 } from './types';

/**
 * Every module as a real solid. Parts designed here already are one (a feature list);
 * catalog parts are drawn from simple shapes, and this turns those shapes into the same
 * kind of feature list — so the kernel can test any part against any other.
 */

/** The shape of one primitive, centred on the origin with its axis along +Z. Null when it has no volume. */
function shapeFeatures(p: Primitive): Feature[] | null {
  const s = p.shape;
  switch (s.type) {
    case 'box':
      return s.size.every((n) => n > 0) ? [{ op: 'box', size: s.size }] : null;
    case 'cylinder': {
      const top = s.radiusTop ?? s.radius;
      if (s.height <= 0 || (s.radius <= 0 && top <= 0)) return null;
      if (top === s.radius) return [{ op: 'cylinder', radius: s.radius, height: s.height, base: [0, 0, -s.height / 2] }];
      // A taper: the half profile turned about Z. A zero radius leaves a point on the axis, not an edge.
      const half = s.height / 2;
      const profile: Vec2[] = [[0, -half], ...(s.radius > 0 ? [[s.radius, -half] as Vec2] : []), ...(top > 0 ? [[top, half] as Vec2] : []), [0, half]];
      return [{ op: 'revolve', sketch: { type: 'polygon', points: profile } }];
    }
    case 'tube': {
      if (s.height <= 0 || s.outerRadius <= 0) return null;
      const base: [number, number, number] = [0, 0, -s.height / 2];
      const outer: Feature = { op: 'cylinder', radius: s.outerRadius, height: s.height, base };
      return s.innerRadius > 0 && s.innerRadius < s.outerRadius ? [outer, { op: 'cylinder', radius: s.innerRadius, height: s.height, base, mode: 'cut' }] : [outer];
    }
    case 'sphere':
      return s.radius > 0 ? [{ op: 'sphere', radius: s.radius }] : null;
    case 'extrude': {
      if (s.height === 0 || s.points.length < 3) return null;
      const offset = -Math.abs(s.height) / 2;
      const height = Math.abs(s.height);
      return [
        { op: 'extrude', sketch: { type: 'polygon', points: s.points }, height, offset },
        ...(s.circles ?? []).filter((c) => c[2] > 0).map((c): Feature => ({ op: 'hole', diameter: c[2] * 2, at: [c[0], c[1], 0] })),
        ...(s.holes ?? []).filter((h) => h.length >= 3).map((h): Feature => ({ op: 'extrude', sketch: { type: 'polygon', points: h }, height, offset, mode: 'cut' })),
      ];
    }
  }
}

/** One primitive as a sub-body: built at the origin, turned (Euler XYZ = about Z, then Y, then X), then moved into place. */
function primitiveBody(p: Primitive): Feature | null {
  const shape = shapeFeatures(p);
  if (!shape) return null;
  const [rx, ry, rz] = p.rotation ?? [0, 0, 0];
  const placed: Feature[] = [...shape];
  if (rz) placed.push({ op: 'rotate', angle: rz, axis: [0, 0, 1] });
  if (ry) placed.push({ op: 'rotate', angle: ry, axis: [0, 1, 0] });
  if (rx) placed.push({ op: 'rotate', angle: rx, axis: [1, 0, 0] });
  if (p.position?.some((n) => n !== 0)) placed.push({ op: 'translate', by: p.position });
  return { op: 'body', features: placed };
}

/** The feature list of a module's real shape: its solid when it has one, its simple shapes otherwise. */
export function moduleFeatures(def: ModuleDef): Feature[] {
  if (def.solid) return def.solid.features;
  return def.geometry.primitives.map(primitiveBody).filter((f): f is Feature => f !== null);
}
