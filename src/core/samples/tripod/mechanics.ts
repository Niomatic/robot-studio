import type { ModuleLookup, Project } from '../../types';
import type { Run } from '../hexapod/assembler';
import { GAP, M3, PLATE, TOP } from '../hexapod/dims';
import { at, frame } from '../hexapod/kit';
import { buildLeg, type Body } from '../hexapod/mechanics';
import { PART } from './parts';
import { FRAME_POSTS, LEGS } from './dims';
import { TripodAssembler } from './pivots';
import { buildHead } from './headAssembly';
import { LEG_DETAIL } from './legDetails';
import { LIGHTING } from './lighting';
import { poseMatrix } from '../../math';

export const TRAVEL = { coxa: [-25, 25], femur: [-25, 25], tibia: [-25, 35] } as const;

export function buildMechanics(run: Run, look: () => { project: Project; lookup: ModuleLookup }) {
  const asm = new TripodAssembler(run);
  const group = asm.group('Chassis');
  const electronics = asm.group('Battery bay', group);
  const topPlate = asm.add(PART.topPlate, group, 'Upper chassis', at([0, 0, TOP]));
  const lowerZ = TOP - PLATE - GAP;
  const posts = FRAME_POSTS.map(([x, y], i) => {
    const post = asm.fixed('fastener.standoff.m3x30', group, `Chassis tie ${i + 1}`, at([x, y, lowerZ]), `${topPlate}.post_${i + 1}`, 'top');
    asm.screw('m3x8', `${topPlate}.post_screw_${i + 1}`, group);
    return post;
  });
  const bottomPlate = asm.fixed(PART.bottomPlate, group, 'Lower chassis', at([0, 0, lowerZ]), `${posts[0]}.bottom`, 'post_1');
  FRAME_POSTS.forEach((_, i) => asm.screw('m3x8', `${bottomPlate}.post_screw_${i + 1}`, group));
  const tray = asm.fixed('tripod.battery-cradle', electronics, 'Removable battery cradle', at([0, 0, lowerZ - PLATE]), `${bottomPlate}.battery_cradle`, 'top');
  for (let i = 1; i <= 4; i++) asm.nut(asm.screw('m3x12', `${tray}.screw_${i}`, electronics), 8 + M3.nut / 2, electronics);
  const battery = asm.fixed('power.battery.lipo-2s-2200', electronics, '2S battery envelope · measure purchased pack', at([0, 0, lowerZ - PLATE - 26]), `${tray}.battery`, 'seat');
  // H1's leg builder only consumes the chassis ports and groups; T2 has no carrier PCB.
  const body: Body = { group, electronics, topPlate, bottomPlate, battery, board: '' };
  const legs = LEGS.map((leg) => buildLeg(asm, body, leg));
  for (const mate of look().project.mates) if (mate.joint) {
    const segment = mate.joint.name.split(' ')[1] as keyof typeof TRAVEL;
    run({ type: 'joint.define', mateId: mate.id, joint: { min: TRAVEL[segment][0], max: TRAVEL[segment][1] } });
  }
  const shins = legs.map((leg, i) => {
    const tibia = look().project.parts.find((part) => part.name === `${leg.id} tibia`)!;
    const pose = poseMatrix(tibia.position, tibia.rotation);
    const guard = asm.fixed(LEG_DETAIL.guard, leg.group, `${leg.id} curved shin guard`, pose, `${tibia.id}.fairing_1`, 'seat_1');
    for (const n of [1, 2, 3]) asm.nut(asm.screw('m3x20', `${guard}.screw_${n}`, leg.group), 18, leg.group, { yaw: LEGS[i].dir, angle: 30 });
    asm.fixed(LEG_DETAIL.diffuser, leg.group, `${leg.id} shin light diffuser`, pose, `${guard}.diffuser`, 'seat');
    const ledPose = pose.clone().multiply(frame([0, 0, -1], [0, 1, 0], [1, 0, 0], [31.5, 0, -65]));
    return asm.fixed(LIGHTING.strip, leg.group, `${leg.id} shin light`, ledPose, `${guard}.led`, 'seat');
  });
  const head = buildHead(asm, group, topPlate);
  return { asm, body, legs, head, lights: { ...head.lights, shins } };
}

