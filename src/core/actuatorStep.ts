import { Matrix3, Vector3 } from 'three';
import { MAX_ACTUATOR_DELAY_S, normalizeActuator, type ActuatorProfile } from './actuators';

export interface ActuatorStep {
  target_rad: number;
  effective_inertia_kg_m2: number;
  samples: { t_s: number; position_rad: number }[];
  reference: string;
}

interface Shape { frequency: number; damping: number; delay: number }

/** Unit-step response of a second-order spring–mass–damper, shifted by the command delay. */
function response({ frequency: w, damping: d, delay }: Shape, t: number): number {
  const time = t - delay;
  if (time <= 0) return 0;
  if (Math.abs(d - 1) < 1e-6) return 1 - (1 + w * time) * Math.exp(-w * time);
  const decay = Math.sqrt(Math.abs(1 - d * d));
  if (d < 1) {
    const phase = w * decay * time;
    return 1 - Math.exp(-d * w * time) * (Math.cos(phase) + d / decay * Math.sin(phase));
  }
  const slow = -w / (d + decay);
  const fast = -w * (d + decay);
  return 1 + (fast * Math.exp(slow * time) - slow * Math.exp(fast * time)) / (slow - fast);
}

/** Fit an unsaturated position step. The effective inertia comes from the recording setup. */
export function fitActuatorStep(profile: ActuatorProfile, step: ActuatorStep): { profile: ActuatorProfile; rms_rad: number } {
  if (profile.mode !== 'position') throw new Error('Use a position actuator for a recorded angle step.');
  if (!step || !Number.isFinite(step.target_rad) || !Number.isFinite(step.effective_inertia_kg_m2) || step.effective_inertia_kg_m2 <= 0 || typeof step.reference !== 'string' || !step.reference.trim() || step.reference.length > 500) {
    throw new Error('A step needs a finite target angle, positive effective inertia, and a named recording.');
  }
  if (!Array.isArray(step.samples) || step.samples.length < 12 || step.samples.length > 512) throw new Error('Give 12–512 angle samples, starting when the command stepped.');
  const points = step.samples;
  if (points[0]?.t_s !== 0 || points.some((p, i) => !p || !Number.isFinite(p.t_s) || !Number.isFinite(p.position_rad) || (i > 0 && p.t_s <= points[i - 1].t_s))) {
    throw new Error('Sample times must start at zero, increase, and carry finite angles.');
  }
  const origin = points[0].position_rad;
  const amplitude = step.target_rad - origin;
  const duration = points.at(-1)!.t_s;
  const delayMax = Math.min(duration * 0.6, MAX_ACTUATOR_DELAY_S);
  if (duration < 0.02 || duration > 30 || Math.abs(amplitude) < 0.001 || !points.some((p) => (p.position_rad - origin) / amplitude > 0.5)) {
    throw new Error('Record a 0.02–30 s step that moves at least halfway to the changed target.');
  }
  let best: Shape = { frequency: 2 / duration, damping: 1, delay: 0 };
  let error = Infinity;
  const tryShape = (shape: Shape) => {
    if (shape.delay < 0 || shape.delay > delayMax || shape.frequency <= 0 || shape.damping <= 0) return;
    const e = points.reduce((sum, point) => sum + (origin + amplitude * response(shape, point.t_s) - point.position_rad) ** 2, 0);
    if (e < error) { best = shape; error = e; }
  };
  for (const damping of [0.2, 0.35, 0.5, 0.7, 1, 1.4, 2, 3]) {
    for (let f = 0; f < 12; f++) for (let d = 0; d <= 12; d++) {
      tryShape({ frequency: 2 * 1.53 ** f / duration, damping, delay: d * delayMax / 12 });
    }
  }
  const shapeAt = ([f, d, t]: number[]): Shape => ({ frequency: Math.exp(f), damping: Math.exp(d), delay: t * delayMax });
  const increment = 1e-4;
  // Fit the correlated gains and delay together after locating the response's frequency and time scale.
  for (let iteration = 0; iteration < 16; iteration++) {
    const start = best;
    const centre = [Math.log(start.frequency), Math.log(start.damping), start.delay / delayMax];
    const shifted = centre.map((_, axis) => shapeAt(centre.map((value, i) => value + (i === axis ? increment : 0))));
    const normal = Array.from({ length: 9 }, (_, i) => i % 4 === 0 ? 1e-9 : 0);
    const gradient: [number, number, number] = [0, 0, 0];
    for (const point of points) {
      const predicted = response(start, point.t_s);
      const residual = (point.position_rad - origin) / amplitude - predicted;
      const jacobian = shifted.map((shape) => (response(shape, point.t_s) - predicted) / increment);
      for (let row = 0; row < 3; row++) {
        gradient[row] += jacobian[row] * residual;
        for (let col = 0; col < 3; col++) normal[row * 3 + col] += jacobian[row] * jacobian[col];
      }
    }
    const change = new Vector3(...gradient).applyMatrix3(new Matrix3().fromArray(normal).invert()).toArray();
    for (let scale = 1; scale > 0.01; scale /= 2) {
      const candidate = centre.map((value, i) => value + change[i] * scale);
      candidate[2] = Math.max(0, Math.min(1, candidate[2]));
      tryShape(shapeAt(candidate));
      if (best !== start) break;
    }
    if (best === start) break;
  }
  const rms_rad = Math.sqrt(error / points.length);
  if (!Number.isFinite(rms_rad) || rms_rad > Math.abs(amplitude) * 0.12) throw new Error('The recording is not close to an unsaturated second-order step.');
  const kp = step.effective_inertia_kg_m2 * best.frequency ** 2;
  const kd = 2 * step.effective_inertia_kg_m2 * best.damping * best.frequency;
  if (kp * Math.abs(amplitude) > profile.stall_Nm) throw new Error('The fitted initial torque exceeds this actuator’s stall torque. Use a smaller unsaturated step or check the recording inertia.');
  const source = { kind: 'identified', reference: step.reference, nominal_reference: profile.source.nominal_reference ?? profile.source.reference };
  return { profile: normalizeActuator({ ...profile, kp, kd, delay_s: best.delay, source }), rms_rad };
}
