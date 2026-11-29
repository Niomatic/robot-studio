import { buildRobotModel, safeName, stlBytes, type BodyShape, type ModelShapes, type RobotModel, type RobotSensor } from './robotModel';
import { writeMjcfSensors } from './mjcfSensors';
import { resolveDriveBase, type ResolvedDriveBase } from './drivebase';
import { mecanumRollers } from './robotModel/mecanum';
import { reflectedInertia } from './actuators';
import { PHYSICS_STEP_S, profileMotor, SERVO_MODEL } from './robotModel/mjcfActuator';
import type { ModuleLookup, Project } from './types';

/**
 * The robot as a MuJoCo model (MJCF): the format the physics engine reads, and one that NVIDIA's Newton and Isaac Sim
 * import. It is written from the robot description (core/robotModel): a body for each group of parts rigidly mated
 * together with the mass and inertia of its parts and a hinge or slide for each joint. Driven bounded joints have
 * position servos; continuous joints use speed targets and the motor's stall torque and no-load speed.
 * Parts touch the ground and each other — as their simple shapes, the hulls of their
 * solids, and rounded feet — except the two sides of a joint, and pairs that already overlap as built (the engine finds
 * those, withExcludes). Meshes are files beside the XML: binary STL, handed to MuJoCo through its virtual file system.
 */

const n = (v: number) => (Math.abs(v) < 1e-12 ? '0' : Number(v.toPrecision(7)).toString());
const vec = (v: readonly number[]) => v.map(n).join(' ');
/** The name a part's first collision shape has in the model. The engine finds a part's body by `bodyOf`; this stays for models that carry no map. */
export const geomName = (partId: string): string => safeName(partId);

export { SERVO_MODEL };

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
  /** A rate actuator (degrees per second), rather than a position actuator. */
  velocity?: true;
  /** Motor input is direct effort. Pose playback does not synthesize a torque controller. */
  torque?: true;
  /** Stall torque of the part that drives it, N·m; undefined when nothing drives it. */
  stall_Nm?: number;
}

export interface Mjcf {
  xml: string;
  /** Name of each free-floating root body (a robot standing on the ground has one). */
  roots: string[];
  joints: MjcfJoint[];
  sensors?: RobotSensor[];
  mass_kg: number;
  /** What was left out or stood in for: joints that would close a loop, parts without a known mass, shapes simplified. */
  notes: string[];
  /** The mesh files the XML names (meshdir excluded), binary STL: added to MuJoCo's virtual file system, or written beside the XML. */
  files?: Record<string, Uint8Array>;
  /** The body each part is in, by part id: how the engine finds what a held part belongs to. */
  bodyOf?: Record<string, string>;
  /** Parts may touch each other: the engine first looks for bodies that overlap as built and excludes those pairs. */
  selfContact?: boolean;
}

export interface MjcfOptions {
  /** Folder of the mesh files, relative to the XML (an export: "meshes"); none when the files are handed over in memory. */
  meshdir?: string;
  base?: ResolvedDriveBase | null;
}

function geom(s: BodyShape, cls?: string): string {
  const k = s.shape;
  const what =
    k.type === 'box' ? `type="box" size="${vec(k.half)}"`
      : k.type === 'sphere' ? `type="sphere" size="${n(k.radius)}"`
        : k.type === 'mesh' ? `type="mesh" mesh="${k.mesh}"`
          : `type="${k.type}" size="${n(k.radius)} ${n(k.half)}"`;
  const rgba = s.rgba ? ` rgba="${vec(s.rgba)}"` : '';
  return `<geom name="${s.name}"${cls ? ` class="${cls}"` : ''} ${what} pos="${vec(s.pos)}" quat="${vec(s.quat)}"${rgba}/>`;
}

