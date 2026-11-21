import type { ModuleDef, PartInstance } from './types';

export const ACTUATOR_MODES = ['position', 'velocity', 'torque'] as const;
export const ACTUATOR_SOURCES = ['assumed', 'datasheet', 'identified'] as const;
export const MAX_ACTUATOR_DELAY_S = 0.5;

export interface ActuatorProfile {
  mode: (typeof ACTUATOR_MODES)[number];
  /** At the driven joint, after the reducer. */
  stall_Nm: number;
  no_load_rad_s: number;
  reducer_ratio: number;
  /** At the motor shaft, before the reducer. */
  rotor_inertia_kg_m2: number;
  delay_s: number;
  kp?: number;
  kd?: number;
  source: { kind: (typeof ACTUATOR_SOURCES)[number]; reference: string; nominal_reference?: string };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown): v is number => finite(v) && v > 0;
const nonnegative = (v: unknown): v is number => finite(v) && v >= 0;

/** Check data from a catalog file, a project, or the shared project command. */
export function normalizeActuator(raw: unknown): ActuatorProfile {
  const p = raw as ActuatorProfile | null;
  if (!p || !ACTUATOR_MODES.includes(p.mode)) throw new Error('Actuator mode is position, velocity or torque.');
  if (!positive(p.stall_Nm) || !positive(p.no_load_rad_s) || !positive(p.reducer_ratio)) throw new Error('Stall torque, no-load speed and reducer ratio must be positive.');
  if (!positive(1 / p.no_load_rad_s) || !positive(1 / p.no_load_rad_s / p.stall_Nm)) throw new Error('Those motor ratings cannot be represented by the simulation.');
  if (!nonnegative(p.rotor_inertia_kg_m2) || !finite(reflectedInertia(p))) throw new Error('The reflected rotor inertia must be finite and non-negative.');
  if (!nonnegative(p.delay_s) || p.delay_s > MAX_ACTUATOR_DELAY_S) throw new Error(`Actuator delay must be 0–${MAX_ACTUATOR_DELAY_S} s.`);
  if (p.kp !== undefined && !positive(p.kp) || p.kd !== undefined && !nonnegative(p.kd)) throw new Error('Actuator gains must have positive kp and non-negative kd when supplied.');
  const source = p.source;
  if (!source || !ACTUATOR_SOURCES.includes(source.kind) || typeof source.reference !== 'string' || !source.reference.trim() || source.reference.length > 500) {
    throw new Error('Name the actuator value source in 1–500 characters and mark it assumed, datasheet or identified.');
  }
  const nominal = source.nominal_reference;
  if (nominal !== undefined && (typeof nominal !== 'string' || !nominal.trim() || nominal.length > 500)) throw new Error('The nominal rating reference must have 1–500 characters.');
  const { mode, stall_Nm, no_load_rad_s, reducer_ratio, rotor_inertia_kg_m2, delay_s, kp, kd } = p;
  return { mode, stall_Nm, no_load_rad_s, reducer_ratio, rotor_inertia_kg_m2, delay_s, ...(kp !== undefined ? { kp } : {}), ...(kd !== undefined ? { kd } : {}), source: { kind: source.kind, reference: source.reference.trim(), ...(nominal ? { nominal_reference: nominal.trim() } : {}) } };
}

export function reflectedInertia(profile: ActuatorProfile): number {
  return profile.rotor_inertia_kg_m2 * profile.reducer_ratio ** 2;
}

/** Published output ratings, comparable across the datasheet units used by motor and servo modules. */
export function outputRatings(def: ModuleDef | undefined): { stall: number; speed: number } {
  const stall = Number(def?.specs.stall_torque_Nm ?? Number(def?.specs.stall_torque_kgcm) * 0.0980665);
  const speed = Number(def?.specs.speed_dps ?? Number(def?.specs.no_load_rpm) * 6) * Math.PI / 180;
  return { stall, speed };
}

export function resolveActuator(part: PartInstance | undefined, def: ModuleDef | undefined): { profile: ActuatorProfile | null; assumed: boolean } {
  const explicit = part?.actuator ?? def?.actuator;
  if (explicit) return { profile: explicit, assumed: explicit.source.kind === 'assumed' };
  if (!def) return { profile: null, assumed: false };
  const { stall, speed } = outputRatings(def);
  if (!positive(stall) || !positive(speed)) return { profile: null, assumed: false };
  const ratio = Number(def.specs.gear_ratio);
  return { profile: {
    mode: 'no_load_rpm' in def.specs ? 'velocity' : 'position', stall_Nm: stall, no_load_rad_s: speed,
    reducer_ratio: positive(ratio) ? ratio : 1, rotor_inertia_kg_m2: 0, delay_s: 0,
    source: { kind: 'assumed', reference: `${def.name} catalogue output ratings. Rotor inertia and command delay are unknown.${positive(ratio) ? '' : ' The nominal reducer is 1:1.'}` },
  }, assumed: true };
}
