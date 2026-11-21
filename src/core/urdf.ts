import { safeName, stlBytes, type BodyShape, type Quat, type RobotModel } from './robotModel';

/**
 * The robot as URDF (package L2): the format Isaac Lab's converter turns into USD, and ROS 2 reads. Written from the same
 * description as the MJCF: a link for each body with its mass and inertia, its collision shapes and its look; revolute,
 * prismatic and continuous joints with their applicable limits. Meshes are binary STL files
 * in a folder beside it. What URDF cannot say is noted: pairs of bodies kept apart (it has no exclusions), a capsule
 * (written as a cylinder between two spheres), a second robot standing loose (a floating joint).
 */

/** When the part that drives a joint states no speed: about 570°/s, faster than any hobby servo — a limit that does not bind. */
const UNSTATED_SPEED = 10;

const n = (v: number) => (Math.abs(v) < 1e-12 ? '0' : Number(v.toPrecision(7)).toString());
const vec = (v: readonly number[]) => v.map(n).join(' ');

/** Roll, pitch, yaw (fixed X, Y, Z — URDF's rpy) of a quaternion, w first. */
export function rpy([w, x, y, z]: Quat): [number, number, number] {
  const roll = Math.atan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y));
  const pitch = Math.asin(Math.max(-1, Math.min(1, 2 * (w * y - z * x))));
  const yaw = Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
  return [roll, pitch, yaw];
}

export interface Urdf {
  urdf: string;
  /** Mesh files by their path relative to the URDF ("meshes/hull_P3.stl"). */
  files: Record<string, Uint8Array>;
  notes: string[];
}

export function writeUrdf(model: RobotModel, meshdir = 'meshes'): Urdf {
  const notes = [...model.notes];
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  const meshFile = (name: string) => {
    if (!used.has(name)) {
      used.add(name);
      files[`${meshdir}/${name}.stl`] = stlBytes(model.meshes[name]);
    }
    return `${meshdir}/${name}.stl`;
  };
  const origin = (pos: readonly number[], quat: Quat) => `<origin xyz="${vec(pos)}" rpy="${vec(rpy(quat))}"/>`;
  const geometry = (s: BodyShape): string[] => {
    const k = s.shape;
    switch (k.type) {
      case 'box':
        return [`<box size="${vec(k.half.map((h) => 2 * h))}"/>`];
      case 'sphere':
        return [`<sphere radius="${n(k.radius)}"/>`];
      case 'cylinder':
        return [`<cylinder radius="${n(k.radius)}" length="${n(2 * k.half)}"/>`];
      case 'mesh':
        return [`<mesh filename="${meshFile(k.mesh)}"/>`];
      case 'capsule':
        return [`<cylinder radius="${n(k.radius)}" length="${n(2 * k.half)}"/>`];
    }
  };
  /** A collision shape; a capsule is a cylinder and a sphere at each end. */
  const collision = (s: BodyShape): string[] => {
    const one = (name: string, pos: readonly number[], body: string) => `    <collision name="${name}">${origin(pos, s.quat)}<geometry>${body}</geometry></collision>`;
    const lines = [one(s.name, s.pos, geometry(s)[0])];
    if (s.shape.type === 'capsule') {
      const [w, x, y, z] = s.quat;
      // The capsule's own Z, turned into the body's frame: where its two caps are.
      const axis = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
      const half = s.shape.half;
      for (const [k, sign] of [[1, 1], [2, -1]] as const) lines.push(one(`${s.name}_cap${k}`, s.pos.map((p, i) => p + sign * half * axis[i]), `<sphere radius="${n(s.shape.radius)}"/>`));
    }
    return lines;
  };
  const links = model.bodies.map((b) => {
    const i = b.inertial;
    const [ixx, iyy, izz, ixy, ixz, iyz] = i.inertia;
    return [
      `  <link name="${b.name}">`,
      `    <inertial>${origin(i.com, [1, 0, 0, 0])}<mass value="${n(i.mass)}"/><inertia ixx="${n(ixx)}" ixy="${n(ixy)}" ixz="${n(ixz)}" iyy="${n(iyy)}" iyz="${n(iyz)}" izz="${n(izz)}"/></inertial>`,
      ...b.visuals.map((s) => `    <visual name="${s.name}">${origin(s.pos, s.quat)}<geometry>${geometry(s)[0]}</geometry>${s.rgba ? `<material name="m_${s.name}"><color rgba="${vec(s.rgba)}"/></material>` : ''}</visual>`),
      ...b.collisions.flatMap(collision),
      '  </link>',
    ].join('\n');
  });
  const unstated: string[] = [];
  const jointLines = model.joints.map((j) => {
    const child = model.bodies.find((b) => b.name === j.child)!;
    const effort = j.actuator?.stall ?? 0;
    const speed = j.actuator?.speed ?? UNSTATED_SPEED;
    const travel = j.type === 'continuous' ? '' : ` lower="${n(j.lower)}" upper="${n(j.upper)}"`;
    if (j.actuator && j.actuator.speed === undefined) unstated.push(j.name);
    return [
      `  <joint name="${j.mj}" type="${j.type}">`,
      `    <parent link="${j.parent}"/><child link="${j.child}"/>`,
      `    ${origin(child.pos, [1, 0, 0, 0])}`,
      `    <axis xyz="${vec(j.axis)}"/>`,
      ...(j.type === 'continuous' && !j.actuator ? [] : [`    <limit${travel} effort="${n(effort)}" velocity="${n(speed)}"/>`]),
      ...(j.type === 'continuous' ? [] : ['    <dynamics damping="0.05" friction="0"/>']),
      '  </joint>',
    ].join('\n');
  });
  // URDF is one tree: a second root stands loose on a floating joint from the first.
  const roots = model.bodies.filter((b) => !b.parent);
  const floating = roots.slice(1).map((b) => `  <joint name="${b.name}_free" type="floating">\n    <parent link="${roots[0].name}"/><child link="${b.name}"/>\n    ${origin(b.pos.map((v, i) => v - roots[0].pos[i]), [1, 0, 0, 0])}\n  </joint>`);
  if (floating.length) notes.push(`${floating.length} bodies are not joined to the first: URDF holds one tree, so each stands loose on a floating joint from it.`);
  if (unstated.length) notes.push(`The parts driving ${unstated.join(', ')} state no speed: ${UNSTATED_SPEED} rad/s is written as their limit.`);
  if (model.exclude.length) notes.push(`URDF cannot say which pairs of bodies never collide (${model.exclude.length} in the MJCF): a simulator reading it filters each joint's two sides itself, and should leave self-collision off or exclude the rest.`);
  if (model.sensors?.length) notes.push(`Use the MJCF export for the ${model.sensors.length} configured simulation sensors and their measurement frames. Standard URDF does not describe their simulated readings.`);
  if (model.bodies.some((b) => b.collisions.some((s) => s.shape.type === 'capsule'))) notes.push('A rounded foot that is a capsule in the MJCF is a cylinder with a sphere at each end here: URDF has no capsule.');
  const urdf = [
    '<?xml version="1.0"?>',
    '<!-- Written by Robot Studio from its design: SI units, every frame parallel to the world as built. -->',
    ...(model.sensors?.length ? ['<!-- Simulated IMUs, joint encoders and foot contacts are defined in the project and MJCF. -->'] : []),
    `<robot name="${safeName(model.name)}">`,
    ...links,
    ...jointLines,
    ...floating,
    '</robot>',
    '',
  ].join('\n');
  return { urdf, files, notes: [...new Set(notes)] };
}
