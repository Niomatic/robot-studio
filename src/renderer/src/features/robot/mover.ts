import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { partsIn } from '@core/assembly';
import type { Command } from '@core/commands';
import { carriedBy, freedomOf, outsideHolds } from '@core/constraints';
import { partWorldBounds, unionBounds } from '@core/geometry';
import { jointUnit, type JointMate } from '@core/joints';
import { portWorld } from '@core/mate';
import { RAD2DEG, decomposePose, poseMatrix, round } from '@core/math';
import type { ModuleLookup, PartInstance, Project, Vec3 } from '@core/types';

/**
 * What the selection can move in the 3D view. Mates are constraints, so this is never
 * "the part, anywhere": it is the joint the part hangs on, or the whole group of parts
 * fixed together, or nothing.
 */
export type Mover =
  | { kind: 'none'; hint?: string }
  /** Turn or slide a joint about its axis. */
  | { kind: 'joint'; mate: JointMate; anchor: Vec3; axis: Vec3; hint: string }
  /** Move a group of parts as one; `commit` turns the group's final matrix into the command that stores it. */
  | { kind: 'group'; key: string; parts: PartInstance[]; ids: Set<string>; pivot: Vec3; hint: string; commit(matrix: Matrix4): Command | null };

const NONE: Mover = { kind: 'none' };

function jointMover(project: Project, lookup: ModuleLookup, mate: JointMate, subject: string): Mover {
  const a = project.parts.find((p) => p.id === mate.a.partId);
  const port = a && lookup(a.moduleId)?.ports?.find((x) => x.id === mate.a.portId);
  if (!a || !port) return NONE;
  const at = portWorld(a, port);
  const { name, min, max, type } = mate.joint;
  const unit = jointUnit(mate.joint);
  const travel = type === 'continuous' ? 'continuous rotation' : `${min}${unit} … ${max}${unit}`;
  return { kind: 'joint', mate, anchor: at.position, axis: at.axis, hint: `${subject} moves with joint ${name} · drag the part${type === 'prismatic' ? ' or the arrow to slide' : ' or the ring to turn'} it (${travel}) · Shift-drag moves the whole limb` };
}

const moved = (m: Matrix4, pivot: Vec3): boolean => {
  const p = new Vector3();
  const q = new Quaternion();
  m.decompose(p, q, new Vector3());
  return p.distanceTo(new Vector3(...pivot)) > 1e-4 || Math.abs(q.w) < 1 - 1e-9;
};

function partMover(project: Project, lookup: ModuleLookup, partId: string): Mover {
  const part = project.parts.find((p) => p.id === partId);
  if (!part) return NONE;
  if (part.route) return { kind: 'none', hint: `${part.id} is a wire · it follows the parts it is tied to` };
  const freedom = freedomOf(project, partId);
  if (freedom.kind === 'joint') return jointMover(project, lookup, freedom.mate, part.id);
  const root = project.parts.find((p) => p.id === freedom.root)!;
  if (root.locked) return { kind: 'none', hint: `${root.id} is locked` };
  const ids = new Set(carriedBy(project, root.id));
  const parts = project.parts.filter((p) => ids.has(p.id));
  const alone = parts.length === 1;
  const hint = alone
    ? `${part.id} selected · drag the gizmo to move it`
    : root.id === part.id
      ? `${part.id} carries ${parts.length - 1} part${parts.length > 2 ? 's' : ''} fixed to it · they move together`
      : `${part.id} is fixed to ${root.id} · the gizmo moves everything fixed together (${parts.length} parts)`;
  return {
    kind: 'group',
    key: `${root.id}:${root.position.join(',')}:${root.rotation.join(',')}`,
    parts,
    ids,
    pivot: root.position,
    hint,
    commit(matrix) {
      if (!moved(matrix, root.position)) return null;
      // The group was drawn about the root's position: where the root is now gives the whole move.
      const next = decomposePose(matrix.clone().multiply(new Matrix4().makeTranslation(-root.position[0], -root.position[1], -root.position[2])).multiply(poseMatrix(root.position, root.rotation)));
      return { type: 'part.update', id: root.id, patch: next };
    },
  };
}

function assemblyMover(project: Project, lookup: ModuleLookup, assemblyId: string): Mover {
  const assembly = project.assemblies.find((a) => a.id === assemblyId);
  const members = partsIn(project, assemblyId);
  if (!assembly || !members.length) return NONE;
  const ids = new Set(members.flatMap((m) => carriedBy(project, m.id)));
  const holds = outsideHolds(project, ids);
  if (holds.length) {
    const [first] = holds;
    // Hanging on one joint: the sub-assembly moves with it. Otherwise it is fixed in place.
    if (first.joint && holds.every((h) => h.id === first.id)) return jointMover(project, lookup, first as JointMate, assembly.name);
    return { kind: 'none', hint: `${assembly.name} is mounted on ${first.a.partId} · select one of its parts to move a joint` };
  }
  const parts = project.parts.filter((p) => ids.has(p.id));
  const b = unionBounds(parts.flatMap((p) => (lookup(p.moduleId) ? [partWorldBounds(lookup(p.moduleId)!, p)] : [])));
  if (!b) return NONE;
  const pivot: Vec3 = [round((b.min[0] + b.max[0]) / 2, 2), round((b.min[1] + b.max[1]) / 2, 2), round((b.min[2] + b.max[2]) / 2, 2)];
  return {
    kind: 'group',
    key: `${assemblyId}:${pivot.join(',')}`,
    parts,
    ids,
    pivot,
    hint: `${assembly.name} selected · drag the gizmo to move the whole sub-assembly`,
    commit(matrix) {
      if (!moved(matrix, pivot)) return null;
      const p = new Vector3();
      const q = new Quaternion();
      matrix.decompose(p, q, new Vector3());
      const e = new Euler().setFromQuaternion(q, 'XYZ');
      return { type: 'assembly.transform', id: assemblyId, pivot, rotate: [round(e.x * RAD2DEG, 2), round(e.y * RAD2DEG, 2), round(e.z * RAD2DEG, 2)], translate: [round(p.x - pivot[0], 2), round(p.y - pivot[1], 2), round(p.z - pivot[2], 2)] };
    },
  };
}

/** The mover for what is selected: a sub-assembly taken as a whole, else the last part picked. */
export function moverFor(project: Project, lookup: ModuleLookup, selectedAssembly: string | null, primary: string | undefined): Mover {
  if (selectedAssembly) return assemblyMover(project, lookup, selectedAssembly);
  return primary ? partMover(project, lookup, primary) : NONE;
}
