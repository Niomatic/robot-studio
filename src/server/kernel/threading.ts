import { parseThread, type Thread } from '@core/drawing/thread';
import type { Feature, HoleFeature } from '@core/solid';
import type { Vec3 } from '@core/types';
import type { Shape3D } from 'replicad';
import type { Replicad } from './occt';
import { faceInfo } from './topology';

const unit = (v: Vec3): Vec3 => v.map((n) => n / Math.hypot(...v)) as Vec3;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
type Cut = (stock: Shape3D, tool: Shape3D) => Shape3D;

/** Stand a cutter drawn along local +Z at the entry point. A proper rotation preserves its handedness. */
export function placeCutter(shape: Shape3D, at: Vec3, direction: Vec3): Shape3D {
  const axis = unit(direction);
  const horizontal = Math.hypot(axis[0], axis[1]);
  const angle = Math.atan2(horizontal, axis[2]) * 180 / Math.PI;
  const hinge: Vec3 = horizontal < 1e-9 ? [1, 0, 0] : [-axis[1] / horizontal, axis[0] / horizontal, 0];
  return (angle ? shape.rotate(angle, [0, 0, 0], hinge) : shape).translate(at);
}

/** The length of the uninterrupted cylindrical wall from the chosen rim inward. */
export function availableRun(r: Replicad, body: Shape3D, at: Vec3, direction: Vec3, diameter: number, hole: boolean, onWall?: (faceId: number) => void): number {
  const axis = unit(direction);
  for (const face of body.faces) {
    if (face.geomType !== 'CYLINDRE') continue;
    const wall = faceInfo(r, face);
    if (wall.hole !== hole || !wall.rims || Math.abs(wall.radius! * 2 - diameter) > 0.002) continue;
    for (const [i, end] of wall.rims.entries()) {
      if (Math.hypot(...sub(at, end)) > 0.003) continue;
      const span = sub(wall.rims[1 - i], end);
      const length = Math.hypot(...span);
      if (dot(span, axis) < (1 - 1e-6) * length || Math.abs(wall.area_mm2 - Math.PI * diameter * length) > Math.max(0.015, 0.0001 * wall.area_mm2)) continue;
      onWall?.(face.hashCode);
      return length;
    }
  }
  throw new Error(`Select the end of an uninterrupted Ø${diameter} mm ${hole ? 'drilled bore' : 'external shaft'} and point its axis into the material.`);
}

/** Single-start RH ISO 68-1 basic profile: H = √3 P/2, crest flat P/8, root flat P/4.
 * This models nominal geometry, with no assumed ISO 965 allowance, tool-tip radius or runout. */
function groove(r: Replicad, thread: Thread, length: number, internal: boolean): Shape3D {
  const { pitch, nominal, tap_drill } = thread;
  if (length / pitch > 128) throw new Error('Modeled helices are limited to 128 turns per feature. Use the drawing representation or shorten the thread.');
  const major = nominal / 2;
  // Extend the tool through the existing wall to avoid coincident faces in the boolean.
  const overlap = 0.02 * pitch;
  const inner = internal ? tap_drill / 2 - overlap : major - 5 * Math.sqrt(3) * pitch / 16;
  const outer = internal ? major : major + overlap;
  const flank = (outer - inner) / Math.sqrt(3);
  const innerHalf = internal ? pitch / 16 + flank : pitch / 8;
  const outerHalf = internal ? pitch / 16 : pitch / 8 + flank;
  const section = r.makePolygon([[inner, 0, -pitch - innerHalf], [outer, 0, -pitch - outerHalf],
    [outer, 0, -pitch + outerHalf], [inner, 0, -pitch + innerHalf]]);
  const wire = section.outerWire();
  const helix = r.makeHelix(pitch, length + 2 * pitch, (inner + outer) / 2, [0, 0, -pitch]);
  const clip = r.makeBox([-outer - 1, -outer - 1, 0], [outer + 1, outer + 1, length]);
  try {
    const sweep = r.genericSweep(wire, helix, { frenet: true });
    try { return sweep.intersect(clip); }
    finally { sweep.delete(); }
  } finally {
    clip.delete(); helix.delete(); wire.delete();
  }
}

function cutGroove(r: Replicad, body: Shape3D, thread: Thread, at: Vec3, axis: Vec3, length: number, internal: boolean, cut?: Cut): Shape3D {
  const cutter = placeCutter(groove(r, thread, length, internal), at, axis);
  try { return cut ? cut(body, cutter) : body.cut(cutter); }
  finally { cutter.delete(); }
}

export function externalThread(r: Replicad, stock: Shape3D, f: Extract<Feature, {op:'externalThread'}>, cut?: Cut, onWall?: (faceId: number) => void): Shape3D {
  const thread = parseThread(f.thread);
  const available = availableRun(r, stock, f.at, f.axis, thread.nominal, false, f.representation === 'modeled' ? undefined : onWall);
  if (f.length > available + 0.001) throw new Error(`The shaft has ${available.toFixed(3)} mm of cylindrical length for this thread.`);
  // A rim at a larger shoulder is a cylindrical end too, but a die cannot feed onto it from that end.
  const axis = unit(f.axis);
  const probe = Math.min(0.05, thread.pitch / 10);
  const start = f.at.map((n, i) => n - axis[i] * 2 * probe) as Vec3;
  const outer = r.makeCylinder(thread.nominal / 2 + probe, probe, start, axis);
  const inner = r.makeCylinder(thread.nominal / 2, probe, start, axis);
  const annulus = outer.cut(inner);
  const obstruction = stock.intersect(annulus);
  try {
    if (r.measureVolume(obstruction) > 1e-7) throw new Error('The adjacent shoulder blocks the die. Select the free end of the shaft.');
  } finally {
    obstruction.delete(); annulus.delete(); inner.delete(); outer.delete();
  }
  return f.representation === 'modeled' ? cutGroove(r, stock, thread, f.at, f.axis, Math.min(f.length, available), false, cut) : stock;
}

export function tapBore(r: Replicad, drilled: Shape3D, f: HoleFeature, profile: Extract<NonNullable<HoleFeature['profile']>, {type:'tapped'}>, cut?: Cut): Shape3D {
  const thread = parseThread(profile.thread);
  const axis = f.axis ?? [0, 0, -1];
  const available = availableRun(r, drilled, f.at, axis, thread.tap_drill, true);
  const length = profile.depth ?? available;
  if (length > available + 0.001) throw new Error(`The bore has ${available.toFixed(3)} mm of usable wall for this tap.`);
  return profile.representation === 'modeled' ? cutGroove(r, drilled, thread, f.at, axis, Math.min(length, available), true, cut) : drilled;
}
