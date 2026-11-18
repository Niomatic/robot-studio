import type { Feature } from '../../solid';
import type { FeatureTolerance, MakingStep, MechPort, PartGroup, ToleranceClass, Vec2, Vec3 } from '../../types';
import { ACROSS, BEARING, BOARD, BOARD_POSTS, BODY_OUTLINE, BRACKET, COLORS, COVER, COXA, FEMUR, FEMUR_POST, FRAME_POSTS, GAP, HORN, LEGS, LOBE, M3, MAST, ON_BOARD, PLATE, SERVO, TIBIA, TOP, type BoardSite, type LegSpec } from './dims';
import { barXZ, block, drill, facePort, inset, nutPocket, roundY, roundZ, screwSeat } from './kit';
import { h1CarrierDrills } from './pcbLayout';

/**
 * The parts of the reference hexapod that are made rather than bought, each as a feature
 * list for the CAD kernel plus the ports the assembly mates them by. Hole tables are
 * written once and used for both: the hole in the solid and the port a screw goes into.
 */

export const PART = {
  topPlate: 'hexapod.plate-top',
  bottomPlate: 'hexapod.plate-bottom',
  bracket: 'hexapod.coxa-bracket',
  femurPlate: 'hexapod.femur-plate',
  femurFrame: 'hexapod.femur-frame',
  tibia: 'hexapod.tibia',
  foot: 'hexapod.foot',
  board: 'hexapod.controller-board',
  mast: 'hexapod.camera-mast',
  cover: 'hexapod.top-cover',
  coverLine: 'hexapod.cover-line',
} as const;

export interface PartInput {
  id: string;
  name: string;
  description: string;
  material: 'PETG' | 'TPU' | 'FR-4';
  process: '3d-print' | 'pcb' | 'other';
  /** How it is made, step by step: its route (core/making.ts). The circuit board has none — a board house makes it from its fabrication files. */
  steps?: MakingStep[];
  /** What else the maker has to know, that is no step of its making. */
  note?: string;
  /** How exact it has to be: the general class of its drawing, and the features that carry a tolerance of their own. */
  tolerance?: ToleranceClass;
  tolerances?: FeatureTolerance[];
  /** Its surface, in words. */
  finish?: string;
  color: string;
  features: Feature[];
  ports: MechPort[];
  /** Only for materials whose density Robot Studio does not know. */
  mass_g?: number;
  /** Share of the volume that is plastic once printed (walls plus infill). */
  fill?: number;
  /** Its standard group, when a made part is not structure (core/groups.ts). */
  group?: PartGroup;
}

/** How every structural part is printed; each adds how it lies on the bed, and what is pressed into it afterwards. */
const PRINT = '0.2 mm layers, 4 perimeters, 40 % gyroid infill.';
const printed = (how: string, ...then: MakingStep[]): MakingStep[] => [{ op: 'print', note: `${PRINT} ${how}` }, ...then];
/** About what that recipe leaves of a small structural part — an estimate; weigh a print to refine it. */
const PRINT_FILL = 0.6;
const THROUGH = PLATE + 2;

/**
 * What the drawings of the printed parts say. Their general class is coarse — what an FDM
 * printer holds without care. The holes a screw passes through are toleranced as ISO 273
 * tolerances its clearance holes (the close series H12, the medium series H13), and a
 * bearing seat is asked undersize: the F693ZZ (outer ring Ø8 0 / −0.008) is pressed in.
 */
const PRINTED = { tolerance: 'c', finish: 'as printed' } as const;
const M3_CLEAR: FeatureTolerance = { feature: 'hole', diameter: M3.clear, fit: 'H13', note: 'M3 clearance' };
const M3_CLOSE: FeatureTolerance = { feature: 'hole', diameter: M3.close, fit: 'H12', note: 'M3 close clearance' };
const BEARING_SEAT: FeatureTolerance = { feature: 'hole', diameter: BEARING.od, limits: [-0.05, -0.15], note: 'press fit for F693ZZ' };

