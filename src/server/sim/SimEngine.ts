import { travelled, type DriveFrame, type DriveGrab, type DriveMotion, type MotionRun } from '@core/drive';
import { bandFor, bandForce, type Band } from '@core/elastic';
import { geomName, withExcludes, type Mjcf } from '@core/mjcf';
import { PHYSICS_STEP_S as STEP_S } from '@core/robotModel/mjcfActuator';
import type { SensorReading } from '@core/sensors';
import { sensorReader } from './sensorReadout';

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

/** Two bodies whose shapes go further into each other than this as built overlap: they are not tested against each other. */
const OVERLAP_M = 1e-4;

interface Compiled {
  model: Mujoco;
  /** The model as it was compiled: with the pairs that overlap as built excluded, and a note of them. */
  mjcf: Mjcf;
}

/** Compiles a model, its mesh files handed over through MuJoCo's virtual file system. */
function compileXml(mujoco: Mujoco, mjcf: Mjcf): Mujoco {
  const files = Object.entries(mjcf.files ?? {});
  if (!files.length) return mujoco.MjModel.from_xml_string(mjcf.xml);
  const vfs = new mujoco.MjVFS();
  try {
    for (const [name, bytes] of files) vfs.addBuffer(name, bytes);
    return mujoco.MjModel.from_xml_string(mjcf.xml, vfs);
  } finally {
    vfs.delete();
  }
}

/** The pairs of bodies (by name) whose shapes overlap in the pose the model is written in — what a simplified shape can do to two parts that only touch. */
function overlapping(mujoco: Mujoco, model: Mujoco): [string, string][] {
  const data = new mujoco.MjData(model);
  const pairs = new Map<string, [string, string]>();
  try {
    mujoco.mj_forward(model, data);
    const contacts = data.contact;
    const bodyName = (b: number): string => mujoco.mj_id2name(model, mujoco.mjtObj.mjOBJ_BODY.value, b);
    for (let i = 0; i < (data.ncon as number); i++) {
      const c = contacts.get(i);
      const [b1, b2] = [model.geom_bodyid[c.geom1] as number, model.geom_bodyid[c.geom2] as number];
      const dist = c.dist as number;
      c.delete?.();
      if (b1 === 0 || b2 === 0 || !(dist < -OVERLAP_M)) continue;
      const pair: [string, string] = b1 < b2 ? [bodyName(b1), bodyName(b2)] : [bodyName(b2), bodyName(b1)];
      pairs.set(pair.join('|'), pair);
    }
    contacts.delete?.();
  } finally {
    data.delete();
  }
  return [...pairs.values()];
}

/** Compiles a model in which parts touch each other: bodies that overlap as built are kept apart first, so that they do not fly apart. */
function compile(mujoco: Mujoco, mjcf: Mjcf): Compiled {
  const model = compileXml(mujoco, mjcf);
  if (!mjcf.selfContact) return { model, mjcf };
  const pairs = overlapping(mujoco, model);
  const settled = withExcludes(mjcf, pairs);
  if (!pairs.length) return { model, mjcf: settled };
  model.delete();
  return { model: compileXml(mujoco, settled), mjcf: settled };
}

/** The pairs of bodies (by name) whose shapes overlap as built: what the engine keeps from colliding, and an export writes. */
export async function overlapsAsBuilt(mjcf: Mjcf): Promise<[string, string][]> {
  const mujoco = await load();
  const model = compileXml(mujoco, mjcf);
  try {
    return overlapping(mujoco, model);
  } finally {
    model.delete();
  }
}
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
  sensors?: Record<string, SensorReading>;
  notes: string[];
}

