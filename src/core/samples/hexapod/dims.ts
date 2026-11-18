/**
 * Reference hexapod — every dimension in one place (mm, degrees).
 *
 * Robot frame: X forward, Y left, Z up, the ground at z = 0.
 * Leg frame: origin on the coxa axis at ground level, x pointing outward along the leg,
 * y to the leg's left, z up. Every leg is the same leg, turned about Z.
 *
 * Sources for the proportions (sections 1.1 / 2b of AGENTS.md record the research):
 * Lynxmotion Phoenix 29 / 76 / 106 mm, PhantomX 52 / 66 / 133 mm and Freenove 33 / 90 / 110 mm
 * coxa / femur / tibia; the classic bracket hexapods pivot the far side of each joint on a
 * 3 × 8 × 4 mm flanged bearing. A 2.2 kg robot on three legs loads a femur joint with about
 * 1.1 kgf × 8 cm ≈ 9 kg·cm: half the stall torque of the DS3218 used here, too much for an MG996R.
 */

/** DS3218 as modelled in the catalog (origin: centre of the top face, shaft along +Z). */
export const SERVO = { id: 'motor.servo.ds3218', L: 40, W: 20, H: 40.4, tabSpan: 54.5, tabTop: 10, tabT: 2.5, shaftX: 10, hub: 5, holeX: 24.75, holeY: 5 } as const;
/** 25T disc horn: 6 mm from the root of the spline to its outer face, four M3 holes 7 mm from the centre. */
export const HORN = { id: 'transmission.horn.servo-25t-disc', height: 6, bolt: 7 } as const;
/** F693ZZ: 3 × 8 × 4 with a 0.9 mm flange. */
export const BEARING = { id: 'bearing.ball.f693zz', od: 8, width: 4, flange: 0.9 } as const;

export const M3 = { clear: 3.4, close: 3.2, nut: 2.4, nutAcrossFlats: 5.5 } as const;

/** Leg segment lengths, axis to axis; the tibia down to the sole of the foot. */
export const COXA = 40;
export const FEMUR = 80;
export const TIBIA = 125;

export const PLATE = 4;
/** Distance between the two body plates = length of the standoffs. */
export const GAP = 30;
/** Height of the top face of the top plate. The femur axis sits at body mid-height, one tibia above the ground. */
export const TOP = TIBIA + PLATE + GAP / 2;
export const AXIS_Z = TOP - PLATE - GAP / 2;

/** Radius of the round plate lobe each coxa servo sits in; the coxa bracket swings around it. */
export const LOBE = 21;

/**
 * Where things sit across a leg (leg y). The servo horns are on the −y side, which makes
 * positive joint values lift the femur and swing the foot outward.
 */
export const ACROSS = {
  servoTop: -17.5,
  hornFace: -28.5,
  plateA: [-32.5, -28.5],
  flange: [-5, -1],
  servoBottom: 22.9,
  wall: [23.5, 27.5],
  plateB: [28.5, 32.5],
  /** Centre of the pivot bearing, and the face its screw head sits on. */
  bearing: 29.6,
  pivotSeat: 31.6,
} as const;

/** The coxa bracket, in its own frame: z = 0 is the top face of the top plate. */
export const BRACKET = {
  armTop: [23.5, 28.5],
  armBottom: [-44, -39],
  armHalfWidth: 12,
  web: [23, 27],
  reach: 54,
  /** Femur axis and the centre of the femur servo's case, which stands upright with its shaft at the lower end. */
  axisZ: -19,
  servoZ: -9,
} as const;

/** The femur truss, in its own frame (origin on the femur axis, x toward the knee). */
export const FEMUR_POST = { x: 60, z: 28, radius: 6 } as const;

export interface LegSpec {
  id: string;
  label: string;
  /** Coxa axis in the robot frame. */
  at: [number, number];
  /** Direction the leg points in, degrees from +X (forward), counter-clockwise. */
  dir: number;
}

export const LEGS: LegSpec[] = [
  { id: 'L1', label: 'front left', at: [100, 62], dir: 45 },
  { id: 'L2', label: 'middle left', at: [0, 85], dir: 90 },
  { id: 'L3', label: 'rear left', at: [-100, 62], dir: 135 },
  { id: 'R1', label: 'front right', at: [100, -62], dir: -45 },
  { id: 'R2', label: 'middle right', at: [0, -85], dir: -90 },
  { id: 'R3', label: 'rear right', at: [-100, -62], dir: -135 },
];

/** Outline of the central part of both body plates (the six leg mounts are added to it). */
export const BODY_OUTLINE: [number, number][] = [
  [92, -12], [92, 12], [70, 26], [40, 36], [-40, 36], [-70, 26], [-92, 12], [-92, -12], [-70, -26], [-40, -36], [40, -36], [70, -26],
];