/** A point given in a leg's frame, in the robot's XY plane. */
function legXY(leg: LegSpec, x: number, y: number): Vec2 {
  const a = (leg.dir * Math.PI) / 180;
  return [leg.at[0] + x * Math.cos(a) - y * Math.sin(a), leg.at[1] + x * Math.sin(a) + y * Math.cos(a)];
}

/** Features written in a leg's frame, moved to where that leg is. */
const onLeg = (leg: LegSpec, features: Feature[], mode?: 'cut'): Feature => ({
  op: 'body',
  features: [...features, { op: 'rotate', angle: leg.dir }, { op: 'translate', by: [leg.at[0], leg.at[1], 0] }],
  ...(mode ? { mode } : {}),
});

/** A hole down through a plate whose top face is z = 0. */
const through = (diameter: number, xy: Vec2): Feature => drill(diameter, [xy[0], xy[1], 1], [0, 0, -1], THROUGH);

/** The four mounting holes of a coxa servo, in the leg frame. */
const SERVO_HOLES: Vec2[] = [-1, 1].flatMap((sx) => [-1, 1].map((sy): Vec2 => [-SERVO.shaftX + sx * SERVO.holeX, sy * SERVO.holeY]));

/** Both plates share one outline: the central body and a round-ended mount reaching out to each coxa axis. */
const plateOutline = (): Feature[] => [
  { op: 'extrude', sketch: { type: 'polygon', points: BODY_OUTLINE }, height: PLATE, offset: -PLATE },
  ...LEGS.map((leg) => onLeg(leg, [block([-59, 0], [-LOBE, LOBE], [-PLATE, 0]), roundZ(LOBE, [0, 0], [-PLATE, 0])])),
];

function topPlate(): PartInput {
  const window = SERVO.L / 2 + 0.4;
  return {
    id: PART.topPlate,
    name: 'Top plate',
    description: 'Upper body plate. The six coxa servos hang through it by their mounting tabs; the controller board stands above it on four standoffs.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print flat, top face down.'),
    ...PRINTED,
    tolerances: [M3_CLEAR],
    color: COLORS.frame,
    features: [
      ...plateOutline(),
      ...LEGS.map((leg) => onLeg(leg, [block([-SERVO.shaftX - window, -SERVO.shaftX + window], [-SERVO.W / 2 - 0.4, SERVO.W / 2 + 0.4], [-PLATE - 1, 1])], 'cut')),
      ...LEGS.flatMap((leg) => SERVO_HOLES.map((h) => through(M3.clear, legXY(leg, h[0], h[1])))),
      // servo leads come up through these to the driver boards
      ...LEGS.map((leg) => through(9, legXY(leg, -46, 0))),
      ...[...FRAME_POSTS, ...BOARD_POSTS, [MAST.x - 4, 8] as Vec2, [MAST.x - 4, -8] as Vec2].map((p) => through(M3.clear, p)),
      block([-11, 11], [-12, 12], [-PLATE - 1, 1], 'cut'),
    ],
    ports: [
      ...LEGS.map((leg) => facePort(`servo_${leg.id}`, [...legXY(leg, -SERVO.shaftX, 0), 0], [0, 0, 1], `Seat of the ${leg.label} coxa servo`)),
      ...FRAME_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [p[0], p[1], -PLATE], [0, 0, -1]), screwSeat(`post_screw_${i + 1}`, [p[0], p[1], 0], [0, 0, 1])]),
      ...BOARD_POSTS.flatMap((p, i) => [facePort(`board_post_${i + 1}`, [p[0], p[1], 0], [0, 0, 1]), screwSeat(`board_screw_${i + 1}`, [p[0], p[1], -PLATE], [0, 0, -1])]),
      facePort('mast', [MAST.x, 0, 0], [0, 0, 1], 'Camera mast'),
      facePort('ubec_1', [-35, 0, 0], [0, 0, 1]),
      facePort('ubec_2', [35, 0, 0], [0, 0, 1]),
    ],
  };
}