/** Lets the robot stand for a while under gravity, every driven joint holding the pose it was modelled in. */
export async function simulateStand(mjcf: Mjcf, seconds = 2): Promise<StandReport> {
  const mujoco = await load();
  const compiled = compile(mujoco, mjcf);
  const model = compiled.model;
  const data = new mujoco.MjData(model);
  try {
    const id = (type: { value: number }, name: string): number => mujoco.mj_name2id(model, type.value, name);
    const readSensors = sensorReader(mjcf.sensors, (name) => model.sensor_adr[id(mujoco.mjtObj.mjOBJ_SENSOR, name)]);
    const drives = mjcf.joints.map((j) => ({ joint: j, actuator: id(mujoco.mjtObj.mjOBJ_ACTUATOR, j.mj), qpos: model.jnt_qposadr[id(mujoco.mjtObj.mjOBJ_JOINT, j.mj)] as number }));
    // A fixed base has no free joint: nothing of it can sink or tip.
    const freeJoint = mjcf.roots.length ? id(mujoco.mjtObj.mjOBJ_JOINT, `${mjcf.roots[0]}_free`) : -1;
    const root = freeJoint >= 0 ? (model.jnt_qposadr[freeJoint] as number) : -1;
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
      return { id: d.joint.id, name: d.joint.name, holding: Math.round(holding * 1000) / 1000, ...(stall ? { stall_Nm: stall, load_pct: Math.round((holding / stall) * 100) } : {}), sag: Math.round(Math.abs(q[d.qpos]) * (d.joint.slide ? 1000 : RAD) * 100) / 100 };
    });
    const sensors = blewUp ? undefined : readSensors?.(data.sensordata);
    return {
      seconds,
      mass_kg: mjcf.mass_kg,
      dropped_mm: Math.round(dropped * 10) / 10,
      tilt_deg: Math.round(tilt * 10) / 10,
      fell: blewUp || dropped > 30 || tilt > 20,
      contacts: data.ncon as number,
      joints,
      ...(sensors ? { sensors } : {}),
      notes: compiled.mjcf.notes,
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
  /**
   * Lets `seconds` pass with every joint asked to go to its target (degrees or mm); a joint without one holds the pose the
   * model was written in. With `grab`, a point of the robot is held by an elastic band to a point of the world (brief 198).
   * With `motion`, the frame also says how the robot moves (what a policy is fed).
   */
  advance(seconds: number, targets: Record<string, number>, grab?: DriveGrab | null, motion?: boolean, rates?: Record<string, number>): DriveFrame;
  close(): void;
  /** What the model leaves out or simplifies, the pairs of bodies kept apart as built among them. */
  readonly notes: string[];
}

/** A point of the robot held by the band: its body, the point in the body's frame (m), the band, where the point was a step ago. */
interface Held {
  key: string;
  body: number;
  local: [number, number, number];
  band: Band;
  prev: number[] | null;
}

