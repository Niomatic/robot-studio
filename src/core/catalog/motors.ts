import type { MechPort, ModuleDef, Primitive, Vec3 } from '../types';
import { box, builtin, COLOR, cyl, extrude, pin, pins, rectPoints, singleRow, tube } from './helpers';

// Convention: output shaft along +Z, mounting face at z = 0, body extends to −Z.

function squareHoles(pitch: number, d: number): MechPort[] {
  const h = pitch / 2;
  const pts: [number, number][] = [[h, h], [-h, h], [-h, -h], [h, -h]];
  return pts.map(([x, y], i) => ({
    id: `hole${i + 1}`,
    kind: 'hole' as const,
    position: [x, y, 0] as Vec3,
    axis: [0, 0, 1] as Vec3,
    diameter: d,
  }));
}

// ─────────────── Hybrid stepper motors (NEMA ICS 16) ───────────────
interface StepperSpec {
  id: string;
  name: string;
  frame: number; // body square, mm
  length: number;
  shaftD: number;
  shaftL: number;
  pilotD: number;
  holePitch: number;
  holeD: number;
  torque: number; // N·m holding
  current: number; // A / phase
  resistance: number; // Ω / phase
  mass: number;
  nema: number;
}

const STEPPERS: StepperSpec[] = [
  { id: 'nema14-28', name: 'NEMA 14 stepper 35×28 mm', frame: 35.2, length: 28, shaftD: 5, shaftL: 20, pilotD: 22, holePitch: 26, holeD: 3, torque: 0.1, current: 0.8, resistance: 3.4, mass: 130, nema: 14 },
  { id: 'nema17-20', name: 'NEMA 17 pancake stepper 42×20 mm', frame: 42.3, length: 20, shaftD: 5, shaftL: 20, pilotD: 22, holePitch: 31, holeD: 3, torque: 0.13, current: 1.0, resistance: 3.5, mass: 140, nema: 17 },
  { id: 'nema17-40', name: 'NEMA 17 stepper 42×40 mm (17HS4401)', frame: 42.3, length: 40, shaftD: 5, shaftL: 24, pilotD: 22, holePitch: 31, holeD: 3, torque: 0.42, current: 1.7, resistance: 1.5, mass: 280, nema: 17 },
  { id: 'nema17-48', name: 'NEMA 17 stepper 42×48 mm (17HS8401)', frame: 42.3, length: 48, shaftD: 5, shaftL: 24, pilotD: 22, holePitch: 31, holeD: 3, torque: 0.52, current: 1.8, resistance: 1.8, mass: 400, nema: 17 },
  { id: 'nema23-56', name: 'NEMA 23 stepper 57×56 mm', frame: 56.4, length: 56, shaftD: 6.35, shaftL: 21, pilotD: 38.1, holePitch: 47.14, holeD: 5, torque: 1.26, current: 2.8, resistance: 0.9, mass: 700, nema: 23 },
  { id: 'nema23-76', name: 'NEMA 23 stepper 57×76 mm', frame: 56.4, length: 76, shaftD: 8, shaftL: 21, pilotD: 38.1, holePitch: 47.14, holeD: 5, torque: 1.9, current: 3.0, resistance: 1.0, mass: 1050, nema: 23 },
];