function bottomPlate(): PartInput {
  // Seat of each pivot screw: the lower face of the bearing in the bracket's bottom arm, below this plate.
  const pivotSeat = BRACKET.armBottom[1] - (BEARING.width - BEARING.flange) + PLATE + GAP;
  return {
    id: PART.bottomPlate,
    name: 'Bottom plate',
    description: 'Lower body plate. It carries the battery and the lower pivot of each coxa joint, so every leg is held above and below.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print flat.'),
    ...PRINTED,
    tolerances: [M3_CLOSE, M3_CLEAR],
    color: COLORS.frame,
    features: [
      ...plateOutline(),
      ...LEGS.map((leg) => through(M3.close, leg.at)),
      ...FRAME_POSTS.map((p) => through(M3.clear, p)),
      // slots for the battery strap, and windows under the pack
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => block([sx * 20 - 10, sx * 20 + 10], [sy * 26 - 1.75, sy * 26 + 1.75], [-PLATE - 1, 1], 'cut'))),
      ...[-46, 0, 46].map((x): Feature => ({ op: 'extrude', sketch: { type: 'rect', width: 36, height: 22, radius: 6, at: [x, 0] }, height: THROUGH, offset: -PLATE - 1, mode: 'cut' })),
    ],
    ports: [
      ...FRAME_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [p[0], p[1], 0], [0, 0, 1]), screwSeat(`post_screw_${i + 1}`, [p[0], p[1], -PLATE], [0, 0, -1])]),
      ...LEGS.map((leg) => screwSeat(`pivot_${leg.id}`, [leg.at[0], leg.at[1], pivotSeat], [0, 0, -1])),
      facePort('battery', [0, 0, 0], [0, 0, 1]),
    ],
  };
}

/** Screw seats for a horn: one in the middle, four around it. `spread` lists the two in-plane axes of the pattern. */
function hornSeats(prefix: string, centre: Vec3, u: Vec3, v: Vec3, outward: Vec3): MechPort[] {
  const offset = (axis: Vec3, k: number): Vec3 => [centre[0] + axis[0] * k, centre[1] + axis[1] * k, centre[2] + axis[2] * k];
  return [
    screwSeat(`${prefix}_c`, centre, outward),
    screwSeat(`${prefix}_1`, offset(u, HORN.bolt), outward),
    screwSeat(`${prefix}_2`, offset(u, -HORN.bolt), outward),
    screwSeat(`${prefix}_3`, offset(v, HORN.bolt), outward),
    screwSeat(`${prefix}_4`, offset(v, -HORN.bolt), outward),
  ];
}

/** The five holes of a horn pattern drilled from `ports` (their seats), `depth` deep. */
const hornHoles = (ports: MechPort[], depth: number): Feature[] =>
  ports.map((p, i) => drill(i === 0 ? M3.clear : M3.close, p.position, [-p.axis[0], -p.axis[1], -p.axis[2]], depth));

/** Window and screw holes for a servo standing in a flange that lies in the XZ plane, its case centred on (x, z). */
function servoFlangeCuts(x: number, z: number): Feature[] {
  const [y0, y1] = ACROSS.flange;
  return [
    block([x - SERVO.W / 2 - 0.4, x + SERVO.W / 2 + 0.4], [y0 - 1, y1 + 1], [z - SERVO.L / 2 - 0.4, z + SERVO.L / 2 + 0.4], 'cut'),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => drill(M3.clear, [x + sx * SERVO.holeY, y1, z + sz * SERVO.holeX], [0, -1, 0], y1 - y0 + 1))),
  ];
}

