import { Vector3 } from 'three';
import type { KeyframeInput } from '../../commands/motions';
import { chainTo, reach } from '../../ik';
import type { ModuleLookup, Project } from '../../types';
import { COXA, FEMUR, GAIT, LEGS, STANCE } from './dims';
import type { Leg } from './mechanics';

/** How far a foot steps over the ground in one cycle, in the robot's X and Y (mm), given where it rests. */
export type Stride = (rest: Vector3) => [number, number];

/** The walk is written as this many moments per cycle; the joints move evenly between them. */
const MOMENTS = 16;

/** Tripod A is L1, L3 and R2; tripod B steps half a cycle later (the same split as the firmware). */
const inTripodA = (leg: number): boolean => leg === 0 || leg === 2 || leg === 4;

/** Where along its stride (−½ … ½) and how high a foot is at `phase` (0 … 1) of its own cycle: half on the ground, pushed back; half in the air, swung forward. */
function footAt(phase: number): { along: number; lift: number } {
  if (phase < 0.5) return { along: 0.5 - phase * 2, lift: 0 };
  const u = (phase - 0.5) * 2;
  return { along: u - 0.5, lift: STANCE.lift * Math.sin(Math.PI * u) };
}

/**
 * One cycle of the tripod gait the firmware walks with — the same reach, stride, lift and
 * period — as keyframes for the robot's own joints; `stride` says which way each foot
 * steps, so the same cycle walks forward, backward or turns. The body is held still, so on the
 * screen the feet slide back where the real robot would move forward; the feet stay at the
 * height the robot is built at. Every foot position is solved on the model (inverse
 * kinematics) and the build stops if a foot cannot reach it.
 */
export function walkCycle(project: Project, lookup: ModuleLookup, legs: Leg[], stride: Stride = () => [GAIT.demoStride, 0]): KeyframeInput[] {
  const frames: KeyframeInput[] = Array.from({ length: MOMENTS }, (_, k) => ({ at: Math.round(((k * GAIT.period) / MOMENTS) * 1000) / 1000, joints: {} }));
  legs.forEach((leg, index) => {
    const spec = LEGS[index];
    const out = new Vector3(Math.cos((spec.dir * Math.PI) / 180), Math.sin((spec.dir * Math.PI) / 180), 0);
    const hip = new Vector3(spec.at[0], spec.at[1], 0);
    // The sole as the robot is built (straight under the knee), and where it rests when walking.
    const sole = hip.clone().addScaledVector(out, COXA + FEMUR);
    const rest = hip.clone().addScaledVector(out, STANCE.reach);
    const chain = chainTo(project, lookup, leg.foot);
    const [sx, sy] = stride(rest);
    let last: number[] | undefined;
    frames.forEach((frame, k) => {
      const { along, lift } = footAt((k / MOMENTS + (inTripodA(index) ? 0 : 0.5)) % 1);
      const target = rest.clone().add(new Vector3(sx * along, sy * along, lift));
      const found = reach(chain, sole, target, last);
      if (found.miss > 0.5) throw new Error(`Sample build: the foot of leg ${leg.id} cannot reach its place at moment ${k} of a gait motion (${found.miss.toFixed(1)} mm short).`);
      last = found.values;
      chain.forEach((link, i) => (frame.joints[link.mate.joint.name] = found.values[i]));
    });
  });
  // The cycle closes on its first moment, so it repeats without a jump.
  return [...frames, { at: GAIT.period, joints: { ...frames[0].joints } }];
}
