import type { FaceInfo } from './solid';
import type { MechPort, Vec3 } from './types';

/** A face of a solid as a mounting point, and how to say what the face is. */

const round = (n: number): number => Math.round(n * 1000) / 1000 || 0;

/** How long a cylindrical face is along its axis, from its area. */
export const cylinderLength = (face: FaceInfo): number => (face.radius ? round(face.area_mm2 / (2 * Math.PI * face.radius)) : 0);

const AXIS_NAMES: [Vec3, string][] = [
  [[0, 0, 1], 'up (+Z)'],
  [[0, 0, -1], 'down (−Z)'],
  [[1, 0, 0], '+X'],
  [[-1, 0, 0], '−X'],
  [[0, 1, 0], '+Y'],
  [[0, -1, 0], '−Y'],
];

/** A direction in words when it lies along an axis of the part; otherwise its numbers. */
export function directionName(axis: Vec3): string {
  const named = AXIS_NAMES.find(([v]) => Math.abs(v[0] - axis[0]) + Math.abs(v[1] - axis[1]) + Math.abs(v[2] - axis[2]) < 0.01);
  return named ? named[1] : axis.map((n) => round(n)).join(', ');
}

/** What a face is, in a line: "Flat face · 2350 mm² · facing up (+Z)", "Hole Ø8 · 10 mm deep". */
export function describeFace(face: FaceInfo): string {
  if (face.kind === 'plane') return `Flat face · ${Math.round(face.area_mm2)} mm² · facing ${directionName(face.axis)}`;
  if (face.kind === 'cylinder') return face.hole ? `Hole Ø${round(face.radius! * 2)} · ${cylinderLength(face)} mm deep` : `Round surface Ø${round(face.radius! * 2)} · ${cylinderLength(face)} mm long`;
  return `Curved face · ${Math.round(face.area_mm2)} mm²`;
}

/**
 * The mounting point a face offers: a flat face is a `face` port in its middle, pointing
 * out of the part; a hole is a `hole` port at the end of the hole its axis points to; a
 * round surface is a `shaft` port in the middle of its axis. Null for other faces.
 */
export function portFromFace(face: FaceInfo, existing: Pick<MechPort, 'id'>[]): MechPort | null {
  const kind = face.kind === 'plane' ? 'face' : face.kind === 'cylinder' ? (face.hole ? 'hole' : 'shaft') : null;
  if (!kind) return null;
  let n = 1;
  while (existing.some((p) => p.id === `${kind}${n}`)) n++;
  const port: MechPort = { id: `${kind}${n}`, kind, position: face.center, axis: face.axis };
  if (face.kind !== 'cylinder') return port;
  const length = cylinderLength(face);
  const end: Vec3 = [round(face.center[0] + (face.axis[0] * length) / 2), round(face.center[1] + (face.axis[1] * length) / 2), round(face.center[2] + (face.axis[2] * length) / 2)];
  return { ...port, position: face.hole ? end : face.center, diameter: round(face.radius! * 2), length };
}
