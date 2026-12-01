import { Matrix4, Vector3 } from 'three';
import { geometryBounds } from './geometry';
import { DEG2RAD, RAD2DEG, poseMatrix, quatFromEulerDeg, v3 } from './math';
import type { Bounds, Joint, ModuleDef, PartInstance, Vec3 } from './types';

/**
 * Where along a joint's travel a part it moves can reach a part it leaves, judged by their boxes in the joint's own
 * frame (z along the axis). A slide shifts a moving box along z. A turn spins it about z, which keeps its height and its
 * distance from the axis and only changes its bearing. Testing a travel at fixed steps can step right over a thin part
 * that crosses a thin part; these windows say where to look between the steps.
 */

export interface SweptPart {
  def: ModuleDef;
  pose: Pick<PartInstance, 'position' | 'rotation'>;
}

/** A stretch of joint values; [from, to]. */
export type Window = [number, number];

/** World → a frame with its origin on the axis and z along it; x is the world axis least along it, made square to it. */
function frameOf(origin: Vec3, axis: Vec3): Matrix4 {
  const z = v3(axis).normalize();
  const ref = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].reduce((a, b) => (Math.abs(b.dot(z)) < Math.abs(a.dot(z)) ? b : a));
  const x = ref.addScaledVector(z, -ref.dot(z)).normalize();
  return new Matrix4().makeBasis(x, z.clone().cross(x), z).transpose().multiply(new Matrix4().makeTranslation(-origin[0], -origin[1], -origin[2]));
}

const boxIn = (frame: Matrix4, p: SweptPart): Bounds => geometryBounds(p.def.geometry, frame.clone().multiply(poseMatrix(p.pose.position, p.pose.rotation)));

/** A part's box about a turning axis, in a frame turned to the part's own x so that a link along its x gets a tight box. */
export interface Polar {
  box: Bounds;
  /** Degrees the box's frame is turned from the joint's. */
  turn: number;
  /** Nearest and farthest the box comes to the axis. */
  r0: number;
  r1: number;
}

function polar(frame: Matrix4, p: SweptPart): Polar {
  const q = quatFromEulerDeg(p.pose.rotation);
  let x = new Vector3(1, 0, 0).applyQuaternion(q).transformDirection(frame);
  if (Math.hypot(x.x, x.y) < 0.1) x = new Vector3(0, 1, 0).applyQuaternion(q).transformDirection(frame);
  const turn = Math.atan2(x.y, x.x);
  const box = boxIn(new Matrix4().makeRotationZ(-turn).multiply(frame), p);
  const [[x0, y0], [x1, y1]] = [box.min, box.max];
  const r0 = Math.hypot(Math.max(x0, 0, -x1), Math.max(y0, 0, -y1));
  const r1 = Math.hypot(Math.max(-x0, x1), Math.max(-y0, y1));
  return { box, turn: turn * RAD2DEG, r0, r1 };
}

/**
 * The bearings (degrees, in the joint's frame) at which a part's box has points between r0 and r1 from the axis; null
 * when it has them all round. They change only at the box's corners and where the two circles cross its edges, so the
 * arcs between those are tested once each, at their middle.
 */