const steppers = STEPPERS.map((s) => {
  const cap = Math.min(9, s.length * 0.22);
  const prims: Primitive[] = [
    box([s.frame, s.frame, cap], [0, 0, -cap / 2], COLOR.alu, 'metal'),
    box([s.frame - 0.6, s.frame - 0.6, s.length - 2 * cap], [0, 0, -s.length / 2], COLOR.black, 'metal'),
    box([s.frame, s.frame, cap], [0, 0, -s.length + cap / 2], COLOR.alu, 'metal'),
    cyl(s.pilotD / 2, 2, [0, 0, 1], COLOR.alu, 'metal'),
    cyl(s.shaftD / 2, s.shaftL, [0, 0, 2 + s.shaftL / 2], COLOR.chrome, 'metal'),
    box([16, 6, 6], [0, -s.frame / 2 - 2, -s.length + 5], COLOR.white, 'plastic'),
  ];
  return builtin({
    id: `motor.stepper.${s.id}`,
    name: s.name,
    domain: 'electromechanical',
    category: 'motor',
    subcategory: 'Stepper',
    standard: 'NEMA ICS 16',
    description: `Bipolar hybrid stepper, 1.8°/step (200 steps/rev), NEMA ${s.nema} frame. Needs a stepper driver (A4988, DRV8825, TMC2209 …).`,
    tags: ['stepper', `nema${s.nema}`, 'bipolar', 'استپر', 'موتور'],
    specs: {
      frame_mm: s.frame,
      body_length_mm: s.length,
      shaft_diameter_mm: s.shaftD,
      shaft_length_mm: s.shaftL,
      pilot_diameter_mm: s.pilotD,
      mount_hole_pitch_mm: s.holePitch,
      mount_thread: `M${s.holeD}`,
      step_angle_deg: 1.8,
      holding_torque_Nm: s.torque,
      rated_current_A: s.current,
      phase_resistance_ohm: s.resistance,
    },
    mass_g: s.mass,
    geometry: { primitives: prims },
    pins: pins(
      singleRow([pin.pas('A+'), pin.pas('A-'), pin.pas('B+'), pin.pas('B-')], { pitch: 2.5 }),
    ),
    ports: [
      { id: 'shaft', kind: 'shaft', position: [0, 0, 2], axis: [0, 0, 1], diameter: s.shaftD, length: s.shaftL, note: 'Output shaft (base at the pilot)' },
      { id: 'face', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1], note: 'Mounting face' },
      ...squareHoles(s.holePitch, s.holeD),
    ],
    footprint: { width: 12.5, height: 6 },
  });
});

// ─────────────── RC servos ───────────────
interface ServoSpec {
  id: string;
  name: string;
  body: Vec3; // X length, Y width, Z height below the top face
  tabSpan: number;
  tabZ: number; // tab top below the top face
  shaftX: number;
  splineD: number;
  torqueKgCm: number;
  speed: string;
  vmin: number;
  vmax: number;
  mass: number;
  color: string;
  stall: number;
}

const SERVOS: ServoSpec[] = [
  { id: 'sg90', name: 'SG90 micro servo 9 g', body: [22.8, 12.2, 22.7], tabSpan: 32.3, tabZ: 6.5, shaftX: 5.4, splineD: 4.8, torqueKgCm: 1.8, speed: '0.10 s/60°', vmin: 4.8, vmax: 6, mass: 9, color: COLOR.blue, stall: 0.65 },
  { id: 'mg90s', name: 'MG90S metal-gear micro servo', body: [22.8, 12.2, 22.7], tabSpan: 32.3, tabZ: 6.5, shaftX: 5.4, splineD: 4.8, torqueKgCm: 2.2, speed: '0.10 s/60°', vmin: 4.8, vmax: 6, mass: 13.4, color: COLOR.black, stall: 0.9 },
  { id: 'mg996r', name: 'MG996R standard servo', body: [40.7, 19.7, 37], tabSpan: 54.5, tabZ: 9.3, shaftX: 10.2, splineD: 5.9, torqueKgCm: 11, speed: '0.17 s/60°', vmin: 4.8, vmax: 7.2, mass: 55, color: COLOR.black, stall: 2.5 },
  { id: 'ds3218', name: 'DS3218 digital servo 20 kg', body: [40, 20, 40.4], tabSpan: 54.5, tabZ: 10, shaftX: 10, splineD: 5.9, torqueKgCm: 20, speed: '0.16 s/60°', vmin: 4.8, vmax: 6.8, mass: 60, color: COLOR.black, stall: 2.3 },
];