/** Hole and captive-nut pocket for a pivot screw coming through the back wall at (x, z). */
function pivotCuts(x: number, z: number): Feature[] {
  const [y0, y1] = ACROSS.wall;
  return [drill(M3.close, [x, y1, z], [0, -1, 0], y1 - y0 + 0.5), nutPocket(M3.nutAcrossFlats + 0.3, [x, z], [y0 - 0.1, y0 + M3.nut + 0.1])];
}

function coxaBracket(): PartInput {
  const { armTop, armBottom, armHalfWidth: w, web, reach, axisZ, servoZ } = BRACKET;
  const horn = hornSeats('horn', [0, 0, armTop[1]], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const wallTop = axisZ + 21;
  return {
    id: PART.bracket,
    name: 'Coxa bracket',
    description:
      'Joins a leg to the body. Its two arms reach over the coxa servo horn and under the bottom plate, so the leg turns on the servo above and on a bearing below; the outer side holds the femur servo upright and gives the femur its far-side pivot.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print with the web on the bed.', { op: 'insert', note: 'An M3 nut into the pocket behind the femur pivot, before the servo is fitted.' }),
    ...PRINTED,
    tolerances: [BEARING_SEAT, M3_CLOSE, M3_CLEAR],
    color: COLORS.bracket,
    features: [
      block([0, web[1]], [-w, w], armTop),
      roundZ(w, [0, 0], armTop),
      block([0, web[1]], [-w, w], armBottom),
      roundZ(w, [0, 0], armBottom),
      block(web, [-w, ACROSS.wall[1]], [armBottom[0], armTop[1]]),
      // the flange the femur servo is screwed to, and the wall behind the servo that carries its pivot
      block([web[0] + 2, reach], ACROSS.flange, [servoZ - 31, servoZ + 31]),
      block([web[0] + 2, reach], ACROSS.wall, [servoZ - 31, wallTop]),
      ...servoFlangeCuts(COXA, servoZ),
      ...pivotCuts(COXA, axisZ),
      ...hornHoles(horn, armTop[1] - armTop[0] + 0.5),
      drill(BEARING.od, [0, 0, armBottom[1]], [0, 0, -1], armBottom[1] - armBottom[0] + 0.5),
      { op: 'fillet', radius: 6, edges: { direction: 'Y', near: [reach, ACROSS.flange[0] + 2, servoZ + 31] } },
      { op: 'fillet', radius: 6, edges: { direction: 'Y', near: [reach, ACROSS.flange[0] + 2, servoZ - 31] } },
      { op: 'fillet', radius: 6, edges: { direction: 'Y', near: [reach, ACROSS.wall[0] + 2, wallTop] } },
      { op: 'fillet', radius: 6, edges: { direction: 'Y', near: [reach, ACROSS.wall[0] + 2, servoZ - 31] } },
    ],
    ports: [
      facePort('horn', [0, 0, armTop[0]], [0, 0, -1], 'Sits on the coxa servo horn'),
      ...horn,
      { id: 'bearing', kind: 'bore', position: [0, 0, armBottom[1] + BEARING.flange - BEARING.width / 2], axis: [0, 0, -1], diameter: BEARING.od, note: 'Lower coxa pivot, flange up' },
      facePort('femur_servo', [COXA, ACROSS.flange[0], servoZ], [0, -1, 0], 'Tabs of the femur servo'),
      screwSeat('femur_pivot', [COXA, ACROSS.pivotSeat, axisZ], [0, 1, 0]),
    ],
  };
}

/** The truss both femur sides share, spanning `y`: a boss at each joint, a chord between them and two rising to the post. */
function femurTruss(y: readonly [number, number]): Feature[] {
  const post: Vec2 = [FEMUR_POST.x, FEMUR_POST.z];
  return [roundY(13, [0, 0], y), roundY(12, [FEMUR, 0], y), roundY(9, post, y), block([0, FEMUR], y, [-5, 5]), barXZ([0, 0], post, 11, y), barXZ(post, [FEMUR, 0], 11, y)];
}