/** Puts a model into the engine, standing where it was written, for driving it in real time (the Controls place) or through a motion. */
export async function openDrive(mjcf: Mjcf): Promise<Drive> {
  const mujoco = await load();
  const compiled = compile(mujoco, mjcf);
  const model = compiled.model;
  const data = new mujoco.MjData(model);
  const id = (type: { value: number }, name: string): number => mujoco.mj_name2id(model, type.value, name);
  const readSensors = sensorReader(mjcf.sensors, (name) => model.sensor_adr[id(mujoco.mjtObj.mjOBJ_SENSOR, name)]);
  const drives = mjcf.joints.map((j) => {
    const joint = id(mujoco.mjtObj.mjOBJ_JOINT, j.mj);
    return { joint: j, unit: j.slide ? 0.001 : 1 / RAD, actuator: id(mujoco.mjtObj.mjOBJ_ACTUATOR, j.mj), qpos: model.jnt_qposadr[joint] as number, dof: model.jnt_dofadr[joint] as number };
  });
  const freeJoint = mjcf.roots.length ? id(mujoco.mjtObj.mjOBJ_JOINT, `${mjcf.roots[0]}_free`) : -1;
  const root = freeJoint >= 0 ? (model.jnt_qposadr[freeJoint] as number) : -1;
  const rootDof = freeJoint >= 0 ? (model.jnt_dofadr[freeJoint] as number) : -1;
  const rootBody = freeJoint >= 0 ? (model.jnt_bodyid[freeJoint] as number) : -1;
  const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
  // Where every body stands as the model is written: a point of a part in the robot as built is found in its body from here.
  mujoco.mj_forward(model, data);
  const rest = Float64Array.from(data.xpos as ArrayLike<number>);
  let held: Held | null = null;
  let pull: { at: number[]; force: number[] } | null = null;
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
    const sensors = readSensors?.(data.sensordata);
    return {
      t: round(t, 3),
      position: root >= 0 ? [round(q[root] * 1000, 2), round(q[root + 1] * 1000, 2), round(q[root + 2] * 1000, 2)] : [0, 0, 0],
      quaternion: [round(x, 5), round(y, 5), round(z, 5), round(w, 5)],
      joints: Object.fromEntries(drives.map((d) => [d.joint.id, round(d.joint.value + q[d.qpos] / d.unit, 2)])),
      ...(sensors ? { sensors } : {}),
      tilt: round(tilt, 1),
      load: Math.round(load),
      // A robot held up by the band is not lying on the ground, however it hangs.
      fell: tilt > FALLEN_DEG && !held,
      ...(held && pull ? { grab: { at: [round(pull.at[0] * 1000, 1), round(pull.at[1] * 1000, 1), round(pull.at[2] * 1000, 1)], force: round(Math.hypot(...pull.force), 2), weight: round(held.band.weight, 2) } } : {}),
    };
  };

  /**
   * How the robot moves now. The engine keeps a free body's velocity as that of its frame, along the world's axes, and its
   * turn rate about its own axes; a policy is fed the velocity of the body's centre of mass along the body's own axes.
   */
  const moving = (): DriveMotion => {
    const qv = data.qvel, q = data.qpos; // fresh views: they die when the heap grows
    const joints = Object.fromEntries(drives.map((d) => [d.joint.id, round(qv[d.dof] / d.unit, 3)]));
    if (root < 0) return { linear: [0, 0, 0], angular: [0, 0, 0], joints };
    const [w, x, y, z] = [q[root + 3], q[root + 4], q[root + 5], q[root + 6]];
    const world = [qv[rootDof], qv[rootDof + 1], qv[rootDof + 2]];
    // The body's rotation turned back: a vector of the world as the body sees it.
    const v = [
      (1 - 2 * (y * y + z * z)) * world[0] + 2 * (x * y + w * z) * world[1] + 2 * (x * z - w * y) * world[2],
      2 * (x * y - w * z) * world[0] + (1 - 2 * (x * x + z * z)) * world[1] + 2 * (y * z + w * x) * world[2],
      2 * (x * z + w * y) * world[0] + 2 * (y * z - w * x) * world[1] + (1 - 2 * (x * x + y * y)) * world[2],
    ];
    const o = [qv[rootDof + 3], qv[rootDof + 4], qv[rootDof + 5]];
    const ipos = model.body_ipos;
    const c = [ipos[rootBody * 3], ipos[rootBody * 3 + 1], ipos[rootBody * 3 + 2]];
    // The centre of mass is carried round the frame's origin by the turning: v + ω × c.
    const linear: DriveMotion['linear'] = [round(v[0] + o[1] * c[2] - o[2] * c[1], 5), round(v[1] + o[2] * c[0] - o[0] * c[2], 5), round(v[2] + o[0] * c[1] - o[1] * c[0], 5)];
    return { linear, angular: [round(o[0], 5), round(o[1], 5), round(o[2], 5)], joints };
  };

  /** Takes the band off: nothing of it is left on the robot. */
  const letGo = () => {
    if (!held) return;
    const xf = data.xfrc_applied;
    for (let i = 0; i < 6; i++) xf[held.body * 6 + i] = 0;
    if (rootDof >= 0) for (let i = 0; i < 6; i++) data.qfrc_applied[rootDof + i] = 0;
    held = null;
    pull = null;
  };

  /** The band held by `grab`: the body the part belongs to, found once for a part and a point. */
  const take = (grab: DriveGrab): Held => {
    const key = `${grab.part}@${grab.point.join(',')}`;
    if (held?.key === key) return held;
    // The body a part is in, by the model's map; a model without one (written by hand) names a part's shape after it.
    const named = mjcf.bodyOf?.[grab.part];
    const geom = named ? -1 : id(mujoco.mjtObj.mjOBJ_GEOM, geomName(grab.part));
    const body = named ? id(mujoco.mjtObj.mjOBJ_BODY, named) : geom >= 0 ? (model.geom_bodyid[geom] as number) : -1;
    if (body < 0) throw new Error(`${grab.part} is not in the physics model (a wire, or a part that is hidden), so it cannot be held.`);
    letGo();
    const local = [0, 1, 2].map((i) => grab.point[i] / 1000 - rest[body * 3 + i]) as [number, number, number];
    held = { key, body, local, band: bandFor(mjcf.mass_kg, model.body_subtreemass[body] as number), prev: null };
    return held;
  };

  /** One step of the band: the force at the held point, and the drag on the robot as a whole. */
  const hold = (h: Held, target: number[]) => {
    const xpos = data.xpos, xmat = data.xmat, xipos = data.xipos; // fresh views: they die when the heap grows
    const [o, m, l] = [h.body * 3, h.body * 9, h.local];
    const p = [0, 1, 2].map((r) => xpos[o + r] + xmat[m + r * 3] * l[0] + xmat[m + r * 3 + 1] * l[1] + xmat[m + r * 3 + 2] * l[2]);
    const v = h.prev ? p.map((x, i) => (x - h.prev![i]) / STEP_S) : [0, 0, 0];
    h.prev = p;
    const f = bandForce(h.band, p, v, target);
    const arm = [p[0] - xipos[o], p[1] - xipos[o + 1], p[2] - xipos[o + 2]];
    const xf = data.xfrc_applied;
    const wrench = [f[0], f[1], f[2], arm[1] * f[2] - arm[2] * f[1], arm[2] * f[0] - arm[0] * f[2], arm[0] * f[1] - arm[1] * f[0]];
    for (let i = 0; i < 6; i++) xf[h.body * 6 + i] = wrench[i];
    if (rootDof >= 0) {
      const qv = data.qvel, qf = data.qfrc_applied;
      for (let i = 0; i < 6; i++) qf[rootDof + i] = -(i < 3 ? h.band.drag : h.band.turnDrag) * qv[rootDof + i];
    }
    pull = { at: p, force: f };
  };

  return {
    notes: compiled.mjcf.notes,
    advance(seconds, targets, grab, motion, rates) {
      // Once the numbers are gone there is nothing to step: the last good moment is all there is to show.
      if (dead) return last;
      const ctrl = data.ctrl;
      const q = data.qpos;
      for (const d of drives) {
        if (d.actuator < 0) continue;
        if (d.joint.torque) { ctrl[d.actuator] = 0; continue; }
        const position = targets[d.joint.id];
        // A continuous joint ordinarily brakes at zero speed; a pose target requests a proportional approach to its angle.
        ctrl[d.actuator] = d.joint.velocity
          ? (rates?.[d.joint.id] ?? (position === undefined ? 0 : 4 * (position - d.joint.value - q[d.qpos] / d.unit))) * d.unit
          : ((position ?? d.joint.value) - d.joint.value) * d.unit;
      }
      const band = grab ? take(grab) : null;
      if (!grab) letGo();
      const target = grab ? grab.target.map((x) => x / 1000) : [];
      const steps = Math.min(MAX_STEPS, Math.max(0, Math.round(seconds / STEP_S)));
      for (let i = 0; i < steps; i++) {
        if (band) hold(band, target);
        mujoco.mj_step(model, data);
      }
      t += steps * STEP_S;
      dead = !Array.from(data.qpos as ArrayLike<number>).every(Number.isFinite);
      last = dead ? { ...last, fell: true } : motion ? { ...frame(), motion: moving() } : frame();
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
export async function simulateMotion(mjcf: Mjcf, targetsAt: (seconds: number) => Record<string, number>, seconds: number, rates?: Record<string, number>): Promise<MotionRun> {
  const drive = await openDrive(mjcf);
  try {
    const first = targetsAt(0);
    let now = drive.advance(0, first);
    for (let t = 0; t < SETTLE_S; t += FRAME_S) now = drive.advance(FRAME_S, first);
    const start = now;
    let tilt = now.tilt;
    let load = now.load;
    for (let t = 0; t < seconds && !now.fell; t += FRAME_S) {
      now = drive.advance(FRAME_S, targetsAt(t), null, false, rates);
      tilt = Math.max(tilt, now.tilt);
      load = Math.max(load, now.load);
    }
    return {
      ...travelled(start, now),
      tilt_max_deg: tilt,
      peak_load_pct: load,
      fell: now.fell,
      notes: drive.notes,
    };
  } finally {
    drive.close();
  }
}