const servos = SERVOS.map((s) => {
  const [L, W, H] = s.body;
  const hubH = L > 30 ? 5 : 4;
  // Standard-size cases: holes on 49.5 × 10 mm (DSSERVO case drawing, the same case family as the DS3218).
  const holeX = L > 30 ? 24.75 : s.tabSpan / 2 - 2.3;
  const holeY = L > 30 ? 5 : 0;
  const holes: MechPort[] = (L > 30
    ? ([[holeX, holeY], [holeX, -holeY], [-holeX, holeY], [-holeX, -holeY]] as [number, number][])
    : ([[holeX, 0], [-holeX, 0]] as [number, number][])
  ).map(([x, y], i) => ({
    id: `hole${i + 1}`,
    kind: 'hole' as const,
    position: [x, y, -s.tabZ] as Vec3,
    axis: [0, 0, 1] as Vec3,
    diameter: L > 30 ? 4.4 : 2,
  }));
  return builtin({
    id: `motor.servo.${s.id}`,
    name: s.name,
    domain: 'electromechanical',
    category: 'motor',
    subcategory: 'RC servo',
    description: `Hobby PWM servo (50 Hz, 500–2500 µs), ${s.torqueKgCm} kg·cm stall torque at ${s.vmax} V. Power it from a separate ${s.vmin}–${s.vmax} V rail, not from the MCU regulator. Tab thickness (2.5 mm) and hole size are typical values, not taken from a drawing.`,
    tags: ['servo', 'pwm', 'سروو', 'موتور'],
    specs: {
      body_mm: `${L}×${W}×${H}`,
      stall_torque_kgcm: s.torqueKgCm,
      stall_torque_Nm: Math.round(s.torqueKgCm * 0.0980665 * 1000) / 1000,
      speed: s.speed,
      speed_dps: Math.round(60 / Number.parseFloat(s.speed)),
      supply_V: `${s.vmin}–${s.vmax}`,
      stall_current_A: s.stall,
      travel_deg: 180,
      spline: L > 30 ? '25T' : '21T',
    },
    mass_g: s.mass,
    geometry: {
      primitives: [
        box([L, W, H], [0, 0, -H / 2], s.color, 'plastic'),
        // the tabs, drilled where the mounting screws go
        extrude(rectPoints(s.tabSpan, W, 1.5), 2.5, [0, 0, -s.tabZ - 1.25], s.color, 'plastic', { circles: holes.map((h) => [h.position[0], h.position[1], h.diameter! / 2] as Vec3) }),
        cyl(W / 2 - 0.4, hubH, [s.shaftX, 0, hubH / 2], s.color, 'plastic'),
        // the splined output, with the threaded hole for the horn screw
        tube(s.splineD / 2, L > 30 ? 1.5 : 1, 4, [s.shaftX, 0, hubH + 2], L > 30 ? COLOR.brass : COLOR.white, L > 30 ? 'metal' : 'plastic'),
      ],
    },
    pins: pins(
      singleRow([pin.gnd('GND'), pin.vin('V+', s.vmin, s.vmax), pin.in('SIG', { functions: ['PWM'] })]),
    ),
    ports: [
      { id: 'shaft', kind: 'shaft', position: [s.shaftX, 0, hubH], axis: [0, 0, 1], diameter: s.splineD, length: 4, note: 'Output spline' },
      { id: 'face', kind: 'face', position: [0, 0, -s.tabZ - 2.5], axis: [0, 0, -1], note: 'Underside of the mounting tabs' },
      ...holes,
    ],
    footprint: { width: 8, height: 3 },
  });
});

// ─────────────── Brushed DC gear motors ───────────────

const motorPins = () => pins(singleRow([pin.pas('M+'), pin.pas('M-')]));

const n20 = builtin({
  id: 'motor.dc.n20-6v-100rpm',
  name: 'N20 micro gear motor 6 V 100 rpm',
  domain: 'electromechanical',
  category: 'motor',
  subcategory: 'DC gear motor',
  description: 'N20 brushed micro metal-gear motor, 3 mm D-shaft. Drive it with an H-bridge (TB6612FNG, L298N).',
  tags: ['dc motor', 'gear motor', 'n20', 'موتور'],
  specs: { rated_V: 6, no_load_rpm: 100, stall_torque_kgcm: 1.2, stall_current_A: 0.6, shaft_diameter_mm: 3, shaft: 'D', gearbox_mm: '12×10×9' },
  mass_g: 10,
  geometry: {
    primitives: [
      box([12, 10, 9], [0, 0, -4.5], COLOR.brass, 'metal'),
      cyl(6, 15, [0, 0, -16.5], COLOR.chrome, 'metal'),
      cyl(1.5, 10, [0, 0, 5], COLOR.chrome, 'metal'),
      box([8, 2, 2], [0, 0, -25], COLOR.copper, 'metal'),
    ],
  },
  pins: motorPins(),
  ports: [
    { id: 'shaft', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: 3, length: 10 },
    { id: 'face', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1], note: 'Gearbox front plate (2× M1.6, 9 mm pitch)' },
  ],
  footprint: { width: 6, height: 3 },
});