function femurPlate(): PartInput {
  const [y0, y1] = ACROSS.plateA;
  const hip = hornSeats('horn', [0, y0, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0]);
  const knee = hornSeats('knee', [FEMUR, y0, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0]);
  const post: Vec3 = [FEMUR_POST.x, y0, FEMUR_POST.z];
  return {
    id: PART.femurPlate,
    name: 'Femur plate (drive side)',
    description: 'Drive side of the femur: bolted to the femur servo horn at one end and to the tibia servo horn at the other, and screwed to the femur frame through the post.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print flat.'),
    ...PRINTED,
    tolerances: [M3_CLOSE, M3_CLEAR],
    color: COLORS.accent,
    features: [...femurTruss(ACROSS.plateA), ...hornHoles([...hip, ...knee], y1 - y0 + 0.5), drill(M3.clear, post, [0, 1, 0], y1 - y0 + 0.5)],
    ports: [
      facePort('horn', [0, y1, 0], [0, 1, 0], 'Sits on the femur servo horn'),
      ...hip,
      facePort('knee', [FEMUR, y1, 0], [0, 1, 0], 'Carries the tibia servo horn'),
      ...knee,
      facePort('post', [post[0], y1, post[2]], [0, 1, 0]),
      screwSeat('post_screw', post, [0, -1, 0]),
    ],
  };
}

function femurFrame(): PartInput {
  const [y0, y1] = ACROSS.plateB;
  const { x, z, radius } = FEMUR_POST;
  const postEnd = ACROSS.plateA[1];
  // The post screw (M3 × 16 from the drive side) ends in a nut dropped into this slot.
  const nutY = postEnd + 16 - PLATE - 4.3;
  return {
    id: PART.femurFrame,
    name: 'Femur frame (bearing side)',
    description: 'Bearing side of the femur with the post that ties the two sides together. A flanged bearing at each end runs on the pivot screws of the coxa bracket and of the tibia.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print with the plate on the bed, post up.', { op: 'insert', on: [{ feature: 'hole', diameter: BEARING.od }], note: 'The two F693ZZ bearings, from the inside, flange first.' }),
    ...PRINTED,
    tolerances: [BEARING_SEAT, M3_CLOSE],
    color: COLORS.accent,
    features: [
      ...femurTruss(ACROSS.plateB),
      roundY(radius, [x, z], [postEnd, y0 + 1]),
      ...[0, FEMUR].map((bx) => drill(BEARING.od, [bx, y1, 0], [0, -1, 0], y1 - y0 + 0.5)),
      drill(M3.close, [x, postEnd, z], [0, 1, 0], 14),
      block([x - 2.9, x + 2.9], [nutY - M3.nut / 2 - 0.1, nutY + M3.nut / 2 + 0.1], [z - 3.5, z + radius + 1], 'cut'),
    ],
    ports: [
      facePort('post', [x, postEnd, z], [0, -1, 0], 'End of the post, against the femur plate'),
      { id: 'bearing_hip', kind: 'bore', position: [0, ACROSS.bearing, 0], axis: [0, 1, 0], diameter: BEARING.od },
      { id: 'bearing_knee', kind: 'bore', position: [FEMUR, ACROSS.bearing, 0], axis: [0, 1, 0], diameter: BEARING.od },
    ],
  };
}

/** Outline of the tibia blade in its XZ plane, top edge under the servo cradle, down to the peg the foot pushes onto. */
const BLADE: Vec2[] = [[-14, -43], [14, -43], [17, -62], [15, -86], [10, -102], [6, -112], [-6, -112], [-7.5, -100], [-9, -84], [-11.5, -62]];
const BLADE_WINDOW: Vec2[] = [[-7, -51], [8, -51], [11, -62], [9.5, -84], [-3.5, -84], [-6.5, -62]];
/** The blade ends here; the foot covers the rest of the way to the ground. */
const BLADE_END = -112;