/** Writes a robot description as MJCF, with its mesh files. */
export function writeMjcf(model: RobotModel, opts: MjcfOptions = {}): Mjcf {
  const { sites, channels } = writeMjcfSensors(model.sensors ?? [], vec);
  const byName = new Map(model.bodies.map((b) => [b.name, b]));
  const children = new Map<string, string[]>();
  for (const b of model.bodies) if (b.parent) children.set(b.parent, [...(children.get(b.parent) ?? []), b.name]);
  const joints = new Map(model.joints.map((j) => [j.mj, j]));
  const rollers = new Map(opts.base?.kind === 'mecanum' ? opts.base.wheels.map((wheel) => [model.bodyOf[wheel.part], wheel]) : []);
  const write = (name: string, indent: string): string[] => {
    const b = byName.get(name)!;
    const lines = [`${indent}<body name="${b.name}" pos="${vec(b.pos)}">`];
    const j = b.joint ? joints.get(b.joint) : undefined;
    if (j) {
      const profile = j.actuator?.profile;
      const travel = j.type === 'continuous' ? 'limited="false"' : `range="${n(j.lower)} ${n(j.upper)}"`;
      const dynamics = profile ? ` armature="${n(reflectedInertia(profile))}"` : j.type === 'continuous' ? '' : ` damping="${SERVO_MODEL.jointDamping}" armature="${SERVO_MODEL.armature}"`;
      lines.push(`${indent}  <joint name="${j.mj}" type="${j.type === 'prismatic' ? 'slide' : 'hinge'}" axis="${vec(j.axis)}" ${travel}${dynamics}/>`);
    }
    // A body with no joint is welded to its parent: a root of a fixed base stays fastened to the world.
    else if (!model.fixedBase) lines.push(`${indent}  <freejoint name="${b.name}_free"/>`);
    const i = b.inertial;
    const wheel = rollers.get(b.name);
    const hubShare = wheel ? 0.99 : 1;
    lines.push(`${indent}  <inertial pos="${vec(i.com)}" mass="${n(i.mass * hubShare)}" fullinertia="${vec(i.inertia.map((v) => v * hubShare))}"/>`);
    for (const s of b.collisions) lines.push(`${indent}  ${geom(s, wheel?.part === s.part ? 'wheel_hull' : undefined)}`);
    if (wheel) lines.push(...mecanumRollers(wheel, b, `${indent}  `, vec));
    for (const s of b.visuals) lines.push(`${indent}  ${geom(s, 'visual')}`);
    for (const site of sites.get(b.name) ?? []) lines.push(`${indent}  ${site}`);
    for (const c of children.get(b.name) ?? []) lines.push(...write(c, `${indent}  `));
    lines.push(`${indent}</body>`);
    return lines;
  };
  const roots = model.bodies.filter((b) => !b.parent);
  const tree = roots.flatMap((r) => write(r.name, '    '));

  const files: Record<string, Uint8Array> = {};
  const assets = Object.entries(model.meshes).map(([name, mesh]) => {
    files[`${name}.stl`] = stlBytes(mesh);
    return `    <mesh name="${name}" file="${name}.stl"/>`;
  });

  const actuators: string[] = [];
  const jointMetadata = model.joints.map((j): MjcfJoint => {
    const base = { id: j.id, name: j.name, mj: j.mj, value: j.value, slide: j.type === 'prismatic' };
    const stall = j.actuator?.stall;
    if (stall === undefined) return base;
    const profile = j.actuator?.profile;
    if (profile) {
      actuators.push(`    ${profileMotor(j.mj, profile, j.type === 'continuous' ? undefined : [j.lower, j.upper])}`);
      return { ...base, stall_Nm: stall, ...(profile.mode === 'velocity' ? { velocity: true as const } : {}), ...(profile.mode === 'torque' ? { torque: true as const } : {}) };
    }
    if (j.type === 'continuous') {
      const speed = j.actuator?.speed;
      if (speed === undefined) return base;
      // At full speed command the torque decreases from stall at rest to zero at no load.
      actuators.push(`    <velocity name="${j.mj}" joint="${j.mj}" kv="${n(stall / speed)}" forcerange="${n(-stall)} ${n(stall)}" ctrlrange="${n(-speed)} ${n(speed)}"/>`);
      return { ...base, velocity: true, stall_Nm: stall };
    }
    const kp = stall / SERVO_MODEL.fullTorqueAtRad;
    actuators.push(`    <position name="${j.mj}" joint="${j.mj}" kp="${n(kp)}" kv="${n(kp * SERVO_MODEL.dampingRatio)}" forcerange="${n(-stall)} ${n(stall)}" inheritrange="1"/>`);
    return { ...base, stall_Nm: stall };
  });

  const xml = [
    `<mujoco model="${safeName(model.name)}">`,
    `  <compiler angle="radian" autolimits="true" inertiafromgeom="false" balanceinertia="true"${opts.meshdir ? ` meshdir="${opts.meshdir}"` : ''}/>`,
    `  <option timestep="${PHYSICS_STEP_S}" integrator="implicitfast"/>`,
    '  <size memory="16M"/>',
    '  <default>',
    '    <geom contype="1" conaffinity="1" friction="0.9 0.005 0.0001"/>',
    // How a part looks, in exports: drawn, never touched.
    '    <default class="visual"><geom contype="0" conaffinity="0" group="1"/></default>',
    ...(rollers.size ? [
      '    <default class="wheel_hull"><geom contype="0" conaffinity="1"/></default>',
      '    <default class="wheel_roller"><geom contype="2" conaffinity="0"/></default>',
    ] : []),
    '  </default>',
    ...(assets.length ? ['  <asset>', ...assets, '  </asset>'] : []),
    '  <worldbody>',
    `    <geom name="ground" type="plane" size="5 5 0.1"${rollers.size ? ' contype="4" conaffinity="3"' : ''}/>`,
    ...tree,
    '  </worldbody>',
    '  <contact>',
    ...model.exclude.map(([a, b]) => `    <exclude body1="${a}" body2="${b}"/>`),
    '  </contact>',
    ...(actuators.length ? ['  <actuator>', ...actuators, '  </actuator>'] : []),
    ...(channels.length ? ['  <sensor>', ...channels.map((channel) => `    ${channel}`), '  </sensor>'] : []),
    '</mujoco>',
    '',
  ].join('\n');
  return {
    xml,
    roots: model.fixedBase ? [] : roots.map((r) => r.name),
    joints: jointMetadata,
    ...(model.sensors?.length ? { sensors: model.sensors } : {}),
    mass_kg: model.mass_kg,
    notes: rollers.size ? [...model.notes, 'Mecanum ground contact uses freely rotating 45° elliptical roller proxies sized from the wheel envelope. Their profile and inertia are approximate.'] : model.notes,
    files,
    bodyOf: model.bodyOf,
    selfContact: true,
  };
}