const jga25 = builtin({
  id: 'motor.dc.jga25-370-12v',
  name: 'JGA25-370 gear motor 12 V 130 rpm',
  domain: 'electromechanical',
  category: 'motor',
  subcategory: 'DC gear motor',
  description: '25 mm spur-gear brushed DC motor with a 4 mm D-shaft.',
  tags: ['dc motor', 'gear motor', 'موتور'],
  specs: { rated_V: 12, no_load_rpm: 130, stall_torque_kgcm: 6, stall_current_A: 1.8, shaft_diameter_mm: 4, shaft: 'D', mount: '2× M3 on 17 mm pitch' },
  mass_g: 95,
  geometry: {
    primitives: [
      cyl(12.5, 21, [0, 0, -10.5], COLOR.alu, 'metal'),
      cyl(12.2, 31, [0, 0, -36.5], COLOR.darkSteel, 'metal'),
      cyl(3.5, 2.5, [0, 0, 1.25], COLOR.brass, 'metal'),
      cyl(2, 12, [0, 0, 8.5], COLOR.chrome, 'metal'),
    ],
  },
  pins: motorPins(),
  ports: [
    { id: 'shaft', kind: 'shaft', position: [0, 0, 2.5], axis: [0, 0, 1], diameter: 4, length: 12 },
    { id: 'face', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1] },
    { id: 'hole1', kind: 'hole', position: [8.5, 0, 0], axis: [0, 0, 1], diameter: 3 },
    { id: 'hole2', kind: 'hole', position: [-8.5, 0, 0], axis: [0, 0, 1], diameter: 3 },
  ],
  footprint: { width: 6, height: 3 },
});

const jgb37 = builtin({
  id: 'motor.dc.jgb37-520-encoder-12v',
  name: 'JGB37-520 gear motor with encoder 12 V 110 rpm',
  domain: 'electromechanical',
  category: 'motor',
  subcategory: 'DC gear motor + encoder',
  description: '37 mm gear motor with a two-channel Hall quadrature encoder (11 PPR on the motor shaft) for closed-loop control.',
  tags: ['dc motor', 'encoder', 'quadrature', 'موتور', 'انکودر'],
  specs: { rated_V: 12, no_load_rpm: 110, stall_torque_kgcm: 18, stall_current_A: 3.2, shaft_diameter_mm: 6, shaft: 'D', encoder_ppr: 11, gear_ratio: 90, mount: '6× M3 on Ø31 mm' },
  mass_g: 180,
  geometry: {
    primitives: [
      cyl(18.5, 24, [0, 0, -12], COLOR.alu, 'metal'),
      cyl(17.5, 33, [0, 0, -40.5], COLOR.darkSteel, 'metal'),
      cyl(17, 1.6, [0, 0, -58], COLOR.pcbGreen, 'pcb'),
      cyl(6, 6, [7, 0, 3], COLOR.alu, 'metal'),
      cyl(3, 15, [7, 0, 13.5], COLOR.chrome, 'metal'),
    ],
  },
  pins: pins(
    singleRow([
      pin.pas('M+'),
      pin.pas('M-'),
      pin.gnd('ENC_GND'),
      pin.vin('ENC_VCC', 3.3, 5),
      pin.out('ENC_A'),
      pin.out('ENC_B'),
    ], { pitch: 2 }),
  ),
  ports: [
    { id: 'shaft', kind: 'shaft', position: [7, 0, 6], axis: [0, 0, 1], diameter: 6, length: 15, note: 'Offset output shaft' },
    { id: 'face', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1] },
  ],
  footprint: { width: 13, height: 4 },
});

const tt = builtin({
  id: 'motor.dc.tt-gearmotor',
  name: 'TT gear motor 3–6 V 1:48',
  domain: 'electromechanical',
  category: 'motor',
  subcategory: 'DC gear motor',
  description: 'Yellow plastic "TT" gear motor used in hobby robot cars. Double-flat 5.4 mm output shaft on both sides, perpendicular to the body.',
  tags: ['dc motor', 'tt motor', 'robot car', 'موتور'],
  specs: { rated_V: 6, no_load_rpm: 200, stall_torque_kgcm: 0.8, stall_current_A: 1.2, shaft_diameter_mm: 5.4, gear_ratio: 48 },
  mass_g: 30,
  geometry: {
    primitives: [
      box([37, 22.5, 18.8], [-7, 0, -9.4 - 9], COLOR.yellow, 'plastic'),
      cyl(10.5, 27, [-39, 0, -18.4], COLOR.chrome, 'metal', { rotation: [0, 90, 0] }),
      cyl(2.7, 36.8, [0, 0, -18.4], COLOR.white, 'plastic'),
    ],
  },
  pins: motorPins(),
  ports: [
    { id: 'shaft', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5.4, length: 9 },
    { id: 'shaft_b', kind: 'shaft', position: [0, 0, -36.8], axis: [0, 0, -1], diameter: 5.4, length: 9 },
    { id: 'face', kind: 'face', position: [-7, 0, -9], axis: [0, 0, 1], note: 'Body side face' },
  ],
  footprint: { width: 6, height: 3 },
});

