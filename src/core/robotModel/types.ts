import type { Vec3 } from '../types';
import type { ActuatorProfile } from '../actuators';

/**
 * The robot as a simulator needs it (package L2 of docs/robot-building-plan.md): bodies with their mass and inertia,
 * the shapes they are seen and collide as, the joints between them and what drives each. One description, several
 * writers — MJCF for MuJoCo (our own engine, Newton), URDF for Isaac Lab's converter and ROS. Everything is in SI:
 * metres, kilograms, radians. Every body frame is parallel to the world in the pose the model is written in.
 */

/** A quaternion, w first (as MuJoCo writes it). */
export type Quat = [number, number, number, number];

/** A shape in a body's frame. Cylinders and capsules run along their own Z; `half` is half their length without the caps. */
export type Shape =
  | { type: 'box'; half: Vec3 }
  | { type: 'cylinder'; radius: number; half: number }
  | { type: 'sphere'; radius: number }
  | { type: 'capsule'; radius: number; half: number }
  /** A mesh of the model's `meshes`: for collision always convex (a hull), for the look the part's own surface. */
  | { type: 'mesh'; mesh: string };

/** Where a shape came from: the part's own simple shape, the hull of its solid, a rounded foot, a box standing in — or, for a look, its surface. */
export type ShapeSource = 'primitive' | 'hull' | 'foot' | 'box' | 'surface';

export interface BodyShape {
  /** Unique in the model. */
  name: string;
  /** The part it belongs to. */
  part: string;
  shape: Shape;
  pos: Vec3;
  quat: Quat;
  source: ShapeSource;
  /** Display colour of a visual shape, 0–1. */
  rgba?: [number, number, number, number];
}

export interface Inertial {
  mass: number;
  /** Centre of mass in the body's frame. */
  com: Vec3;
  /** About the centre of mass, axes of the body: [Ixx, Iyy, Izz, Ixy, Ixz, Iyz], tensor elements (as MJCF and URDF take them). */
  inertia: [number, number, number, number, number, number];
}

export interface RobotBody {
  name: string;
  parent: string | null;
  /** Its origin from the parent's origin; a root's from the world's. */
  pos: Vec3;
  /** The joint (its model name) that hangs it on its parent; a root has none — it is free. */
  joint?: string;
  parts: string[];
  inertial: Inertial;
  collisions: BodyShape[];
  /** The look of its parts: empty unless the model was made with visuals (exports). */
  visuals: BodyShape[];
}

export type RobotJoint = {
  /** Mate id — the joint's id everywhere in Robot Studio. */
  id: string;
  name: string;
  /** Its name in the model (and of its actuator). */
  mj: string;
  parent: string;
  child: string;
  /** Unit axis, in the parent's frame (= the world's as built). Its origin is the child's origin. */
  axis: Vec3;
  /** The joint's value (degrees or mm) in the pose the model is written in — the model's zero. */
  value: number;
  /** The part that drives it, its stall torque (N·m, or N for a slide) and its top speed (rad/s or m/s) where the part says them. */
  actuator?: { part: string; stall?: number; speed?: number; profile?: ActuatorProfile };
} & (
  | { type: 'continuous'; lower?: never; upper?: never }
  /** Travel from the model's zero: radians, or metres for a slide. */
  | { type: 'revolute' | 'prismatic'; lower: number; upper: number }
);

/** Sensors resolved onto the model's bodies and joints, with positions in metres. */
export type RobotSensor = { id: string; name: string; mj: string } & (
  | { kind: 'imu'; body: string; pos: Vec3; quat: Quat }
  | { kind: 'joint_encoder'; joint: string; unit: 'rad' | 'm' }
  | { kind: 'foot_contact'; body: string; pos: Vec3; radius: number }
);

/** A triangle mesh of the model, in metres in the frame of the shapes that use it. */
export interface ModelMesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface RobotModel {
  name: string;
  /** Every parent before its children; the roots first. */
  bodies: RobotBody[];
  joints: RobotJoint[];
  /** The roots are fastened to the world (Project.fixedBase) instead of standing free. */
  fixedBase?: true;
  sensors?: RobotSensor[];
  meshes: Record<string, ModelMesh>;
  /** Pairs of bodies that never collide with each other: the two sides of every joint, and pairs whose shapes overlap as built. */
  exclude: [string, string][];
  /** The body each part of the model is in, by part id. */
  bodyOf: Record<string, string>;
  mass_kg: number;
  /** What was left out or stood in for, in words. */
  notes: string[];
}

/** A mesh of a module from the CAD kernel: millimetres, the part's own frame. */
export interface KernelMesh {
  positions: Float32Array;
  indices: Uint32Array;
}

/** What the server hands the description from the kernel's worker: a hull of each made module's solid, and every module's surface for its look. */
export interface ModelShapes {
  /** Convex hull of a module's solid (mm, the part's own frame), by module id. A made part without one stands in as its box. */
  hulls?: ReadonlyMap<string, KernelMesh>;
  /** A module's surface, by module id: the look of its parts (exports only). */
  visuals?: ReadonlyMap<string, KernelMesh>;
}