function tibia(): PartInput {
  const servoZ = -SERVO.shaftX;
  const box: readonly [number, number] = [ACROSS.flange[0], ACROSS.wall[1]];
  return {
    id: PART.tibia,
    name: 'Tibia',
    description: 'Lower leg. The tibia servo stands in the cradle at the top with its horn bolted to the femur; the blade below ends in a peg for the foot.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print on its side (blade flat on the bed) for strength along the leg.', { op: 'insert', note: 'An M3 nut into the pocket behind the pivot, before the servo is fitted.' }),
    ...PRINTED,
    tolerances: [M3_CLOSE, M3_CLEAR],
    color: COLORS.bracket,
    features: [
      block([-14, 14], ACROSS.flange, [-45, 21]),
      block([-14, 14], ACROSS.wall, [-45, 14]),
      block([-14, 14], box, [-45, -41]),
      block([SERVO.W / 2 + 0.6, 14], box, [-45, 14]),
      ...servoFlangeCuts(0, servoZ),
      ...pivotCuts(0, 0),
      { op: 'extrude', sketch: { type: 'polygon', points: BLADE }, plane: 'XZ', offset: -5, height: 10 },
      { op: 'extrude', sketch: { type: 'polygon', points: BLADE_WINDOW }, plane: 'XZ', offset: -6, height: 12, mode: 'cut' },
      roundZ(3, [0, 0], [BLADE_END - 10, BLADE_END + 0.5]),
    ],
    ports: [
      facePort('servo', [0, ACROSS.flange[0], servoZ], [0, -1, 0], 'Tabs of the tibia servo'),
      screwSeat('pivot', [0, ACROSS.pivotSeat, 0], [0, 1, 0]),
      facePort('foot', [0, 0, BLADE_END], [0, 0, -1]),
    ],
  };
}

function foot(): PartInput {
  // A ball flattened on top, with a socket for the tibia peg; its sole is TIBIA below the knee axis.
  const radius = 8;
  const top = TIBIA + BLADE_END - radius;
  return {
    id: PART.foot,
    name: 'Foot',
    description: 'Soft foot that pushes onto the tibia peg: grip on smooth floors and a little give at every step.',
    material: 'TPU',
    process: '3d-print',
    fill: 0.5,
    steps: [{ op: 'print', note: 'TPU 95A: 3 perimeters, 20 % infill. Print with the socket up.' }],
    ...PRINTED,
    tolerances: [{ feature: 'hole', diameter: 6, limits: [0, -0.2], note: 'push fit on the tibia peg' }],
    color: COLORS.foot,
    features: [{ op: 'sphere', radius }, block([-radius, radius], [-radius, radius], [top, radius + 1], 'cut'), drill(6, [0, 0, top], [0, 0, -1], 10)],
    ports: [facePort('seat', [0, 0, top], [0, 0, 1])],
  };
}

function controllerBoard(): PartInput {
  const { width, height, thickness } = BOARD;
  return {
    id: PART.board,
    name: 'Controller board (PCB)',
    description: 'The carrier substrate with the same sourced module interface drills and chassis posts as the PCB sample. Electrical copper and vias are shown in the PCB workspace; manufacture from its Gerbers.',
    material: 'FR-4',
    process: 'pcb',
    note: 'Manufacture PCB1 from its reviewed Gerber/Excellon fabrication package and canonical PCB engineering specification: two-layer FR-4, 1.6 mm, nominal 2 oz copper. Finished copper/plating, etch and finished-hole tolerances are specified there. This mechanical substrate preserves the interface and chassis drills for assembly clearance; it excludes copper and routed vias and is not the fabrication master.',
    color: COLORS.board,
    group: 'electronics',
    mass_g: Math.round(width * height * thickness * 1.85e-3),
    // Its corners rounded as the PCB's outline is (brief 160).
    features: [{ op: 'extrude', sketch: { type: 'rect', width, height, radius: BOARD.corner }, height: thickness }, ...h1CarrierDrills().map((hole) => drill(hole.diameter, [...hole.at, thickness + 1], [0, 0, -1], thickness + 2))],
    ports: [
      ...BOARD_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [p[0], p[1], 0], [0, 0, -1]), screwSeat(`screw_${i + 1}`, [p[0], p[1], thickness], [0, 0, 1])]),
      // What stands on the board over each of its holes: the standoffs of the top cover.
      ...BOARD_POSTS.map((p, i) => facePort(`cover_post_${i + 1}`, [p[0], p[1], thickness], [0, 0, 1])),
      ...(Object.keys(ON_BOARD) as BoardSite[]).map((site) => facePort(`site_${site}`, [ON_BOARD[site].at[0], ON_BOARD[site].at[1], thickness], [0, 0, 1], ON_BOARD[site].name)),
    ],
  };
}

