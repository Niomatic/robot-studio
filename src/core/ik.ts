import { Matrix3, Vector3 } from 'three';
import { holderOf } from './constraints';
import type { JointMate } from './joints';
import { portWorld } from './mate';
import { DEG2RAD, v3 } from './math';
import type { ModuleLookup, Project } from './types';

/**
 * Inverse kinematics for one limb: the joints a part hangs on, and the values that bring
 * a point of that part to a target. It is solved numerically on the robot's own joints —
 * no formulas per robot — so it works for any chain of revolute and prismatic joints.
 */

/** A joint of the chain, with its axis where it lies in the world now. */
export interface Link {
  mate: JointMate;
  anchor: Vector3;
  axis: Vector3;
}

/** The joints between a part and the body, from the body outwards. */
export function chainTo(project: Project, lookup: ModuleLookup, partId: string): Link[] {
  const links: Link[] = [];
  let at = partId;
  for (let guard = 0; guard <= project.mates.length; guard++) {
    const holder = holderOf(project, at);
    if (!holder) break;
    if (holder.joint) {
      const a = project.parts.find((p) => p.id === holder.a.partId);
      const port = a && lookup(a.moduleId)?.ports?.find((x) => x.id === holder.a.portId);
      if (a && port) {
        const world = portWorld(a, port);
        links.unshift({ mate: holder as JointMate, anchor: v3(world.position), axis: v3(world.axis).normalize() });
      }
    }
    at = holder.a.partId;
  }
  return links;
}

/** Where a point that rides on the last link is when the chain's joints stand at `values`. */
export function pointAt(chain: Link[], point: Vector3, values: number[]): Vector3 {
  const p = point.clone();
  // Outermost joint first: each inner joint then carries the result, axes of the outer ones included.
  for (let i = chain.length - 1; i >= 0; i--) {
    const { mate, anchor, axis } = chain[i];
    const by = values[i] - mate.joint.value;
    if (mate.joint.type === 'prismatic') p.addScaledVector(axis, by);
    else p.sub(anchor).applyAxisAngle(axis, by * DEG2RAD).add(anchor);
  }
  return p;
}

export interface Reach {
  /** One value per link, inside each joint's travel. */
  values: number[];
  /** How far the point still is from the target, mm: above a fraction of a mm the target is out of reach. */
  miss: number;
}

const STEPS = 80;
const CLOSE_ENOUGH = 0.005;
/** The step used to measure how the point moves with each joint (degrees or mm). */
const NUDGE = 0.01;

/**
 * Joint values that bring `point` to `target`, starting from `from` (default: where the
 * joints stand). Damped least squares; a joint that reaches a limit stays inside it.
 */
export function reach(chain: Link[], point: Vector3, target: Vector3, from?: number[]): Reach {
  const clamp = (q: number[]) => q.map((v, i) => Math.min(chain[i].mate.joint.max, Math.max(chain[i].mate.joint.min, v)));
  let q = clamp(from ?? chain.map((l) => l.mate.joint.value));
  let at = pointAt(chain, point, q);
  let miss = at.distanceTo(target);
  let damping = 0.1;

  for (let step = 0; step < STEPS && miss > CLOSE_ENOUGH; step++) {
    // How the point moves with each joint, measured rather than derived.
    const columns = chain.map((_, i) => pointAt(chain, point, q.map((v, k) => (k === i ? v + NUDGE : v))).sub(at).divideScalar(NUDGE));
    const m = new Matrix3().set(damping, 0, 0, 0, damping, 0, 0, 0, damping);
    for (const c of columns) {
      const e = m.elements;
      // m += c cᵀ (elements are column-major; the matrix is symmetric)
      [c.x, c.y, c.z].forEach((ci, row) => [c.x, c.y, c.z].forEach((cj, col) => (e[col * 3 + row] += ci * cj)));
    }
    const pull = target.clone().sub(at).applyMatrix3(m.invert());
    const next = clamp(q.map((v, i) => v + columns[i].dot(pull)));
    const there = pointAt(chain, point, next);
    const left = there.distanceTo(target);
    if (left < miss) {
      [q, at, miss] = [next, there, left];
      damping = Math.max(damping / 3, 1e-6);
    } else {
      // Overshot (or pinned at a limit): take a more careful step.
      damping *= 6;
      if (damping > 1e7) break;
    }
  }
  return { values: q.map((v) => Math.round(v * 100) / 100), miss };
}
