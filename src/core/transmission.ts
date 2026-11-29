import type { ActuatorProfile } from './actuators';
import { SERVO_MODEL } from './robotModel/mjcfActuator';
import type { Joint, ModuleDef, ModuleLookup, Project } from './types';

/** How far a slide goes per turn of its motor, mm, as its transmission's module states it: a pulley's travel_per_rev_mm, a screw's lead_mm. */
export function travelPerRev(def: ModuleDef | undefined): number | undefined {
  const mm = Number(def?.specs.travel_per_rev_mm ?? def?.specs.lead_mm);
  return Number.isFinite(mm) && mm > 0 ? mm : undefined;
}

/** The travel per motor turn of a slide that names its transmission; undefined for any other joint or an unknown one. */
export function jointTravelPerRev(project: Project, lookup: ModuleLookup, joint: Joint): number | undefined {
  if (joint.type !== 'prismatic' || !joint.transmission) return undefined;
  const part = project.parts.find((p) => p.id === joint.transmission);
  return part && travelPerRev(lookup(part.moduleId));
}

/**
 * A rotary motor's profile as the slide it drives feels it, in the slide's SI units: stall_Nm becomes newtons,
 * no_load_rad_s metres per second, the rotor inertia kilograms and the gains N/m and N·s/m.
 */
export function linearProfile(p: ActuatorProfile, mmPerRev: number): ActuatorProfile {
  const k = (2 * Math.PI) / (mmPerRev / 1000); // motor radians per metre of travel
  const kp = p.kp ?? (p.mode === 'position' ? p.stall_Nm / SERVO_MODEL.fullTorqueAtRad : undefined);
  return {
    ...p,
    stall_Nm: p.stall_Nm * k,
    no_load_rad_s: p.no_load_rad_s / k,
    rotor_inertia_kg_m2: p.rotor_inertia_kg_m2 * k * k,
    ...(kp !== undefined ? { kp: kp * k * k } : {}),
    ...(p.kd !== undefined ? { kd: p.kd * k * k } : {}),
  };
}
