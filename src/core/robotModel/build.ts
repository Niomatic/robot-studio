import { Quaternion } from 'three';
import { joints, rigidGroups, type JointMate } from '../joints';
import { portWorld } from '../mate';
import { outputRatings } from '../actuators';
import { jointTravelPerRev, linearProfile } from '../transmission';
import { quatFromEulerDeg } from '../math';
import type { ModuleDef, ModuleLookup, PartInstance, Project, Vec3 } from '../types';
import { applyQuat, footShape, ownBounds, partShapes, type PartShape } from './collision';
import { apply3, combine, partMass, rotateTensor, rotation3, type MassProps, type Sym } from './inertia';
import { jointModelName, safeName } from './names';
import { resolveRobotSensors } from './sensors';
import type { BodyShape, KernelMesh, ModelMesh, ModelShapes, RobotBody, RobotJoint, RobotModel, Shape } from './types';

/**
 * The robot description from a project (docs/robot-building-plan.md, L2). Bodies are the groups of parts rigidly mated
 * together; a jointed mate hangs one body on another; each body carries the mass of its parts — the kernel's
 * measurement for a part made here, its simple shapes as solids of one density otherwise — and collides as its parts'
 * shapes (core/robotModel/collision.ts). Fasteners and wires add their mass and collide as nothing.
 */

const MM = 0.001;
/** A part whose sole lies this close to the robot's lowest point, on a body that moves, is a foot. */
const SOLE_MM = 1;
/** A body lighter or flatter than this would not compile: MuJoCo needs a mass and an inertia on every moving body. */
const MIN_MASS = 1e-6;
const MIN_INERTIA = 1e-12;

export { safeName };

interface Draft {
  name: string;
  parts: PartInstance[];
  /** Origin in the world, mm. */
  origin: Vec3;
  joint?: { mate: JointMate; axis: Vec3 };
  children: Draft[];
}

const isFastener = (def: ModuleDef) => def.category === 'fastener';

/** A part with nothing that says how its mass lies: all of it at the middle of its bounds. */
function pointMass(def: ModuleDef): MassProps {
  const b = ownBounds(def);
  return { mass: (def.mass_g ?? 1) / 1000, com: [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2) as Vec3, inertia: [0, 0, 0, 0, 0, 0] };
}

/** A part's own bounds as they lie in the world: the lowest point of it is its sole when it is a foot. */
function worldMinZ(def: ModuleDef, part: PartInstance): number {
  const b = ownBounds(def);
  const q = quatFromEulerDeg(part.rotation);
  let min = Infinity;
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) min = Math.min(min, applyQuat(q, [x, y, z])[2]);
  return part.position[2] + min;
}

