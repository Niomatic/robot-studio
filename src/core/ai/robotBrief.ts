import { reflectedInertia, type ActuatorProfile } from '../actuators';
import { SERVO_MODEL } from '../mjcf';
import { safeName, type RobotModel } from '../robotModel';
import type { JointType } from '../types';
import { hash64 } from './tasks';

/**
 * The robot as a trainer is told of it (package AI5): a neutral brief, made from the robot description (core/robotModel)
 * — the same one the URDF beside it is written from, so every name in it is a name of that file. A trainer's add-on
 * writes its own task code from this (principle 9); nothing here knows any trainer. SI throughout: metres, kilograms,
 * radians; every joint at zero in the pose the robot is written in (at rest).
 */

export interface BriefJoint {
  /** Its name in the URDF (and so in the trainer's articulation and in a policy's wiring). */
  name: string;
  /** What Robot Studio calls it. */
  label: string;
  /** Its mate id in the project. */
  id: string;
  type: JointType;
  parent: string;
  child: string;
  /** Its travel from zero: radians, or metres for a slide. */
  lower?: number;
  upper?: number;
  /** The family of actuator that drives it (ActuatorFamily.id); none when nothing drives it. */
  family?: string;
}

/** Joints driven by the same actuator configuration. */
export interface ActuatorFamily {
  id: string;
  /** The module of the parts that drive them, where it is known. */
  module?: string;
  joints: string[];
  /** Stall torque (N·m, or N for a slide) and no-load speed (rad/s) where the part states them. */
  stall?: number;
  speed?: number;
  /** Joint-side stiffness (N·m/rad), damping (N·m·s/rad) and armature (kg·m²). */
  stiffness?: number;
  damping?: number;
  armature: number;
  /** An explicit profile from the design. The old catalogue approximation has no profile here. */
  profile?: ActuatorProfile;
}

export interface RobotBrief {
  /** The robot's name as the URDF says it, and the URDF's file stem beside it. */
  name: string;
  file: string;
  mass_kg: number;
  /** Every link (body) of the URDF, parents first; the base is the first root. */
  links: string[];
  base: string;
  /** The links that touch the ground as the robot stands, and the links they hang from (not the base). */
  feet: string[];
  aboveFeet: string[];
  joints: BriefJoint[];
  families: ActuatorFamily[];
  /** Joints nothing drives. */
  passive: string[];
  standing: {
    /** How high the base's frame stands above the ground, at rest. */
    baseHeight_m: number;
    /** The feet's soles as seen from above: their box, and the greatest distance between two of them. */
    footprint: { min: [number, number]; max: [number, number] };
    span_m: number;
  };
  /** The servo the studio assumes, in words: a trainer models it the same way and says so. */
  servoModel: string;
  /** A hash of the names and explicit actuator configurations used in task code. */
  names: string;
}

const round = (v: number, digits = 6) => Number(v.toPrecision(digits));

