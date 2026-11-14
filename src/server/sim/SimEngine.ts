import type { DriveFrame, MotionRun } from '@core/drive';
import type { Mjcf } from '@core/mjcf';

/**
 * The physics engine: MuJoCo (Google DeepMind's official WebAssembly build). Everything
 * outside this file asks it questions about a model; nothing else imports the package.
 *
 * The standing analysis and a motion played through (simulateStand, simulateMotion) run
 * in the caller's thread: a few simulated seconds of an 18-joint robot take a tenth of a
 * second. A robot driven in real time (openDrive) is kept in a worker thread by
 * DriveClient, so its stepping never competes with the server.
 */

/* MuJoCo's handles are untyped here on purpose: its generated typings change with every release. */
type Mujoco = any; // eslint-disable-line @typescript-eslint/no-explicit-any

let loading: Promise<Mujoco> | null = null;
const load = (): Promise<Mujoco> => (loading ??= import('@mujoco/mujoco').then((m) => (m.default as () => Promise<Mujoco>)()));

const STEP_S = 0.002;
const RAD = 180 / Math.PI;

export interface JointLoad {
  id: string;
  name: string;
  /** Torque (N·m) or force (N) the actuator applies to hold the pose, averaged over the last half second. */
  holding: number;
  stall_Nm?: number;
  /** holding / stall, in percent. */
  load_pct?: number;
  /** How far the joint gave way under load, degrees (or mm for a slide). */
  sag: number;
}

export interface StandReport {
  seconds: number;
  mass_kg: number;
  /** How far the body sank and how far it tipped while settling. */
  dropped_mm: number;
  tilt_deg: number;
  /** True when it sank or tipped so far that it cannot be called standing, or the simulation blew up. */
  fell: boolean;
  /** Parts touching the ground at the end. */
  contacts: number;
  joints: JointLoad[];
  notes: string[];
}

/** Lets the robot stand for a while under gravity, every driven joint holding the pose it was modelled in. */
export async function simulateStand(mjcf: Mjcf, seconds = 2): Promise<StandReport> {
  const mujoco = await load();
  const model = mujoco.MjModel.from_xml_string(mjcf.xml);
  const data = new mujoco.MjData(model);
  try {
    const id = (type: { value: number }, name: string): number => mujoco.mj_name2id(model, type.value, name);
    const drives = mjcf.joints.map((j) => ({ joint: j, actuator: id(mujoco.mjtObj.mjOBJ_ACTUATOR, j.mj), qpos: model.jnt_qposadr[id(mujoco.mjtObj.mjOBJ_JOINT, j.mj)] as number }));
    const root = mjcf.roots.length ? (model.jnt_qposadr[id(mujoco.mjtObj.mjOBJ_JOINT, `${mjcf.roots[0]}_free`)] as number) : -1;
    const steps = Math.round(seconds / STEP_S);
    const tail = Math.round(0.5 / STEP_S);
    const sums = drives.map(() => 0);
    for (let i = 0; i < steps; i++) {
      mujoco.mj_step(model, data);
      if (i >= steps - tail) {
        const force = data.actuator_force; // a fresh view every time: views die when the heap grows
        drives.forEach((d, k) => (sums[k] += d.actuator >= 0 ? Math.abs(force[d.actuator]) : 0));
      }
    }
    const q = data.qpos;
    const blewUp = !Array.from(q as ArrayLike<number>).every(Number.isFinite);
    // The root's free joint holds its position, then its orientation as w, x, y, z.
    const dropped = root >= 0 ? -q[root + 2] * 1000 : 0;
    const tilt = root >= 0 ? Math.acos(Math.min(1, Math.max(-1, 1 - 2 * (q[root + 4] ** 2 + q[root + 5] ** 2)))) * RAD : 0;
    const joints = drives.map((d, k): JointLoad => {
      const holding = sums[k] / tail;
      const stall = d.joint.stall_Nm;
      return { id: d.joint.id, name: d.joint.name, holding: Math.round(holding * 1000) / 1000, ...(stall ? { stall_Nm: stall, load_pct: Math.round((holding / stall) * 100) } : {}), sag: Math.round(Math.abs(q[d.qpos]) * RAD * 100) / 100 };
    });
    return {
      seconds,
      mass_kg: mjcf.mass_kg,
      dropped_mm: Math.round(dropped * 10) / 10,
      tilt_deg: Math.round(tilt * 10) / 10,
      fell: blewUp || dropped > 30 || tilt > 20,
      contacts: data.ncon as number,
      joints,
      notes: mjcf.notes,
    };
  } finally {
    data.delete();
    model.delete();
  }
}

/** The most steps one call may take: a caller that fell behind gets a slower robot, not a stalled thread. */
const MAX_STEPS = 50;
/** Leaning further than this is no longer standing. */
const FALLEN_DEG = 60;

/** One robot kept in the engine, to be driven step by step. Close it when done: nothing here is garbage-collected. */
export interface Drive {
  /** Lets `seconds` pass with every joint asked to go to its target (degrees or mm); a joint without one holds the pose the model was written in. */
  advance(seconds: number, targets: Record<string, number>): DriveFrame;
  close(): void;
}