export function bearings(p: Polar, r0: number, r1: number): Window[] | null {
  const [[x0, y0], [x1, y1]] = [p.box.min, p.box.max];
  const at: number[] = [x0, x1].flatMap((x) => [Math.atan2(y0, x), Math.atan2(y1, x)]);
  for (const r of [r0, r1]) {
    for (const x of [x0, x1]) if (Math.abs(x) <= r) for (const y of [1, -1].map((s) => s * Math.sqrt(r * r - x * x))) if (y >= y0 && y <= y1) at.push(Math.atan2(y, x));
    for (const y of [y0, y1]) if (Math.abs(y) <= r) for (const x of [1, -1].map((s) => s * Math.sqrt(r * r - y * y))) if (x >= x0 && x <= x1) at.push(Math.atan2(y, x));
  }
  const reaches = (angle: number): boolean => {
    let [near, far] = [0, Infinity];
    for (const [d, lo, hi] of [[Math.cos(angle), x0, x1], [Math.sin(angle), y0, y1]]) {
      if (Math.abs(d) < 1e-12) {
        if (lo > 0 || hi < 0) return false;
        continue;
      }
      const [a, b] = lo / d < hi / d ? [lo / d, hi / d] : [hi / d, lo / d];
      [near, far] = [Math.max(near, a), Math.min(far, b)];
    }
    return near <= far && near <= r1 && far >= r0;
  };
  const sorted = [...new Set(at.map((a) => (a * RAD2DEG + 360) % 360))].sort((a, b) => a - b);
  const arcs: Window[] = [];
  sorted.forEach((from, i) => {
    const to = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 360;
    if (!reaches(((from + to) / 2) * DEG2RAD)) return;
    if (arcs.length && arcs[arcs.length - 1][1] === from) arcs[arcs.length - 1][1] = to;
    else arcs.push([from, to]);
  });
  if (arcs.length > 1 && arcs[arcs.length - 1][1] === arcs[0][0] + 360) arcs[0] = [arcs.pop()![0] - 360, arcs[0][1]];
  if (arcs.length === 1 && arcs[0][1] - arcs[0][0] >= 360) return null;
  return arcs.map(([from, to]) => [from + p.turn, to + p.turn]);
}

const apart = (a: Bounds, b: Bounds, axis: number) => a.max[axis] < b.min[axis] || b.max[axis] < a.min[axis];

/**
 * For each moving part and each part left standing whose boxes can meet as the joint moves, the stretch of joint values
 * in which they do — within lo … hi, turns repeated every 360°. Pairs that can meet at every bearing are left out: a
 * stepped test already goes all the way round them.
 */
export function meetingWindows(joint: Joint, axis: { position: Vec3; axis: Vec3 }, moving: SweptPart[], fixed: SweptPart[], lo: number, hi: number): Window[] {
  const frame = frameOf(axis.position, axis.axis);
  const out: Window[] = [];
  if (joint.type === 'prismatic') {
    const still = fixed.map((p) => boxIn(frame, p));
    for (const m of moving.map((p) => boxIn(frame, p))) {
      for (const f of still) if (!apart(m, f, 0) && !apart(m, f, 1)) out.push([joint.value + f.min[2] - m.max[2], joint.value + f.max[2] - m.min[2]]);
    }
    return out;
  }
  const still = fixed.map((p) => polar(frame, p));
  for (const m of moving.map((p) => polar(frame, p))) {
    for (const f of still) {
      const [r0, r1] = [Math.max(m.r0, f.r0), Math.min(m.r1, f.r1)];
      if (apart(m.box, f.box, 2) || r0 > r1) continue;
      const [am, af] = [bearings(m, r0, r1), bearings(f, r0, r1)];
      if (!am || !af) continue;
      for (const [f0, f1] of af) {
        for (const [m0, m1] of am) {
          const [from, to] = [joint.value + f0 - m1, joint.value + f1 - m0];
          if (to - from >= 360) continue;
          for (let k = Math.ceil((lo - to) / 360); from + 360 * k <= hi; k++) out.push([from + 360 * k, to + 360 * k]);
        }
      }
    }
  }
  return out;
}

/**
 * Joint values to test besides `samples` (sorted, the whole travel) so that every window has one in its middle half,
 * where its two parts overlap most: its middle, unless a value tested already serves.
 */
export function crossingSamples(samples: number[], windows: Window[]): number[] {
  const [lo, hi] = [samples[0], samples[samples.length - 1]];
  const tested = [...samples];
  const extra: number[] = [];
  for (const [from, to] of [...windows].sort((a, b) => a[0] + a[1] - b[0] - b[1])) {
    const [mid, quarter] = [(from + to) / 2, (to - from) / 4];
    const [a, b] = [Math.max(mid - quarter, lo), Math.min(mid + quarter, hi)];
    if (a > b || tested.some((v) => v >= a && v <= b)) continue;
    const value = Math.round(mid * 100) / 100;
    tested.push(value);
    extra.push(value);
  }
  return extra;
}
