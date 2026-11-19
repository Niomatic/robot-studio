import type { Matrix4 } from 'three';
import type { Vec3 } from '../../types';
import { holePort } from '../../boardModule';
import type { Assembler, Run } from './assembler';
import { ACROSS, AXIS_Z, BEARING, BOARD, BOARD_POSTS, BRACKET, COXA, FEMUR, FRAME_POSTS, GAP, HORN, LEGS, M3, MAST, PLATE, SERVO, TIBIA, TOP, TRAVEL, type LegSpec } from './dims';
import { at, frame, legFrame } from './kit';
import { PART } from './parts';

/** The mechanical build of the hexapod: body, six identical legs, every fastener, and the 18 joints. */

const STANDOFF = `fastener.standoff.m3x${GAP}`;
const BATTERY = 'power.battery.lipo-2s-5000';
const CAMERA = 'sensor.camera.rpi-camera-3';

/** From under a screw head to the middle of its nut, through `stack` mm of material. */
const nutAt = (stack: number) => stack + M3.nut / 2;
const TAB_ON_PLATE = nutAt(SERVO.tabT + PLATE);
/** The lower coxa pivot: up through the bearing in the bracket arm, the gap its flange fills, and the bottom plate. */
const COXA_PIVOT_NUT = nutAt(BEARING.width - BEARING.flange + (-(2 * PLATE + GAP) - BRACKET.armBottom[1]) + PLATE);

export interface Body {
  group: string;
  electronics: string;
  topPlate: string;
  bottomPlate: string;
  board: string;
  battery: string;
}

export function buildBody(asm: Assembler, run: Run): Body {
  const group = asm.group('Body');
  const electronics = asm.group('Electronics', group);
  const topPlate = asm.add(PART.topPlate, group, 'Top plate', at([0, 0, TOP]));
  const lowerZ = TOP - PLATE - GAP;

  // The two plates, eight standoffs between them.
  const posts = FRAME_POSTS.map((p, i) => {
    const post = asm.fixed(STANDOFF, group, `Frame standoff ${i + 1}`, at([p[0], p[1], lowerZ]), `${topPlate}.post_${i + 1}`, 'top');
    asm.screw('m3x8', `${topPlate}.post_screw_${i + 1}`, group);
    return post;
  });
  const bottomPlate = asm.fixed(PART.bottomPlate, group, 'Bottom plate', at([0, 0, lowerZ]), `${posts[0]}.bottom`, 'post_1');
  FRAME_POSTS.forEach((_, i) => asm.screw('m3x8', `${bottomPlate}.post_screw_${i + 1}`, group));

  const battery = asm.fixed(BATTERY, electronics, 'Battery', at([0, 0, lowerZ]), `${bottomPlate}.battery`, 'seat');

  // The controller board, on four standoffs above the top plate.
  const lifts = BOARD_POSTS.map((p, i) => {
    const post = asm.fixed(STANDOFF, electronics, `Board standoff ${i + 1}`, at([p[0], p[1], TOP]), `${topPlate}.board_post_${i + 1}`, 'bottom');
    asm.screw('m3x8', `${topPlate}.board_screw_${i + 1}`, electronics);
    return post;
  });
  // The controller board is not modelled here: it is the board its PCB makes (brief 181) — its outline, its stack and its
  // chassis holes are said first, then it is put into the robot as that module and stood on its standoffs.
  run({ type: 'pcb.board', width: BOARD.width, height: BOARD.height });
  run({ type: 'pcb.outline.set', outline: { corner: BOARD.corner } });
  run({ type: 'pcb.configure', boardId: 'PCB1', configuration: {
    units: 'mm',
    stackup: { copperLayers: 2, thickness: BOARD.thickness, copperThickness: .07, solderMaskColor: 'green' },
    rules: { signalWidth: .25, powerWidth: 1, clearance: .25, edgeClearance: .5, viaDrill: 1.2, viaDiameter: 1.9 },
    holes: BOARD_POSTS.map(([x, y], i) => ({ id: 'CHASSIS' + (i + 1), at: [x + BOARD.width / 2, BOARD.height / 2 - y], diameter: M3.close })),
  } });
  const board = run({ type: 'board.place', boardId: 'PCB1', assemblyId: electronics, name: 'Controller board', position: [0, 0, TOP + BOARD.lift] }).partId as string;
  // Nothing is screwed into the board from above here: the studs of the cover's standoffs go through its holes and hold it (covers.ts).
  asm.mate(`${lifts[0]}.top`, `${board}.${holePort('CHASSIS1', 'bottom')}`, { expect: at([0, 0, TOP + BOARD.lift]) });

  // Camera mast at the nose, the camera looking forward (+X).
  const mast = asm.fixed(PART.mast, electronics, 'Camera mast', at([MAST.x, 0, TOP]), `${topPlate}.mast`, 'base');
  for (const n of [1, 2]) asm.nut(asm.screw('m3x12', `${mast}.screw_${n}`, electronics), nutAt(4 + PLATE), electronics);
  const camera = asm.fixed(CAMERA, electronics, 'Camera', frame([0, 1, 0], [0, 0, 1], [1, 0, 0], [MAST.x + 13, 0, TOP + MAST.cameraZ]), `${mast}.camera`, 'back');
  for (const n of [1, 2, 3, 4]) asm.nut(asm.screw('m2x10', `${camera}.hole${n}`, electronics), 1 + 3 + 4 + 0.8, electronics, { module: 'fastener.nut.hex-m2' });

  return { group, electronics, topPlate, bottomPlate, board, battery };
}