/** Camera Module 3 mounting holes, as seen from the front of the mast: across (y) and up from the camera centre (z). */
const CAMERA_HOLES: Vec2[] = [[-10.5, -9.93], [10.5, -9.93], [-10.5, 2.57], [10.5, 2.57]];

function cameraMast(): PartInput {
  const z = MAST.cameraZ;
  return {
    id: PART.mast,
    name: 'Camera mast',
    description: 'Holds the camera at the front of the body, looking forward, with room behind the board for its ribbon connector.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed("Print with the upright's back on the bed."),
    ...PRINTED,
    // ISO 273 gives an M2 screw a close clearance hole of 2.2 mm.
    tolerances: [{ feature: 'hole', diameter: 2.2, fit: 'H12', note: 'M2 close clearance' }, M3_CLEAR],
    color: COLORS.bracket,
    features: [
      block([-10, 10], [-14, 14], [0, 4]),
      block([6, 10], [-14, 14], [0, 38]),
      { op: 'extrude', sketch: { type: 'polygon', points: [[-8, 3], [7, 3], [7, 30]] }, plane: 'XZ', offset: -2, height: 4 },
      ...CAMERA_HOLES.map((h): Feature => ({ op: 'cylinder', radius: 2, height: 3.5, base: [9.5, h[0], z + h[1]], axis: [1, 0, 0] })),
      ...CAMERA_HOLES.map((h) => drill(2.2, [13, h[0], z + h[1]], [-1, 0, 0], 7.5)),
      ...[-8, 8].map((y) => drill(M3.clear, [-4, y, 4], [0, 0, -1], 4.5)),
    ],
    ports: [facePort('base', [0, 0, 0], [0, 0, -1]), screwSeat('screw_1', [-4, 8, 4], [0, 0, 1]), screwSeat('screw_2', [-4, -8, 4], [0, 0, 1]), facePort('camera', [13, 0, z], [1, 0, 0], 'Back of the camera board')],
  };
}

/** The cover's outline moved in by `by`, as a slab from z[0] to z[1]: the line of the cover lies between two of these. */
const coverSlab = (by: number, z: readonly [number, number], mode?: 'cut'): Feature => ({
  op: 'extrude',
  sketch: { type: 'polygon', points: inset(COVER.outline, by) },
  offset: z[0],
  height: z[1] - z[0],
  ...(mode ? { mode } : {}),
});

/** A point of the line, to mate the two parts by: on the left side of the cover, in the middle of the line's width. */
const LINE_AT: Vec2 = [0, Math.max(...COVER.outline.map((p) => p[1])) - COVER.line.inset - COVER.line.width / 2];

