import { geometryBounds } from './geometry';
import { joints, type JointMate } from './joints';
import { portWorld } from './mate';
import { poseMatrix, quatFromEulerDeg, v3 } from './math';
import type { ModuleLookup, PartInstance, Project, Vec3 } from './types';

/**
 * The robot as a MuJoCo model (MJCF): the format the physics engine reads, and the one
 * NVIDIA Isaac Sim imports. Bodies are the groups of parts rigidly mated together; a
 * jointed mate becomes a hinge or a slide between two of them; a joint with an actuator
 * gets a position servo with that part's stall torque.
 *
 * shortcut: every part is a box of its own size and mass that collides with the ground
 * only. Good for standing, tipping and holding torque; upgrade to the kernel's meshes
 * when parts have to push against each other.
 */

const MM = 0.001;
const n = (v: number) => (Math.abs(v) < 1e-9 ? '0' : Number(v.toFixed(6)).toString());
const vec = (v: readonly number[]) => v.map(n).join(' ');
const safe = (s: string) => s.replace(/[^A-Za-z0-9_.-]+/g, '_');

/** Full servo torque is reached at this position error. */
const SERVO_STIFFNESS_RAD = (3 * Math.PI) / 180;

export interface MjcfJoint {
  /** Mate id — the joint's id everywhere in Robot Studio. */
  id: string;
  name: string;
  /** Name of the joint (and of its actuator, when it has one) in the model. */
  mj: string;
  /** The joint's value (degrees or mm) in the pose the model is written in — the engine's zero. */
  value: number;
  /** A slide (mm) instead of a hinge (degrees). */
  slide: boolean;
  /** Stall torque of the part that drives it, N·m; undefined when nothing drives it. */
  stall_Nm?: number;
}

export interface Mjcf {
  xml: string;
  /** Name of each free-floating root body (a robot standing on the ground has one). */
  roots: string[];
  joints: MjcfJoint[];
  mass_kg: number;
  /** Joints left out because they would close a loop, and parts without a known mass. */
  notes: string[];
}

interface Body {
  name: string;
  parts: PartInstance[];
  /** Origin of the body frame in the world, mm. Body frames are parallel to the world in the pose the model is written in. */
  origin: Vec3;
  joint?: { mate: JointMate; axis: Vec3 };
  children: Body[];
}

/** Groups of parts that move as one: connected through mates that are not joints. */
function rigidGroups(project: Project): Map<string, string> {
  const leader = new Map(project.parts.map((p) => [p.id, p.id]));
  const find = (id: string): string => {
    let root = id;
    while (leader.get(root) !== root) root = leader.get(root)!;
    leader.set(id, root);
    return root;
  };
  for (const m of project.mates) if (!m.joint && leader.has(m.a.partId) && leader.has(m.b.partId)) leader.set(find(m.b.partId), find(m.a.partId));
  return new Map(project.parts.map((p) => [p.id, find(p.id)]));
}

