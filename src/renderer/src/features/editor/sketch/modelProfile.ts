import type { PlaneName, Sketch } from '@core/solid';
import type { Vec2, Vec3 } from '@core/types';
import { sampleSpline } from '@core/geometry2d/spline';
import { handlesOf } from './sketchGeometry';

export function onSketchPlane(plane: PlaneName, [u, v]: Vec2, offset = 0): Vec3 {
  return plane === 'XY' ? [u, v, offset] : plane === 'XZ' ? [u, offset, v] : [offset, u, v];
}

export function inSketchPlane(plane: PlaneName, [x, y, z]: Vec3): Vec2 {
  return plane === 'XY' ? [x, y] : plane === 'XZ' ? [x, z] : [y, z];
}

/** Display polyline only. The part retains its analytic circle, arcs or cubic spans. */
export function profileRing(profile: Sketch): Vec2[] {
  if (profile.type === 'polygon') return handlesOf(profile);
  if (profile.type === 'spline') return sampleSpline(handlesOf(profile));
  const [cx, cy] = profile.at ?? [0, 0];
  if (profile.type === 'circle') {
    return Array.from({ length: 96 }, (_, i) => {
      const angle = i * Math.PI / 48;
      return [cx + profile.radius * Math.cos(angle), cy + profile.radius * Math.sin(angle)];
    });
  }
  const corners = handlesOf(profile).slice(0, 4);
  if (!profile.radius) return corners;
  const r = profile.radius;
  return corners.flatMap(([x, y], i) => {
    const u = x + (i === 0 || i === 3 ? r : -r), v = y + (i < 2 ? r : -r);
    return Array.from({ length: 13 }, (_, j): Vec2 => {
      const a = Math.PI + (i + j / 12) * Math.PI / 2;
      return [u + r * Math.cos(a), v + r * Math.sin(a)];
    });
  });
}