const rs775 = builtin({
  id: 'motor.dc.rs775-12v',
  name: 'RS-775 DC motor 12 V',
  domain: 'electromechanical',
  category: 'motor',
  subcategory: 'DC motor',
  description: 'High-power 775-size brushed DC motor, 5 mm shaft. Use a high-current driver (BTS7960 class) — stall current is far above what an L298N can supply.',
  tags: ['dc motor', '775', 'موتور'],
  specs: { rated_V: 12, no_load_rpm: 12000, stall_torque_kgcm: 8, stall_current_A: 30, shaft_diameter_mm: 5, mount: '2× M4 on 29 mm pitch' },
  mass_g: 350,
  geometry: {
    primitives: [
      cyl(21, 66.7, [0, 0, -33.35], COLOR.darkSteel, 'metal'),
      cyl(8.75, 4.5, [0, 0, 2.25], COLOR.chrome, 'metal'),
      cyl(2.5, 17, [0, 0, 13], COLOR.chrome, 'metal'),
    ],
  },
  pins: motorPins(),
  ports: [
    { id: 'shaft', kind: 'shaft', position: [0, 0, 4.5], axis: [0, 0, 1], diameter: 5, length: 17 },
    { id: 'face', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1] },
    { id: 'hole1', kind: 'hole', position: [14.5, 0, 0], axis: [0, 0, 1], diameter: 4 },
    { id: 'hole2', kind: 'hole', position: [-14.5, 0, 0], axis: [0, 0, 1], diameter: 4 },
  ],
  footprint: { width: 6, height: 3 },
});

// ─────────────── Brushless outrunners ───────────────
interface BldcSpec {
  id: string;
  name: string;
  D: number;
  L: number;
  shaftD: number;
  kv: number;
  maxA: number;
  cells: string;
  mass: number;
  holePitch: number;
}

const BLDCS: BldcSpec[] = [
  { id: '2212-920kv', name: '2212 brushless outrunner 920 KV', D: 27.9, L: 26, shaftD: 3.17, kv: 920, maxA: 15, cells: '2–4S', mass: 56, holePitch: 16 },
  { id: '5010-360kv', name: '5010 brushless outrunner 360 KV', D: 50, L: 28, shaftD: 4, kv: 360, maxA: 25, cells: '4–6S', mass: 105, holePitch: 25 },
];

const bldcs = BLDCS.map((b) =>
  builtin({
    id: `motor.bldc.${b.id}`,
    name: b.name,
    domain: 'electromechanical',
    category: 'motor',
    subcategory: 'Brushless (BLDC)',
    description: `Three-phase brushless outrunner, ${b.kv} KV. Needs an ESC or FOC driver. The can (rotor) spins — keep clearance around it.`,
    tags: ['bldc', 'brushless', 'outrunner', 'موتور براشلس'],
    specs: { stator: b.id.split('-')[0], kv_rpm_per_V: b.kv, max_current_A: b.maxA, battery: b.cells, shaft_diameter_mm: b.shaftD, can_diameter_mm: b.D, mount_hole_pitch_mm: b.holePitch },
    mass_g: b.mass,
    geometry: {
      primitives: [
        cyl(b.D / 2 - 2, 4, [0, 0, -b.L + 2], COLOR.alu, 'metal'),
        cyl(b.D / 2, b.L - 6, [0, 0, -b.L / 2 + 1], COLOR.black, 'metal'),
        tube(b.D / 2 + 0.05, b.D / 2 - 1, 3, [0, 0, -3.5], COLOR.orange, 'metal'),
        cyl(b.D / 2 - 3, 2, [0, 0, -1], COLOR.alu, 'metal'),
        cyl(b.shaftD / 2, 12, [0, 0, 6], COLOR.chrome, 'metal'),
      ],
    },
    pins: pins(singleRow([pin.pas('A'), pin.pas('B'), pin.pas('C')], { pitch: 3.5 })),
    ports: [
      { id: 'shaft', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: b.shaftD, length: 12 },
      { id: 'base', kind: 'face', position: [0, 0, -b.L], axis: [0, 0, -1], note: 'Stator base (mounting side)' },
    ],
    footprint: { width: 11, height: 4 },
  }),
);

export const MOTORS: ModuleDef[] = [...steppers, ...servos, n20, jga25, jgb37, tt, rs775, ...bldcs];