export function buildMjcf(project: Project, lookup: ModuleLookup): Mjcf {
  const group = rigidGroups(project);
  const partsOf = new Map<string, PartInstance[]>();
  for (const part of project.parts) {
    if (!lookup(part.moduleId) || part.visible === false) continue;
    partsOf.set(group.get(part.id)!, [...(partsOf.get(group.get(part.id)!) ?? []), part]);
  }
  const notes: string[] = [];
  const bodies = new Map<string, Body>();
  [...partsOf.entries()].forEach(([key, parts], i) => bodies.set(key, { name: `body${i}_${safe(parts[0].name)}`, parts, origin: [0, 0, 0], children: [] }));

  // Hang each body on its parent through its joint; a body nothing hangs on is a root.
  const hasParent = new Set<string>();
  const model: MjcfJoint[] = [];
  for (const mate of joints(project)) {
    const [parent, child] = [bodies.get(group.get(mate.a.partId)!), bodies.get(group.get(mate.b.partId)!)];
    const aPart = project.parts.find((p) => p.id === mate.a.partId);
    const port = aPart && lookup(aPart.moduleId)?.ports?.find((x) => x.id === mate.a.portId);
    if (!parent || !child || !aPart || !port) continue;
    if (parent === child || hasParent.has(child.name)) {
      notes.push(`Joint ${mate.joint.name} closes a loop and was left out.`);
      continue;
    }
    const at = portWorld(aPart, port);
    child.origin = at.position;
    child.joint = { mate, axis: at.axis };
    parent.children.push(child);
    hasParent.add(child.name);
    const driver = mate.joint.actuator ? lookup(project.parts.find((p) => p.id === mate.joint.actuator)?.moduleId ?? '') : undefined;
    const stall = Number(driver?.specs.stall_torque_Nm);
    model.push({ id: mate.id, name: mate.joint.name, mj: safe(`${mate.id}_${mate.joint.name}`), value: mate.joint.value, slide: mate.joint.type !== 'revolute', ...(stall > 0 ? { stall_Nm: stall } : {}) });
  }
  const roots = [...bodies.values()].filter((b) => !hasParent.has(b.name));

  let mass = 0;
  const geoms = (body: Body): string[] =>
    body.parts.flatMap((part) => {
      const def = lookup(part.moduleId)!;
      const b = geometryBounds(def.geometry);
      const half = [0, 1, 2].map((i) => Math.max((b.max[i] - b.min[i]) / 2, 0.05) * MM);
      const centre = v3([(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]).applyMatrix4(poseMatrix(part.position, part.rotation));
      const q = quatFromEulerDeg(part.rotation);
      if (def.mass_g === undefined) notes.push(`${part.id} (${def.name}) has no mass and was given 1 g.`);
      const kg = (def.mass_g ?? 1) / 1000;
      mass += kg;
      const pos = [centre.x - body.origin[0], centre.y - body.origin[1], centre.z - body.origin[2]].map((v) => v * MM);
      return [`<geom name="${safe(part.id)}" type="box" size="${vec(half)}" pos="${vec(pos)}" quat="${vec([q.w, q.x, q.y, q.z])}" mass="${n(kg)}"/>`];
    });

  const write = (body: Body, parentOrigin: Vec3, indent: string): string[] => {
    const pos = body.origin.map((v, i) => (v - parentOrigin[i]) * MM);
    const lines = [`${indent}<body name="${body.name}" pos="${vec(pos)}">`];
    if (body.joint) {
      const { mate, axis } = body.joint;
      const j = mate.joint;
      const name = model.find((m) => m.id === mate.id)!.mj;
      // The model is written in the pose the robot stands in, so that pose is the joint's zero.
      const scale = j.type === 'revolute' ? 1 : MM;
      lines.push(`${indent}  <joint name="${name}" type="${j.type === 'revolute' ? 'hinge' : 'slide'}" axis="${vec(axis)}" range="${n((j.min - j.value) * scale)} ${n((j.max - j.value) * scale)}" damping="0.05" armature="0.005"/>`);
    } else {
      lines.push(`${indent}  <freejoint name="${body.name}_free"/>`);
    }
    lines.push(...geoms(body).map((g) => `${indent}  ${g}`));
    for (const child of body.children) lines.push(...write(child, body.origin, `${indent}  `));
    lines.push(`${indent}</body>`);
    return lines;
  };
  const tree = roots.flatMap((root) => write(root, [0, 0, 0], '    '));

  const actuators = model.flatMap((m) => {
    if (m.stall_Nm === undefined) return [];
    const kp = m.stall_Nm / SERVO_STIFFNESS_RAD;
    return [`    <position name="${m.mj}" joint="${m.mj}" kp="${n(kp)}" kv="${n(kp * 0.03)}" forcerange="${n(-m.stall_Nm)} ${n(m.stall_Nm)}" inheritrange="1"/>`];
  });

  const xml = [
    `<mujoco model="${safe(project.name)}">`,
    '  <compiler angle="degree" autolimits="true"/>',
    '  <option timestep="0.002" integrator="implicitfast"/>',
    '  <size memory="8M"/>',
    // Parts collide with the ground, not with each other (see the shortcut above).
    '  <default><geom contype="0" conaffinity="1" friction="0.9 0.005 0.0001"/></default>',
    '  <worldbody>',
    '    <geom name="ground" type="plane" size="5 5 0.1" contype="1" conaffinity="1"/>',
    ...tree,
    '  </worldbody>',
    ...(actuators.length ? ['  <actuator>', ...actuators, '  </actuator>'] : []),
    '</mujoco>',
    '',
  ].join('\n');
  return { xml, roots: roots.map((r) => r.name), joints: model, mass_kg: Math.round(mass * 1000) / 1000, notes: [...new Set(notes)] };
}