function colorOf(def: ModuleDef): [number, number, number, number] {
  const hex = def.solid?.color ?? def.geometry.primitives.find((p) => p.color)?.color ?? '#9aa3ad';
  const n = parseInt(/^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '9aa3ad', 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
}

const inMetres = new WeakMap<KernelMesh, ModelMesh>();
function scaled(mesh: KernelMesh): ModelMesh {
  let m = inMetres.get(mesh);
  if (!m) inMetres.set(mesh, (m = { vertices: Float32Array.from(mesh.positions, (v) => v * MM), indices: mesh.indices }));
  return m;
}

export function buildRobotModel(project: Project, lookup: ModuleLookup, shapes: ModelShapes = {}): RobotModel {
  const group = rigidGroups(project);
  const partsOf = new Map<string, PartInstance[]>();
  for (const part of project.parts) {
    // A wire is not a rigid body: the physics model leaves it out (its weight too).
    if (!lookup(part.moduleId) || part.visible === false || part.route) continue;
    const key = group.get(part.id)!;
    const list = partsOf.get(key);
    if (list) list.push(part);
    else partsOf.set(key, [part]);
  }
  const notes: string[] = [];
  const drafts = new Map<string, Draft>();
  [...partsOf.entries()].forEach(([key, parts], i) => drafts.set(key, { name: `body${i}_${safeName(parts[0].name)}`, parts, origin: [0, 0, 0], children: [] }));
  const byId = new Map(project.parts.map((p) => [p.id, p]));

  // Hang each body on its parent through its joint; a body nothing hangs on is a root.
  const hung = new Set<Draft>();
  const modelJoints: RobotJoint[] = [];
  for (const mate of joints(project)) {
    const [parent, child] = [drafts.get(group.get(mate.a.partId)!), drafts.get(group.get(mate.b.partId)!)];
    const aPart = byId.get(mate.a.partId);
    const port = aPart && lookup(aPart.moduleId)?.ports?.find((x) => x.id === mate.a.portId);
    if (!parent || !child || !aPart || !port) continue;
    if (parent === child || hung.has(child)) {
      notes.push(`Joint ${mate.joint.name} closes a loop and was left out.`);
      continue;
    }
    const at = portWorld(aPart, port);
    const length = Math.hypot(...at.axis) || 1;
    child.origin = at.position;
    child.joint = { mate, axis: at.axis.map((v) => v / length) as Vec3 };
    parent.children.push(child);
    hung.add(child);
    const j = mate.joint;
    const motor = j.actuator ? byId.get(j.actuator) : undefined;
    const driver = motor ? lookup(motor.moduleId) : undefined;
    const explicit = motor?.actuator ?? driver?.actuator;
    const perRev = jointTravelPerRev(project, lookup, j);
    const profile = j.type !== 'prismatic' ? explicit : explicit && perRev ? linearProfile(explicit, perRev) : undefined;
    if (explicit && !profile) notes.push(`Joint ${j.name} is a slide. Its rotary motor profile needs a linear transmission and is not applied.`);
    const ratings = outputRatings(driver);
    const stall = profile?.stall_Nm ?? (j.type === 'prismatic' ? Number(driver?.specs.stall_torque_Nm) : ratings.stall);
    const speed = profile?.no_load_rad_s ?? ratings.speed;
    const unit = j.type === 'prismatic' ? MM : Math.PI / 180;
    const hasStall = Number.isFinite(stall) && stall > 0;
    const hasSpeed = Number.isFinite(speed) && speed > 0 && j.type !== 'prismatic';
    if (j.type === 'continuous' && j.actuator && (!hasStall || !hasSpeed)) {
      notes.push(`Joint ${j.name} is passive in MuJoCo because its motor has no positive stall torque or no-load speed.`);
    }
    modelJoints.push({
      id: mate.id,
      name: j.name,
      mj: jointModelName(mate.id, j.name),
      parent: parent.name,
      child: child.name,
      axis: child.joint.axis,
      value: j.value,
      // The model is written in the pose the robot stands in, so that pose is the joint's zero.
      ...(j.type === 'continuous' ? { type: j.type } : { type: j.type, lower: (j.min - j.value) * unit, upper: (j.max - j.value) * unit }),
      ...(j.actuator ? { actuator: { part: j.actuator, ...(hasStall ? { stall } : {}), ...(hasSpeed ? { speed } : {}), ...(profile ? { profile } : {}) } } : {}),
    });
  }
  const roots = [...drafts.values()].filter((d) => !hung.has(d));
  const ordered: Draft[] = [];
  const visit = (d: Draft) => {
    ordered.push(d);
    d.children.forEach(visit);
  };
  roots.forEach(visit);
  const parentOf = new Map<Draft, Draft>();
  for (const d of ordered) for (const c of d.children) parentOf.set(c, d);

  // The ground the robot stands on is its lowest point as built.
  let ground = Infinity;
  for (const d of ordered) for (const part of d.parts) ground = Math.min(ground, worldMinZ(lookup(part.moduleId)!, part));

  const meshes: Record<string, ModelMesh> = {};
  const bodyOf: Record<string, string> = {};
  let fasteners = 0;
  let boxes = 0;
  let mass = 0;
  const bodies: RobotBody[] = ordered.map((d) => {
    const parent = parentOf.get(d);
    const props: MassProps[] = [];
    const collisions: BodyShape[] = [];
    const visuals: BodyShape[] = [];
    const toBody = (part: PartInstance, q: Quaternion, s: PartShape, name: string, mesh?: string): BodyShape => {
      const at = applyQuat(q, s.pos);
      const pos = [0, 1, 2].map((i) => (part.position[i] + at[i] - d.origin[i]) * MM) as Vec3;
      const turned = q.clone().multiply(s.quat);
      const k = s.shape;
      const shape: Shape =
        k.type === 'mesh' ? { type: 'mesh', mesh: mesh! }
          : k.type === 'box' ? { type: 'box', half: k.half.map((v) => v * MM) as Vec3 }
            : k.type === 'sphere' ? { type: 'sphere', radius: k.radius * MM }
              : { type: k.type, radius: k.radius * MM, half: k.half * MM };
      return { name, part: part.id, shape, pos, quat: [turned.w, turned.x, turned.y, turned.z], source: s.source };
    };
    for (const part of d.parts) {
      const def = lookup(part.moduleId)!;
      bodyOf[part.id] = d.name;
      const r = rotation3(part.rotation);
      const q = quatFromEulerDeg(part.rotation);
      if (def.mass_g === undefined) notes.push(`${part.id} (${def.name}) has no mass and was given 1 g.`);
      const own = partMass(def) ?? pointMass(def);
      const c = apply3(r, own.com);
      props.push({ mass: own.mass, com: [part.position[0] + c[0], part.position[1] + c[1], part.position[2] + c[2]], inertia: rotateTensor(r, own.inertia) });
      mass += own.mass;

      if (shapes.visuals) {
        const surface = shapes.visuals.get(def.id);
        const key = `vis_${safeName(def.id)}`;
        if (surface && surface.indices.length >= 3) {
          meshes[key] ??= scaled(surface);
          visuals.push({ ...toBody(part, q, { shape: { type: 'mesh', key, mesh: surface }, pos: [0, 0, 0], quat: new Quaternion(), source: 'surface' }, `v_${safeName(part.id)}`, key), rgba: colorOf(def) });
        }
      }
      if (isFastener(def)) {
        fasteners++;
        continue;
      }
      const foot = !!parent && def.category !== 'wheel' && worldMinZ(def, part) <= ground + SOLE_MM;
      let collidesAs: PartShape[];
      if (foot) {
        // The part's own axis that points most nearly up or down in the world, and which end of it is the sole.
        const down = [0, 1, 2].reduce((best, i) => (Math.abs(r[6 + i]) > Math.abs(r[6 + best]) ? i : best), 0);
        collidesAs = [footShape(ownBounds(def), down, r[6 + down] > 0 ? -1 : 1)];
      } else {
        collidesAs = partShapes(def, shapes.hulls?.get(def.id));
        if (def.solid && collidesAs.every((s) => s.source === 'box')) boxes++;
      }
      collidesAs.forEach((s, k) => {
        let mesh: string | undefined;
        if (s.shape.type === 'mesh') {
          mesh = `hull_${safeName(s.shape.key)}`;
          meshes[mesh] ??= scaled(s.shape.mesh);
        }
        collisions.push(toBody(part, q, s, k === 0 ? safeName(part.id) : `${safeName(part.id)}_${k + 1}`, mesh));
      });
    }
    const total = combine(props);
    const inertial = {
      mass: Math.max(MIN_MASS, total.mass),
      com: [0, 1, 2].map((i) => (total.com[i] - d.origin[i]) * MM) as Vec3,
      // kg·mm² → kg·m²; a diagonal too small to compile is given the least MuJoCo takes.
      inertia: total.inertia.map((v, i) => (i < 3 ? Math.max(MIN_INERTIA, v * 1e-6) : v * 1e-6)) as Sym,
    };
    return {
      name: d.name,
      parent: parent?.name ?? null,
      pos: d.origin.map((v, i) => (v - (parent?.origin[i] ?? 0)) * MM) as Vec3,
      ...(d.joint ? { joint: modelJoints.find((j) => j.id === d.joint!.mate.id)!.mj } : {}),
      parts: d.parts.map((p) => p.id),
      inertial,
      collisions,
      visuals,
    };
  });
  if (fasteners) notes.push(`${fasteners} fasteners add their mass but collide as nothing: they sit inside the parts they hold.`);
  if (boxes) notes.push(`${boxes} parts made here collide as their boxes: the kernel's shape of them was not at hand.`);
  const sensors = project.sensors?.length ? (() => {
    const frames = new Map(ordered.map((draft, i) => [draft.name, {
      name: draft.name, origin: draft.origin, hasContactGeometry: bodies[i].collisions.length > 0,
    }]));
    return resolveRobotSensors(project.sensors, byId, modelJoints, (partId) => frames.get(bodyOf[partId]), notes);
  })() : [];
  if (project.fixedBase) notes.push('The robot is fastened to the world: its base is held where it is built.');
  return {
    name: project.name,
    bodies,
    joints: modelJoints,
    ...(project.fixedBase ? { fixedBase: true as const } : {}),
    ...(sensors.length ? { sensors } : {}),
    meshes,
    // The two sides of a joint touch where they are joined: they never collide with each other.
    exclude: modelJoints.map((j) => [j.parent, j.child]),
    bodyOf,
    mass_kg: Math.round(mass * 1000) / 1000,
    notes: [...new Set(notes)],
  };
}