/** The brief of a robot description. `moduleOf` names the module of a part (the driver's family), where the caller knows it. */
export function robotBrief(model: RobotModel, moduleOf: (partId: string) => string | undefined = () => undefined): RobotBrief {
  const byName = new Map(model.bodies.map((b) => [b.name, b]));
  // Every body's frame is parallel to the world: its origin in the world is the sum of its parents'.
  const world = new Map<string, [number, number, number]>();
  for (const b of model.bodies) {
    const up = b.parent ? world.get(b.parent)! : [0, 0, 0];
    world.set(b.name, [up[0] + b.pos[0], up[1] + b.pos[1], up[2] + b.pos[2]]);
  }
  const soles: { body: string; x: number; y: number; z: number }[] = [];
  for (const b of model.bodies) {
    for (const s of b.collisions) {
      if (s.source !== 'foot') continue;
      const [, x, y] = s.quat;
      const axisZ = Math.abs(1 - 2 * (x * x + y * y));
      const k = s.shape;
      const below = k.type === 'sphere' ? k.radius : k.type === 'capsule' ? k.radius + axisZ * k.half : 0;
      const at = world.get(b.name)!;
      soles.push({ body: b.name, x: at[0] + s.pos[0], y: at[1] + s.pos[1], z: at[2] + s.pos[2] - below });
    }
  }
  const roots = model.bodies.filter((b) => !b.parent);
  const base = roots[0]?.name ?? '';
  const feet = [...new Set(soles.map((s) => s.body))];
  const aboveFeet = [...new Set(feet.map((f) => byName.get(f)?.parent).filter((p): p is string => !!p && p !== base))];
  const ground = soles.length ? Math.min(...soles.map((s) => s.z)) : 0;
  const xs = soles.map((s) => s.x);
  const ys = soles.map((s) => s.y);
  let span = 0;
  for (const a of soles) for (const b of soles) span = Math.max(span, Math.hypot(a.x - b.x, a.y - b.y));

  const families: ActuatorFamily[] = [];
  const byKey = new Map<string, ActuatorFamily>();
  const joints: BriefJoint[] = model.joints.map((j) => {
    let family: ActuatorFamily | undefined;
    const profile = j.actuator?.profile;
    if (j.actuator && (profile || j.type !== 'continuous')) {
      const module = moduleOf(j.actuator.part);
      const stall = profile?.stall_Nm ?? j.actuator.stall;
      const speed = profile?.no_load_rad_s ?? j.actuator.speed;
      const key = JSON.stringify([module, stall, speed, profile]);
      family = byKey.get(key);
      if (!family) {
        const stiffness = profile && profile.mode !== 'position' ? 0 : profile?.kp ?? (stall === undefined ? undefined : stall / SERVO_MODEL.fullTorqueAtRad);
        const damping = profile?.mode === 'torque' ? 0 : profile?.kd ?? (profile?.mode === 'velocity'
          ? profile.stall_Nm / profile.no_load_rad_s
          : stiffness === undefined ? undefined : stiffness * SERVO_MODEL.dampingRatio);
        const name = safeName(module ? module.replace(/^.*\./, '') : `servos_${families.length + 1}`).toLowerCase();
        // Newton makes a USD prim from each explicit family name.
        const id = profile ? name.replace(/[^a-z0-9_]/g, '_').replace(/^([0-9])/, '_$1').replace(/^passive$/, 'passive_motor') : name;
        family = {
          id,
          ...(module ? { module } : {}),
          joints: [],
          ...(stall !== undefined ? { stall: round(stall) } : {}),
          ...(speed !== undefined ? { speed: round(speed) } : {}),
          ...(stiffness !== undefined ? { stiffness: round(stiffness) } : {}),
          ...(damping !== undefined ? { damping: round(damping) } : {}),
          armature: profile ? reflectedInertia(profile) : SERVO_MODEL.armature,
          ...(profile ? { profile } : {}),
        };
        // Two families never share an id.
        while (families.some((f) => f.id === family!.id)) family.id = `${family.id}_${families.length + 1}`;
        families.push(family);
        byKey.set(key, family);
      }
      family.joints.push(j.mj);
    }
    const limits = j.type === 'continuous' ? {} : { lower: round(j.lower), upper: round(j.upper) };
    return { name: j.mj, label: j.name, id: j.id, type: j.type, parent: j.parent, child: j.child, ...limits, ...(family ? { family: family.id } : {}) };
  });
  const brief: Omit<RobotBrief, 'names'> = {
    name: safeName(model.name),
    file: 'robot',
    mass_kg: model.mass_kg,
    links: model.bodies.map((b) => b.name),
    base,
    feet,
    aboveFeet,
    joints,
    families,
    passive: joints.filter((j) => !j.family).map((j) => j.name),
    standing: {
      baseHeight_m: round((world.get(base)?.[2] ?? 0) - ground, 4),
      footprint: { min: [round(xs.length ? Math.min(...xs) : 0, 4), round(ys.length ? Math.min(...ys) : 0, 4)], max: [round(xs.length ? Math.max(...xs) : 0, 4), round(ys.length ? Math.max(...ys) : 0, 4)] },
      span_m: round(span, 4),
    },
    servoModel: `Robot Studio's assumed servo, as its own physics models it${families.some((f) => f.profile) ? '' : ' (no servo is identified yet)'}: a position servo that reaches its stall torque at ${round((SERVO_MODEL.fullTorqueAtRad * 180) / Math.PI, 3)}° of error, damped at ${SERVO_MODEL.dampingRatio * 100} % of its stiffness, armature ${SERVO_MODEL.armature} kg·m², limited by the stall torque and no-load speed its part states.`
      + (joints.some((j) => j.type === 'continuous' && !j.family) ? ' The trainer brief treats continuous joints without an explicit profile as passive.' : ''),
  };
  return { ...brief, names: briefNames(brief) };
}

/** Older briefs keep the same digest when the robot still uses legacy actuator data. */
export function briefNames(brief: Pick<RobotBrief, 'base' | 'feet' | 'aboveFeet' | 'joints' | 'links' | 'families'>): string {
  const profiles = brief.families.flatMap((f) => f.profile ? [[f.id, f.profile]] : []);
  return hash64(JSON.stringify([brief.base, brief.feet, brief.aboveFeet, brief.links,
    brief.joints.map((j) => [j.name, j.type, j.family ?? '']), ...(profiles.length ? [profiles] : [])]));
}
