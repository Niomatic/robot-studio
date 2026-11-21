import type { ActuatorProfile } from '../actuators';

export const PHYSICS_STEP_S = 0.002;
export const SERVO_MODEL = { fullTorqueAtRad: 3 * Math.PI / 180, dampingRatio: 0.03, armature: 0.005, jointDamping: 0.05 } as const;

/** Native MuJoCo motor at the two specified operating points. One volt sets a normalised scale. */
export function profileMotor(name: string, profile: ActuatorProfile, travel?: [number, number]): string {
  const n = (v: number) => String(Number(v.toPrecision(9)));
  const { stall_Nm: stall, no_load_rad_s: speed, mode } = profile;
  const kp = mode === 'position' ? profile.kp ?? stall / SERVO_MODEL.fullTorqueAtRad : 0;
  const kd = mode === 'torque' ? 0 : profile.kd ?? (mode === 'velocity' ? stall / speed : kp * SERVO_MODEL.dampingRatio);
  const input = mode === 'position' ? 'pos' : mode === 'velocity' ? 'vel' : 'ff';
  const limit = mode === 'velocity' ? speed : stall;
  const bounds = mode === 'position' ? travel : [-limit, limit];
  const range = bounds && bounds[0] < bounds[1] ? ` ctrlrange="${n(bounds[0])} ${n(bounds[1])}"` : '';
  const delay = profile.delay_s > 0 ? ` delay="${n(profile.delay_s)}" nsample="${Math.ceil(profile.delay_s / PHYSICS_STEP_S) + 2}"` : '';
  return `<dcmotor name="${name}" joint="${name}" input="${input}" nominal="1 ${n(stall)} ${n(speed)}" saturation="${n(stall)} 0 0" controller="${n(kp)} 0 ${n(kd)} 0 0 1"${range}${delay}/>`;
}