/** A servo held by four screws through its tabs, with nuts behind `stack` mm of tab and flange. */
function servoScrews(asm: Assembler, servo: string, group: string): void {
  for (const n of [1, 2, 3, 4]) asm.nut(asm.screw('m3x10', `${servo}.hole${n}`, group), TAB_ON_PLATE, group);
}

/** The five screws that hold a part to a horn: a long one into the servo shaft, four short ones into the horn. */
function hornScrews(asm: Assembler, part: string, prefix: string, group: string, around: string): void {
  asm.screw('m3x10', `${part}.${prefix}_c`, group);
  for (const n of [1, 2, 3, 4]) asm.screw(around, `${part}.${prefix}_${n}`, group);
}

export interface Leg {
  id: string;
  group: string;
  servos: { coxa: string; femur: string; tibia: string };
  /** The bodies of the leg, hip to knee: what a wire is tied to on its way to the body. */
  bracket: string;
  femur: string;
  /** The part that touches the ground. */
  foot: string;
}

export function buildLeg(asm: Assembler, body: Body, leg: LegSpec): Leg {
  const group = asm.group(`Leg ${leg.id} (${leg.label})`);
  const coxaGroup = asm.group('Coxa', group);
  const femurGroup = asm.group('Femur', group);
  const tibiaGroup = asm.group('Tibia', group);
  const L = legFrame(leg);
  const inLeg = (m: Matrix4): Matrix4 => L.clone().multiply(m);
  const knee = COXA + FEMUR;
  /** A horn on a shaft that points along −y: its bolt pattern lies in the leg's XZ plane. */
  const hornAt = (x: number): Matrix4 => inLeg(frame([1, 0, 0], [0, 0, 1], [0, -1, 0], [x, ACROSS.servoTop - SERVO.hub, AXIS_Z]));

  // ── Coxa: the servo in the body, and the bracket that turns on it
  const coxaServo = asm.fixed(SERVO.id, coxaGroup, `${leg.id} coxa servo`, inLeg(at([-SERVO.shaftX, 0, TOP + SERVO.tabTop + SERVO.tabT])), `${body.topPlate}.servo_${leg.id}`, 'face');
  servoScrews(asm, coxaServo, coxaGroup);
  const hornPose = inLeg(at([0, 0, TOP + SERVO.tabTop + SERVO.tabT + SERVO.hub]));
  const coxaHorn = asm.add(HORN.id, coxaGroup, `${leg.id} coxa horn`, hornPose);
  const coxaJoint = asm.mate(`${coxaServo}.shaft`, `${coxaHorn}.bore`, { expect: hornPose });
  const bracket = asm.fixed(PART.bracket, coxaGroup, `${leg.id} coxa bracket`, inLeg(at([0, 0, TOP])), `${coxaHorn}.face`, 'horn');
  hornScrews(asm, bracket, 'horn', coxaGroup, 'm3x8');
  asm.mate(`${bracket}.bearing`, `${asm.add(BEARING.id, coxaGroup, `${leg.id} coxa bearing`)}.outer`);
  // the lower pivot is a screw up through that bearing into the bottom plate
  asm.nut(asm.screw('m3x12', `${body.bottomPlate}.pivot_${leg.id}`, coxaGroup), COXA_PIVOT_NUT, coxaGroup);

  // ── Femur servo, upright in the bracket, shaft along −y at the lower end
  const femurServoPose = inLeg(frame([0, 0, -1], [1, 0, 0], [0, -1, 0], [COXA, ACROSS.servoTop, TOP + BRACKET.servoZ]));
  const femurServo = asm.fixed(SERVO.id, coxaGroup, `${leg.id} femur servo`, femurServoPose, `${bracket}.femur_servo`, 'face');
  servoScrews(asm, femurServo, coxaGroup);
  asm.nut(asm.screw('m3x8', `${bracket}.femur_pivot`, coxaGroup), ACROSS.pivotSeat - ACROSS.wall[0] - M3.nut / 2, coxaGroup, { yaw: leg.dir });

  // ── Femur: a truss of two sides between the femur horn and the tibia horn
  const femurHorn = asm.add(HORN.id, femurGroup, `${leg.id} femur horn`, hornAt(COXA));
  const femurJoint = asm.mate(`${femurServo}.shaft`, `${femurHorn}.bore`, { expect: hornAt(COXA) });
  const femurPose = inLeg(at([COXA, 0, AXIS_Z]));
  const plate = asm.fixed(PART.femurPlate, femurGroup, `${leg.id} femur plate`, femurPose, `${femurHorn}.face`, 'horn');
  hornScrews(asm, plate, 'horn', femurGroup, 'm3x6');
  const truss = asm.fixed(PART.femurFrame, femurGroup, `${leg.id} femur frame`, femurPose, `${plate}.post`, 'post');
  asm.nut(asm.screw('m3x16', `${plate}.post_screw`, femurGroup), 16 - 4.3, femurGroup, { yaw: leg.dir, angle: 30 });
  for (const end of ['hip', 'knee']) asm.mate(`${truss}.bearing_${end}`, `${asm.add(BEARING.id, femurGroup, `${leg.id} ${end} bearing`)}.outer`);
  const kneeHorn = asm.fixed(HORN.id, femurGroup, `${leg.id} tibia horn`, hornAt(knee), `${plate}.knee`, 'face');
  hornScrews(asm, plate, 'knee', femurGroup, 'm3x6');

  // ── Tibia: the servo hangs from the tibia horn and carries the lower leg
  const tibiaServoPose = inLeg(frame([0, 0, 1], [-1, 0, 0], [0, -1, 0], [knee, ACROSS.servoTop, AXIS_Z - SERVO.shaftX]));
  const tibiaServo = asm.add(SERVO.id, tibiaGroup, `${leg.id} tibia servo`, tibiaServoPose);
  const tibiaJoint = asm.mate(`${kneeHorn}.bore`, `${tibiaServo}.shaft`, { expect: tibiaServoPose });
  const tibia = asm.fixed(PART.tibia, tibiaGroup, `${leg.id} tibia`, inLeg(at([knee, 0, AXIS_Z])), `${tibiaServo}.face`, 'servo');
  servoScrews(asm, tibiaServo, tibiaGroup);
  asm.nut(asm.screw('m3x8', `${tibia}.pivot`, tibiaGroup), ACROSS.pivotSeat - ACROSS.wall[0] - M3.nut / 2, tibiaGroup, { yaw: leg.dir });
  const sole: Vec3 = [knee, 0, AXIS_Z - TIBIA + 8];
  const foot = asm.fixed(PART.foot, tibiaGroup, `${leg.id} foot`, inLeg(at(sole)), `${tibia}.foot`, 'seat');

  asm.joint(coxaJoint, `${leg.id} coxa`, TRAVEL.coxa, coxaServo);
  asm.joint(femurJoint, `${leg.id} femur`, TRAVEL.femur, femurServo);
  asm.joint(tibiaJoint, `${leg.id} tibia`, TRAVEL.tibia, tibiaServo);
  return { id: leg.id, group, servos: { coxa: coxaServo, femur: femurServo, tibia: tibiaServo }, bracket, femur: plate, foot };
}

export const buildLegs = (asm: Assembler, body: Body): Leg[] => LEGS.map((leg) => buildLeg(asm, body, leg));
