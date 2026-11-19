import type { Feature } from '../../solid';
import type { Vec2 } from '../../types';
import { BRACKET, GAP, M3, PLATE, SERVO, type LegSpec } from '../hexapod/dims';
import { block, drill, facePort, roundZ, screwSeat } from '../hexapod/kit';
import type { PartInput } from '../hexapod/parts';
import { COLORS, COVER_ANGLES, COVER_POSTS, CRADLE_HOLES, DECK_POSTS, FRAME_POSTS, HUB_HOLES, LEGS, polar } from './dims';
import { HEAD_PART, headParts } from './head';
import { onBed } from './head/shared';

export const PART = {
  topPlate: 'tripod-t2.plate-top',
  bottomPlate: 'tripod-t2.plate-bottom',
  ...HEAD_PART,
} as const;

const PRINTED = { material: 'PETG', process: '3d-print', tolerance: 'c', finish: 'as printed', fill: 0.6 } as const;
const M3_CLEAR = { feature: 'hole', diameter: M3.clear, fit: 'H13', note: 'M3 clearance; check a printed test coupon before assembly.' } as const;
const print = (note: string): PartInput['steps'] => [{ op: 'print', note }, { op: 'deburr', note: 'Remove supports and clean the clearance holes without enlarging the locating surfaces.' }];
const xy = (leg: LegSpec, p: Vec2): Vec2 => {
  const a = leg.dir * Math.PI / 180;
  return [leg.at[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), leg.at[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
};
const onLeg = (leg: LegSpec, features: Feature[], mode?: 'cut'): Feature => ({
  op: 'body', features: [...features, { op: 'rotate', angle: leg.dir }, { op: 'translate', by: [...leg.at, 0] }], ...(mode ? { mode } : {}),
});
const radialBar = (angle: number, r0: number, r1: number, width: number, z: readonly [number, number]): Feature => ({
  op: 'body', features: [block([r0, r1], [-width / 2, width / 2], z), { op: 'rotate', angle }],
});
const through = (at: Vec2, diameter: number = M3.clear): Feature => drill(diameter, [...at, 1], [0, 0, -1], PLATE + 2);

/** Scallops leave each turning coxa bracket clear of the plate, unlike a full circular disc. */
const plateOutline = (coverEars = false): Feature[] => [
  roundZ(54, [0, 0], [-PLATE, 0]),
  ...LEGS.map((leg) => onLeg(leg, [block([-38, 0], [-21, 21], [-PLATE, 0]), roundZ(21, [0, 0], [-PLATE, 0])])),
  ...(coverEars ? COVER_ANGLES.flatMap((a, i) => [radialBar(a, 48, 83, 12, [-PLATE, 0]), roundZ(7, COVER_POSTS[i], [-PLATE, 0])]) : []),
];

const servoHoles: Vec2[] = [-1, 1].flatMap((sx) => [-1, 1].map((sy): Vec2 => [-SERVO.shaftX + sx * SERVO.holeX, sy * SERVO.holeY]));

function topPlate(): PartInput {
  const half = SERVO.L / 2 + 0.4;
  return {
    ...PRINTED, id: PART.topPlate, name: 'T2 upper chassis',
    description: 'Scalloped upper chassis with three servo windows, six shell-post ears and recessed nuts. The three coxa shafts sit at a 75 mm radius; cutaways leave room for the bearing-supported brackets to turn.',
    color: COLORS.frame, print: onBed('+z'), steps: print('Flat, its top face on the bed: the face the servo tabs and cover posts seat on prints flat, and the nut recesses open upward. Insert M3 nuts into the six 1 mm underside recesses before fitting the cover posts.'), tolerances: [M3_CLEAR],
    features: [
      ...plateOutline(true),
      ...LEGS.map((leg) => onLeg(leg, [block([-SERVO.shaftX - half, -SERVO.shaftX + half], [-SERVO.W / 2 - 0.4, SERVO.W / 2 + 0.4], [-PLATE - 1, 1])], 'cut')),
      ...LEGS.flatMap((leg) => servoHoles.map((h) => through(xy(leg, h)))),
      ...FRAME_POSTS.map((p) => through(p)),
      ...COVER_POSTS.map((p) => through(p)),
      ...COVER_POSTS.map((p): Feature => ({ op: 'extrude', sketch: { type: 'polygon', points: Array.from({ length: 6 }, (_, i): Vec2 => [p[0] + 3.35 * Math.cos(i * Math.PI / 3), p[1] + 3.35 * Math.sin(i * Math.PI / 3)]) }, offset: -PLATE - 0.1, height: 1.1, mode: 'cut' })),
      ...DECK_POSTS.map((p) => through(p)), ...HUB_HOLES.map((p) => through(p)),
      through([0, 0], 12),
      ...[60, 180, 300].map((a) => through(polar(26, a), 8)),
    ],
    ports: [
      ...LEGS.map((leg) => facePort(`servo_${leg.id}`, [...xy(leg, [-SERVO.shaftX, 0]), 0], [0, 0, 1], 'Coxa servo mounting-tab seat')),
      ...FRAME_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, -PLATE], [0, 0, -1]), screwSeat(`post_screw_${i + 1}`, [...p, 0], [0, 0, 1])]),
      ...COVER_POSTS.flatMap((p, i) => [facePort(`cover_${i + 1}`, [...p, 0], [0, 0, 1]), facePort(`cover_nut_${i + 1}`, [...p, -3], [0, 0, -1])]),
      ...DECK_POSTS.flatMap((p, i) => [facePort(`deck_${i + 1}`, [...p, 0], [0, 0, 1]), screwSeat(`deck_screw_${i + 1}`, [...p, -PLATE], [0, 0, -1])]),
      facePort('hub', [0, 0, -PLATE], [0, 0, -1]),
      ...HUB_HOLES.map((p, i) => screwSeat(`hub_screw_${i + 1}`, [...p, 0], [0, 0, 1])),
    ],
  };
}

function bottomPlate(): PartInput {
  const pivotSeat = BRACKET.armBottom[1] - 3.1 + PLATE + GAP;
  return {
    ...PRINTED, id: PART.bottomPlate, name: 'T2 lower chassis',
    description: 'Lower chassis supports every coxa opposite its servo horn and holds the separate underbody battery cradle. Three 30 mm frame posts tie it to the upper chassis.',
    color: COLORS.frame, print: onBed('-z'), steps: print('Flat. Check upper/lower post-hole registration before installing the pivots.'), tolerances: [M3_CLEAR, { feature: 'hole', diameter: M3.close, fit: 'H12', note: 'Coxa pivot screw clearance.' }],
    features: [...plateOutline(), ...LEGS.map((leg) => through(leg.at, M3.close)), ...FRAME_POSTS.map((p) => through(p)), ...CRADLE_HOLES.map((p) => through(p))],
    ports: [
      ...FRAME_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, 0], [0, 0, 1]), screwSeat(`post_screw_${i + 1}`, [...p, -PLATE], [0, 0, -1])]),
      ...LEGS.map((leg) => screwSeat(`pivot_${leg.id}`, [...leg.at, pivotSeat], [0, 0, -1])),
      facePort('battery', [0, 0, 0], [0, 0, 1]),
      facePort('battery_cradle', [0, 0, -PLATE], [0, 0, -1]),
      ...CRADLE_HOLES.map((p, i) => screwSeat(`cradle_screw_${i + 1}`, [...p, 0], [0, 0, 1])),
    ],
  };
}


export const tripodParts = (): PartInput[] => [topPlate(), bottomPlate(), ...headParts()];
