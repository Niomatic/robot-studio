import type { Mjcf } from '@core/mjcf';

/**
 * The physics engine: MuJoCo (Google DeepMind's official WebAssembly build). Everything
 * outside this file asks it questions about a model; nothing else imports the package.
 *
 * shortcut: runs in the server's own thread — a two-second stand of an 18-joint robot
 * takes about a tenth of a second. Move it to a worker (as the CAD kernel is) when long
 * motions are simulated.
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