/** What it means that pairs of bodies overlap as built, in a sentence. */
export function overlapNote(pairs: readonly [string, string][]): string {
  const named = (body: string) => body.replace(/^body\d+_/, '');
  return `${pairs.length} pairs of bodies overlap as built in their simplified shapes, so they do not collide with each other: ${pairs.slice(0, 6).map(([a, b]) => `${named(a)} × ${named(b)}`).join(', ')}${pairs.length > 6 ? ' …' : ''}.`;
}

/** The model with more pairs of bodies kept from colliding — those the engine found overlapping as built — and a note of them. */
export function withExcludes(mjcf: Mjcf, pairs: readonly [string, string][]): Mjcf {
  if (!pairs.length) return { ...mjcf, selfContact: false };
  const lines = pairs.map(([a, b]) => `    <exclude body1="${a}" body2="${b}"/>`).join('\n');
  return { ...mjcf, xml: mjcf.xml.replace('  </contact>', `${lines}\n  </contact>`), notes: [...mjcf.notes, overlapNote(pairs)], selfContact: false };
}

/** The description with more pairs of bodies kept from colliding, and a note of them: what an export writes. */
export function excluding(model: RobotModel, pairs: readonly [string, string][]): RobotModel {
  return pairs.length ? { ...model, exclude: [...model.exclude, ...pairs], notes: [...model.notes, overlapNote(pairs)] } : model;
}

/** The robot as MJCF, from the project as it is: the description written out. `shapes` are the kernel's hulls (and looks) of its parts. */
export function buildMjcf(project: Project, lookup: ModuleLookup, shapes: ModelShapes = {}, opts: MjcfOptions = {}): Mjcf {
  const base = opts.base === undefined ? resolveDriveBase(project, lookup) : opts.base;
  return writeMjcf(buildRobotModel(project, lookup, shapes), { ...opts, base });
}
