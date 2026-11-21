import { kinematics, poseAt, restValue } from './joints';
import { portWorld } from './mate';
import type { ModuleLookup, Project, Vec3 } from './types';

export const DRIVE_BASE_KINDS = ['differential', 'mecanum', 'steered'] as const;
export const MAX_DRIVE_WHEELS = 16;
export const MAX_BASE_SPEED_M_S = 10;
export const MAX_BASE_YAW_RAD_S = 20;

export interface DriveWheel {
  joint: string;
  radius_mm: number;
  steering?: string;
  /** Signed lateral contribution to the wheel's forward rolling speed for 45° rollers. */
  roller?: 1 | -1;
}

export interface DriveBase {
  kind: (typeof DRIVE_BASE_KINDS)[number];
  wheels: DriveWheel[];
}

/** In the built chassis frame: +X forward, +Y left, +Z up. Positive yaw turns left. */
export interface BaseVelocity {
  forward_m_s: number;
  left_m_s: number;
  yaw_rad_s: number;
}

interface ResolvedWheel extends DriveWheel {
  part: string;
  center: Vec3;
  offset: Vec3;
  axle: Vec3;
  x: number;
  y: number;
  direction: number;
  width_mm?: number;
  steer?: { direction: number; min: number; max: number };
}

export interface ResolvedDriveBase {
  kind: DriveBase['kind'];
  wheels: ResolvedWheel[];
}

const DEG = 180 / Math.PI;
const near = 1e-3;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const id = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** Check data shape apart from assembly references so broken designs remain editable. */
export function normalizeDriveBase(raw: unknown): DriveBase | undefined {
  if (raw === undefined) return undefined;
  const base = raw as DriveBase | null;
  if (!base || !DRIVE_BASE_KINDS.includes(base.kind) || !Array.isArray(base.wheels) || base.wheels.length < 2 || base.wheels.length > MAX_DRIVE_WHEELS) {
    throw new Error('Drive base needs a kind and 2–16 wheels.');
  }
  return { kind: base.kind, wheels: base.wheels.map((wheel) => {
    if (!wheel || !id(wheel.joint) || !positive(wheel.radius_mm) || wheel.radius_mm < 0.1 || (wheel.steering !== undefined && !id(wheel.steering)) || (wheel.roller !== undefined && wheel.roller !== 1 && wheel.roller !== -1)) {
      throw new Error('Each drive wheel needs a joint id, a rolling radius of at least 0.1 mm, and valid optional steering or roller data.');
    }
    const { joint, radius_mm, steering, roller } = wheel;
    return { joint, radius_mm, ...(steering !== undefined ? { steering } : {}), ...(roller !== undefined ? { roller } : {}) };
  }) };
}