/** Puts a model into the engine, standing where it was written, for driving it in real time (the Controls place) or through a motion. */
export async function openDrive(mjcf: Mjcf): Promise<Drive> {
  const mujoco = await load();
  const model = mujoco.MjModel.from_xml_string(mjcf.xml);
  const data = new mujoco.MjData(model);
  const id = (type: { value: number }, name: string): number => mujoco.mj_name2id(model, type.value, name);
  const drives = mjcf.joints.map((j) => ({ joint: j, unit: j.slide ? 0.001 : 1 / RAD, actuator: id(mujoco.mjtObj.mjOBJ_ACTUATOR, j.mj), qpos: model.jnt_qposadr[id(mujoco.mjtObj.mjOBJ_JOINT, j.mj)] as number }));
  const root = mjcf.roots.length ? (model.jnt_qposadr[id(mujoco.mjtObj.mjOBJ_JOINT, `${mjcf.roots[0]}_free`)] as number) : -1;
  const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
  let t = 0;
  let last: DriveFrame = { t: 0, position: [0, 0, 0], quaternion: [0, 0, 0, 1], joints: {}, tilt: 0, load: 0, fell: false };
  let dead = false;

  const frame = (): DriveFrame => {
    const q = data.qpos; // a fresh view every time: views die when the heap grows
    const force = data.actuator_force;
    // The root's free joint holds its position, then its orientation as w, x, y, z.
    const [w, x, y, z] = root >= 0 ? [q[root + 3], q[root + 4], q[root + 5], q[root + 6]] : [1, 0, 0, 0];
    const tilt = Math.acos(Math.min(1, Math.max(-1, 1 - 2 * (x * x + y * y)))) * RAD;
    const load = Math.max(0, ...drives.map((d) => (d.actuator >= 0 && d.joint.stall_Nm ? (Math.abs(force[d.actuator]) / d.joint.stall_Nm) * 100 : 0)));
    return {
      t: round(t, 3),
      position: root >= 0 ? [round(q[root] * 1000, 2), round(q[root + 1] * 1000, 2), round(q[root + 2] * 1000, 2)] : [0, 0, 0],
      quaternion: [round(x, 5), round(y, 5), round(z, 5), round(w, 5)],
      joints: Object.fromEntries(drives.map((d) => [d.joint.id, round(d.joint.value + q[d.qpos] / d.unit, 2)])),
      tilt: round(tilt, 1),
      load: Math.round(load),
      fell: tilt > FALLEN_DEG,
    };
  };

  return {
    advance(seconds, targets) {
      // Once the numbers are gone there is nothing to step: the last good moment is all there is to show.
      if (dead) return last;
      const ctrl = data.ctrl;
      for (const d of drives) if (d.actuator >= 0) ctrl[d.actuator] = ((targets[d.joint.id] ?? d.joint.value) - d.joint.value) * d.unit;
      const steps = Math.min(MAX_STEPS, Math.max(0, Math.round(seconds / STEP_S)));
      for (let i = 0; i < steps; i++) mujoco.mj_step(model, data);
      t += steps * STEP_S;
      dead = !Array.from(data.qpos as ArrayLike<number>).every(Number.isFinite);
      last = dead ? { ...last, fell: true } : frame();
      return last;
    },
    close() {
      data.delete();
      model.delete();
    },
  };
}

/** Time the robot is given to settle on its feet before a motion starts. */
const SETTLE_S = 0.5;
/** How often the motion's targets are handed to the servos: 50 times a second, as the firmware does. */
const FRAME_S = 0.02;

/** Plays joint targets over time through the physics — as fast as it computes, not in real time — and says what it did to the robot. */
export async function simulateMotion(mjcf: Mjcf, targetsAt: (seconds: number) => Record<string, number>, seconds: number): Promise<MotionRun> {
  const drive = await openDrive(mjcf);
  try {
    const first = targetsAt(0);
    let now = drive.advance(0, first);
    for (let t = 0; t < SETTLE_S; t += FRAME_S) now = drive.advance(FRAME_S, first);
    const start = now;
    let tilt = now.tilt;
    let load = now.load;
    for (let t = 0; t < seconds && !now.fell; t += FRAME_S) {
      now = drive.advance(FRAME_S, targetsAt(t));
      tilt = Math.max(tilt, now.tilt);
      load = Math.max(load, now.load);
    }
    // Heading: the angle of the body's own X axis on the ground.
    const heading = ([x, y, z, w]: DriveFrame['quaternion']) => Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z));
    const h0 = heading(start.quaternion);
    const [dx, dy] = [now.position[0] - start.position[0], now.position[1] - start.position[1]];
    const turned = ((heading(now.quaternion) - h0) * RAD + 540) % 360 - 180;
    return {
      seconds: Math.round((now.t - start.t) * 100) / 100,
      forward_mm: Math.round(dx * Math.cos(h0) + dy * Math.sin(h0)),
      left_mm: Math.round(-dx * Math.sin(h0) + dy * Math.cos(h0)),
      turned_deg: Math.round(turned * 10) / 10,
      tilt_max_deg: tilt,
      peak_load_pct: load,
      fell: now.fell,
      notes: mjcf.notes,
    };
  } finally {
    drive.close();
  }
}