/** Standoffs between the plates, and the four that carry the controller board above the top plate. */
export const FRAME_POSTS: [number, number][] = [[40, 31], [40, -31], [-40, 31], [-40, -31], [76, 17], [76, -17], [-76, 17], [-76, -17]];
export const BOARD_POSTS: [number, number][] = [[60, 22], [60, -22], [-60, 22], [-60, -22]];
/**
 * The controller board. Its corners are rounded (brief 160): the battery lead rises past its front corner and the servo
 * leads pass its sides, and a rounded edge has nothing to chafe them on — the board house routes the outline with a round
 * cutter anyway.
 */
export const BOARD = { width: 160, height: 100, thickness: 1.6, lift: 30, corner: 5 } as const;

/** Camera mast: where it stands on the top plate, and the height of the camera centre above the plate. */
export const MAST = { x: 82, cameraZ: 24 } as const;

/**
 * The top cover (brief 83): a low canopy over the electronics, standing on four standoffs
 * whose studs go through the controller board into the board's own standoffs. It is drawn
 * in the robot's XY plane, and it sits where no leg comes: a femur's cross post swings up
 * to 47 mm above the top plate close to its hip, a knee raised all the way comes no nearer
 * the centre line than about 75 mm — the canopy starts higher than the first and ends
 * short of the second.
 */
export const COVER = {
  /** Length of its standoffs: the roof clears the loops the servo leads make over their plugs. */
  post: 35,
  /**
   * Thickness of the shell, how far its rim comes down below the roof, and the bevel round its top. The rim is
   * shallow on purpose: the outermost servo leads rise just outside it and turn in under it, 3 mm below its edge.
   */
  wall: 2,
  rim: 4,
  bevel: 3,
  /** A shield: a narrow nose over the camera, full width beside the middle legs, a blunter tail. Counter-clockwise, convex. */
  outline: [
    [112, -10], [112, 10], [100, 32], [78, 54], [48, 66], [-44, 66], [-76, 56], [-98, 36], [-106, 12],
    [-106, -12], [-98, -36], [-76, -56], [-44, -66], [48, -66], [78, -54], [100, -32],
  ] as [number, number][],
  /** The line inlaid in the roof: this far in from the edge, this wide, this deep. */
  line: { inset: 9, width: 3, depth: 0.8 },
  /** Vents over the two computers: hexagons (across flats), their spacing, and how many columns and rows over each centre. */
  vent: { size: 6, pitch: 8.5, columns: 5, rows: 3, over: [[37, 0], [-45, 0]] as [number, number][] },
} as const;

/** Joint travel, degrees from the pose the robot is built in (femur level, tibia straight down). */
export const TRAVEL = {
  coxa: [-45, 45],
  femur: [-90, 90],
  tibia: [-60, 90],
} as const;

/** Lighter than the black of the photo this robot is modelled on: black parts vanish in a dark viewport. */
export const COLORS = { frame: '#3a4049', bracket: '#4b525d', accent: '#f26b21', foot: '#17181b', board: '#14532d', cover: '#313740' } as const;

/** What sits on the controller board: module, where its centre is on the board (board frame = robot XY) and how it is turned. */
export const ON_BOARD = {
  esp32: { module: 'controller.espressif.esp32-devkitc-32ue', name: 'Gait controller (ESP32)', at: [-45, 0], turn: -90 },
  pi: { module: 'controller.raspberry-pi.zero-2w-carrier', name: 'Vision computer (Pi Zero 2 W)', at: [37, 0], turn: 0 },
  driverLeft: { module: 'driver.adafruit.pca9685-815-revc', name: 'Servo driver, left legs (0x40)', at: [-10, 36], turn: 180 },
  driverRight: { module: 'driver.adafruit.pca9685-815-revc', name: 'Servo driver, right legs (0x41: bridge A0)', at: [-10, -36], turn: 0 },
  imu: { module: 'sensor.adafruit.mpu6050-3886', name: 'IMU', at: [-7.5, 0], turn: 90 },
  buck: { module: 'power.pololu.d24v50f5-2851', name: '5 V regulator', at: [52, 36], turn: 0 },
  input: { module: 'connector.phoenix.mkds-1715721', name: 'Fused logic power input', at: [-66, 34], turn: 0 },
  pullup: { module: 'passive.vishay.mrs25-1k', name: 'Servo disable pull-up (1 kΩ)', at: [-55, -34], turn: 0 },
} as const;
export type BoardSite = keyof typeof ON_BOARD;

/** Stance the firmware walks in: feet this far out from the coxa axis and this far below the femur axis. */
export const STANCE = { reach: 110, height: 95, lift: 30 } as const;

/** The tripod gait: seconds for one full cycle, the longest step a foot takes, the stride of the sample's walk motions (mm) and the angle of its turns (degrees per step). */
export const GAIT = { period: 0.8, maxStride: 60, demoStride: 50, demoTurn: 12 } as const;