/** Recognise the arrangement from actual mate axes and wheel centres in the built pose. */
export function resolveDriveBase(project: Project, lookup: ModuleLookup): ResolvedDriveBase | null {
  const base = project.driveBase;
  if (!base) return null;
  const kin = kinematics(project);
  const indices = new Map(kin.joints.map((mate, index) => [mate.id, index]));
  const at = poseAt(project, lookup, Object.fromEntries(kin.joints.map((mate) => [mate.id, restValue(mate.joint)])), kin);
  const portOf = (end: { partId: string; portId: string }) => {
    const part = kin.parts.get(end.partId);
    const port = part && lookup(part.moduleId)?.ports?.find((p) => p.id === end.portId);
    if (!part || part.visible === false || !port) throw new Error(`Drive base port ${end.partId}.${end.portId} is missing or hidden.`);
    return portWorld(at.get(part.id)!, port);
  };
  const seen = new Set<string>();
  const wheels = base.wheels.map((wheel): ResolvedWheel => {
    const index = indices.get(wheel.joint);
    const mate = index === undefined ? undefined : kin.joints[index];
    const part = mate && kin.parts.get(mate.b.partId);
    const def = part && lookup(part.moduleId);
    if (mate?.joint.type !== 'continuous' || !part || def?.category !== 'wheel') {
      throw new Error(`${wheel.joint} must be a continuous mate with a wheel on its moving side.`);
    }
    if (seen.has(mate.id)) throw new Error(`Wheel joint ${mate.id} appears more than once.`);
    seen.add(mate.id);
    const driver = mate.joint.actuator && kin.parts.get(mate.joint.actuator);
    if (!driver || driver.visible === false || !lookup(driver.moduleId)) throw new Error(`Wheel joint ${mate.id} needs a visible motor.`);
    const { axis, position: pivot } = portOf(mate.a);
    const { position: center } = portOf(mate.b);
    if (Math.abs(axis[1]) < 1 - near) throw new Error(`Wheel ${part.id} needs an axle parallel to the chassis Y axis in its built pose.`);
    let steer: ResolvedWheel['steer'];
    if (wheel.steering !== undefined) {
      const s = indices.get(wheel.steering);
      const turn = s === undefined ? undefined : kin.joints[s];
      const servo = turn?.joint.actuator && kin.parts.get(turn.joint.actuator);
      if (base.kind !== 'steered' || s === undefined || turn?.joint.type !== 'revolute' || !servo || servo.visible === false || !lookup(servo.moduleId) || !kin.carried(s).includes(mate.a.partId)) {
        throw new Error(`Steering for wheel ${part.id} needs a driven revolute mate that carries its axle.`);
      }
      const pivot = portOf(turn.a);
      if (Math.abs(pivot.axis[2]) < 1 - near || turn.joint.min > 0 || turn.joint.max < 0) throw new Error(`Steering joint ${turn.id} needs a vertical axis and travel through zero.`);
      if (seen.has(turn.id)) throw new Error(`Steering joint ${turn.id} must steer one wheel directly.`);
      seen.add(turn.id);
      steer = { direction: Math.sign(pivot.axis[2]), min: turn.joint.min, max: turn.joint.max };
    }
    if ((base.kind === 'mecanum') !== (wheel.roller !== undefined)) throw new Error('Each mecanum wheel needs a ±1 roller direction. Other wheels have no roller direction.');
    const width = Number(def.specs.width_mm);
    if (base.kind === 'mecanum' && !positive(width)) throw new Error(`Mecanum wheel ${part.id} must specify its axial width as width_mm.`);
    const offset: Vec3 = [center[0] - pivot[0], center[1] - pivot[1], center[2] - pivot[2]];
    return { ...wheel, part: part.id, center, offset, axle: axis, x: center[0] / 1000, y: center[1] / 1000, direction: Math.sign(axis[1]), ...(steer ? { steer } : {}), ...(width > 0 ? { width_mm: width } : {}) };
  });
  const fixed = wheels.filter((wheel) => !wheel.steer);
  if (base.kind === 'steered' && (!fixed.length || fixed.length === wheels.length)) throw new Error('A steered base needs at least one steered wheel and one fixed wheel.');
  const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const x0 = average((base.kind === 'steered' ? fixed : wheels).map((w) => w.x));
  const y0 = average(wheels.map((w) => w.y));
  for (const w of wheels) { w.x -= x0; w.y -= y0; }
  if (!wheels.some((w) => w.y > near) || !wheels.some((w) => w.y < -near)) throw new Error('The base needs wheels on both sides of its centreline.');
  if (base.kind === 'steered' && (fixed.some((w) => Math.abs(w.x) > near) || wheels.some((w) => w.steer && Math.abs(w.x) <= near))) {
    throw new Error('The fixed wheels must share an axle line, with steered wheels ahead of or behind it.');
  }
  if (base.kind === 'mecanum') {
    const corners = new Set(wheels.map((w) => `${Math.sign(w.x)},${Math.sign(w.y)}`));
    if (wheels.length !== 4 || corners.size !== 4 || wheels.some((w) => Math.abs(w.x) <= near || Math.abs(w.y) <= near || w.roller !== -Math.sign(w.x * w.y))) {
      throw new Error('Mecanum needs four corner wheels, with roller −1 at front-left and rear-right and +1 at front-right and rear-left.');
    }
  }
  return { kind: base.kind, wheels };
}

export function checkBaseVelocity(raw: unknown): BaseVelocity {
  const value = raw as BaseVelocity | null;
  if (!value || ![value.forward_m_s, value.left_m_s, value.yaw_rad_s].every(Number.isFinite)) throw new Error('Base speed needs three finite numbers in m/s, m/s and rad/s.');
  if (Math.hypot(value.forward_m_s, value.left_m_s) > MAX_BASE_SPEED_M_S || Math.abs(value.yaw_rad_s) > MAX_BASE_YAW_RAD_S) {
    throw new Error(`Base speed is limited to ${MAX_BASE_SPEED_M_S} m/s and ${MAX_BASE_YAW_RAD_S} rad/s.`);
  }
  return value;
}

/** Map a body twist to wheel deg/s and, for steered wheels, a revolute target in degrees. */
export function baseTargets(base: ResolvedDriveBase, velocity: BaseVelocity): { rates: Record<string, number>; targets: Record<string, number> } {
  const { forward_m_s: forward, left_m_s: left, yaw_rad_s: yaw } = velocity;
  if (left && base.kind !== 'mecanum') throw new Error('Lateral speed requires a mecanum base.');
  if (base.kind === 'steered' && yaw && !forward) throw new Error('A steered base needs forward or reverse speed to turn.');
  const rates: Record<string, number> = {};
  const targets: Record<string, number> = {};
  for (const wheel of base.wheels) {
    const x = forward - yaw * wheel.y;
    const y = left + yaw * wheel.x;
    let speed = x + (wheel.roller ?? 0) * y;
    if (wheel.steering && wheel.steer) {
      const raw = Math.atan2(y, x) * DEG;
      // Turn the wheel the shorter way and reverse its rotation beyond a right angle.
      const angle = raw > 90 ? raw - 180 : raw < -90 ? raw + 180 : raw;
      const target = Math.min(wheel.steer.max, Math.max(wheel.steer.min, angle * wheel.steer.direction));
      targets[wheel.steering] = target;
      const heading = target * wheel.steer.direction / DEG;
      speed = Math.cos(heading) * x + Math.sin(heading) * y;
    }
    rates[wheel.joint] = wheel.direction * speed / (wheel.radius_mm / 1000) * DEG;
  }
  return { targets, rates };
}