function topCover(): PartInput {
  const { wall, rim, bevel, vent, line } = COVER;
  // Hexagonal vents in honeycomb order: every other column half a pitch across.
  const corner = vent.size / 2 / Math.cos(Math.PI / 6);
  const vents = vent.over.flatMap(([cx, cy]) =>
    Array.from({ length: vent.columns }, (_, c) => c).flatMap((c) =>
      Array.from({ length: c % 2 ? vent.rows - 1 : vent.rows }, (_, r): Feature => {
        const x = cx + (c - (vent.columns - 1) / 2) * vent.pitch * Math.cos(Math.PI / 6);
        const y = cy + (r - ((c % 2 ? vent.rows - 1 : vent.rows) - 1) / 2) * vent.pitch;
        const points = Array.from({ length: 6 }, (_, i): Vec2 => [x + corner * Math.cos((i * Math.PI) / 3), y + corner * Math.sin((i * Math.PI) / 3)]);
        return { op: 'extrude', sketch: { type: 'polygon', points }, offset: -1, height: wall + 2, mode: 'cut' };
      }),
    ),
  );
  return {
    id: PART.cover,
    name: 'Top cover',
    description:
      'A low canopy over the controller board: it keeps fingers, dust and stray leads off the electronics and gives the robot its back. It carries nothing and drives nothing — the robot works without it — and it stays clear of every leg in every pose. Hexagonal vents sit over the two computers; a line in the accent colour is inlaid round its top.',
    material: 'PETG',
    process: '3d-print',
    fill: PRINT_FILL,
    steps: printed('Print upside down, the roof on the bed: no supports.'),
    ...PRINTED,
    tolerances: [M3_CLEAR],
    color: COLORS.cover,
    group: 'cover',
    features: [
      { op: 'extrude', sketch: { type: 'polygon', points: COVER.outline }, offset: -rim, height: rim + wall },
      { op: 'chamfer', distance: bevel, edges: { plane: 'XY', at: wall } },
      { op: 'shell', thickness: wall, open: 'XY', at: -rim },
      // The groove of the line: the roof is taken down inside its outer edge and put back inside its inner one.
      coverSlab(line.inset, [wall - line.depth, wall + 1], 'cut'),
      coverSlab(line.inset + line.width, [wall - line.depth, wall]),
      ...vents,
      ...BOARD_POSTS.map((p) => drill(M3.clear, [p[0], p[1], wall + 1], [0, 0, -1], wall + 2)),
    ],
    ports: [
      ...BOARD_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [p[0], p[1], 0], [0, 0, -1]), screwSeat(`screw_${i + 1}`, [p[0], p[1], wall], [0, 0, 1])]),
      facePort('line', [LINE_AT[0], LINE_AT[1], wall - line.depth], [0, 0, 1], 'Floor of the groove the line sits in'),
      facePort('antenna_mount', [-92, 0, 0], [0, 0, -1], 'Adhesive antenna on the rear roof underside, outside the carrier copper and clear of the shell rim'),
    ],
  };
}

function coverLine(): PartInput {
  const { depth, inset: from, width } = COVER.line;
  return {
    id: PART.coverLine,
    name: 'Cover line',
    description: 'The accent line of the top cover: a thin ring pressed into the groove round its roof, flush with it. Looks only.',
    material: 'PETG',
    process: '3d-print',
    fill: 1,
    steps: [{ op: 'print', note: 'In the accent colour: 0.2 mm layers, four layers flat on the bed.' }],
    note: 'A drop of glue in the groove of the cover holds it.',
    ...PRINTED,
    color: COLORS.accent,
    group: 'cover',
    // A tenth of a millimetre narrower than its groove on either side: it goes in by hand.
    features: [coverSlab(from + 0.1, [0, depth]), coverSlab(from + width - 0.1, [-1, depth + 1], 'cut')],
    ports: [facePort('seat', [LINE_AT[0], LINE_AT[1], 0], [0, 0, -1])],
  };
}

/** Every made part of the hexapod, ready to be built by the kernel. */
export const hexapodParts = (): PartInput[] => [topPlate(), bottomPlate(), coxaBracket(), femurPlate(), femurFrame(), tibia(), foot(), controllerBoard(), cameraMast(), topCover(), coverLine()];

/** Height of the top plate's top face — the level every body part is placed from. */
export const TOP_Z = TOP;
