import { Matrix4, Vector3 } from 'three';
import { decomposePose } from '../../math';
import type { Feature } from '../../solid';
import type { MechPort, Vec2, Vec3 } from '../../types';
import type { LegSpec } from './dims';

/** Small helpers for writing the sample: frames (where things sit) and features (what they are made of). */

// ───────────── frames ─────────────

/** A frame from its three axes and its origin, all given in the parent frame. */
export function frame(x: Vec3, y: Vec3, z: Vec3, origin: Vec3): Matrix4 {
  return new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)).setPosition(...origin);
}

export const at = (origin: Vec3): Matrix4 => new Matrix4().makeTranslation(...origin);

/** The leg frame in the robot frame. */
export function legFrame(leg: LegSpec): Matrix4 {
  return new Matrix4().makeRotationZ((leg.dir * Math.PI) / 180).setPosition(leg.at[0], leg.at[1], 0);
}

export const poseOf = (m: Matrix4): { position: Vec3; rotation: Vec3 } => decomposePose(m);

/** A point of a frame, in the parent of that frame. */
export const pointIn = (m: Matrix4, p: Vec3): Vec3 => {
  const v = new Vector3(...p).applyMatrix4(m);
  return [v.x, v.y, v.z];
};

// ───────────── features ─────────────

type Range = readonly [number, number];

/** A box given by its extent on each axis. */
export const block = (x: Range, y: Range, z: Range, mode?: 'cut'): Feature => ({
  op: 'box',
  size: [x[1] - x[0], y[1] - y[0], z[1] - z[0]],
  center: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2],
  ...(mode ? { mode } : {}),
});

/** A disc or post along Z, from z[0] to z[1]. */
export const roundZ = (radius: number, xy: Vec2, z: Range): Feature => ({ op: 'cylinder', radius, height: z[1] - z[0], base: [xy[0], xy[1], z[0]] });

/** A disc or post along Y, from y[0] to y[1], centred on (x, z). */
export const roundY = (radius: number, xz: Vec2, y: Range): Feature => ({ op: 'cylinder', radius, height: y[1] - y[0], base: [xz[0], y[0], xz[1]], axis: [0, 1, 0] });

/** A round hole drilled from `from`, `depth` deep along `axis`. */
export const drill = (diameter: number, from: Vec3, axis: Vec3, depth: number): Feature => ({ op: 'hole', diameter, at: from, axis, depth });

/** A straight bar in the XZ plane between two points, `width` wide, spanning `y`. */
export function barXZ(a: Vec2, b: Vec2, width: number, y: Range): Feature {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // Turning about +Y by a positive angle swings +X toward −Z, hence the sign.
  const angle = (-Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return {
    op: 'body',
    features: [block([0, length], y, [-width / 2, width / 2]), { op: 'rotate', angle, axis: [0, 1, 0] }, { op: 'translate', by: [a[0], 0, a[1]] }],
  };
}

/** A hexagonal pocket for a captive nut, cut along +Y from y[0] to y[1]; two corners point along X, like a nut laid in it. */
export function nutPocket(acrossFlats: number, xz: Vec2, y: Range): Feature {
  const r = acrossFlats / 2 / Math.cos(Math.PI / 6);
  const points = Array.from({ length: 6 }, (_, i): Vec2 => [xz[0] + r * Math.cos((i * Math.PI) / 3), xz[1] + r * Math.sin((i * Math.PI) / 3)]);
  return { op: 'extrude', sketch: { type: 'polygon', points }, plane: 'XZ', offset: y[0], height: y[1] - y[0], mode: 'cut' };
}

/** A convex outline (counter-clockwise) moved inwards by `by` on every side. */
export function inset(points: Vec2[], by: number): Vec2[] {
  const n = points.length;
  // Every side moved in along its left normal; a corner is where two neighbours then meet.
  const side = (i: number) => {
    const a = points[i], b = points[(i + 1) % n];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { p: [a[0] - ((b[1] - a[1]) / length) * by, a[1] + ((b[0] - a[0]) / length) * by], d: [b[0] - a[0], b[1] - a[1]] };
  };
  return points.map((_, i): Vec2 => {
    const u = side((i - 1 + n) % n), v = side(i);
    const s = ((v.p[0] - u.p[0]) * v.d[1] - (v.p[1] - u.p[1]) * v.d[0]) / (u.d[0] * v.d[1] - u.d[1] * v.d[0]);
    return [Math.round((u.p[0] + s * u.d[0]) * 1000) / 1000, Math.round((u.p[1] + s * u.d[1]) * 1000) / 1000];
  });
}

// ───────────── ports ─────────────

/** Where a screw goes in: its head seats at `position` and the thread runs against `outward`. */
export const screwSeat = (id: string, position: Vec3, outward: Vec3): MechPort => ({ id, kind: 'hole', position, axis: outward, diameter: 3 });

export const facePort = (id: string, position: Vec3, outward: Vec3, note?: string): MechPort => ({ id, kind: 'face', position, axis: outward, ...(note ? { note } : {}) });
