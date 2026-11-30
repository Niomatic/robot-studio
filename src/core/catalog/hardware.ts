import type { MechPort, ModuleDef, Vec2 } from '../types';
import { COLOR, box, builtin, cyl, extrude, hexPoints, sphere, tube } from './helpers';

// ═══════════════════════════ Fasteners ═══════════════════════════

// Screws, nuts, washers, retaining rings and pins of a standard are made by the standard library
// (catalog/fasteners.ts): only what no standard table holds is written here.

const standoffs = [6, 10, 15, 20, 30].map((L) =>
  builtin({
    id: `fastener.standoff.m3x${L}`,
    name: `M3×${L} hex standoff (female–female)`,
    domain: 'mechanical',
    category: 'fastener',
    subcategory: 'Standoff',
    description: `Brass hex spacer, M3 internal thread both ends, 5.5 mm across flats, ${L} mm long. Stacks PCBs and plates.`,
    tags: ['standoff', 'spacer', 'm3', 'اسپیسر'],
    specs: { thread: 'M3', length_mm: L, across_flats_mm: 5.5 },
    mass_g: Math.round(0.866 * 5.5 * 5.5 * L * 8.5e-3 * 0.7 * 10) / 10,
    geometry: { primitives: [extrude(hexPoints(5.5), L, [0, 0, L / 2], COLOR.brass, 'metal', { circles: [[0, 0, 1.5]] })] },
    ports: [
      { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
      { id: 'top', kind: 'face', position: [0, 0, L], axis: [0, 0, 1] },
    ],
  }),
);

/** The stud of a male–female spacer: M3, this long (the usual length). */
const STUD = 6;

const studStandoffs = [10, 15, 20, 25, 30, 35, 40].map((L) =>
  builtin({
    id: `fastener.standoff.m3x${L}-mf`,
    name: `M3×${L} hex standoff (male–female)`,
    domain: 'mechanical',
    category: 'fastener',
    subcategory: 'Standoff',
    description: `Brass hex spacer with an M3 stud ${STUD} mm long at one end and an M3 internal thread at the other, 5.5 mm across flats, ${L} mm long. Its stud goes through a board into the standoff below, so boards and covers stack. Origin on the shoulder; the stud points along −Z.`,
    tags: ['standoff', 'spacer', 'm3', 'male', 'stud', 'اسپیسر'],
    specs: { thread: 'M3', length_mm: L, stud_length_mm: STUD, across_flats_mm: 5.5 },
    mass_g: Math.round((0.866 * 5.5 * 5.5 * L * 0.7 + (Math.PI / 4) * 9 * STUD) * 8.5e-3 * 10) / 10,
    geometry: {
      primitives: [extrude(hexPoints(5.5), L, [0, 0, L / 2], COLOR.brass, 'metal', { circles: [[0, 0, 1.5]] }), cyl(1.5, STUD, [0, 0, -STUD / 2], COLOR.brass, 'metal')],
    },
    ports: [
      { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'The shoulder: the stud goes on below it' },
      { id: 'top', kind: 'face', position: [0, 0, L], axis: [0, 0, 1] },
    ],
  }),
);

// ═══════════════════════════ Structure ═══════════════════════════

/** 20×20 T-slot (slot 6) outline, simplified to rectangular grooves. */
const PROFILE_2020: Vec2[] = [
  [-10, -10], [-3, -10], [-3, -4.5], [3, -4.5], [3, -10], [10, -10],
  [10, -3], [4.5, -3], [4.5, 3], [10, 3],
  [10, 10], [3, 10], [3, 4.5], [-3, 4.5], [-3, 10], [-10, 10],
  [-10, 3], [-4.5, 3], [-4.5, -3], [-10, -3],
];

function extrusion(width: 20 | 40, L: number): ModuleDef {
  const offsets = width === 20 ? [0] : [-10, 10];
  const kgPerM = width === 20 ? 0.45 : 0.82;
  const ends: MechPort[] = [
    { id: 'end_a', kind: 'face', position: [0, 0, L / 2], axis: [0, 0, 1], note: 'End face' },
    { id: 'end_b', kind: 'face', position: [0, 0, -L / 2], axis: [0, 0, -1], note: 'End face' },
  ];
  const sides: MechPort[] = [
    { id: 'side_xp', kind: 'face', position: [width / 2, 0, 0], axis: [1, 0, 0], note: 'T-slot face +X (mid-length)' },
    { id: 'side_xn', kind: 'face', position: [-width / 2, 0, 0], axis: [-1, 0, 0], note: 'T-slot face −X' },
    { id: 'side_yp', kind: 'face', position: [0, 10, 0], axis: [0, 1, 0], note: 'T-slot face +Y' },
    { id: 'side_yn', kind: 'face', position: [0, -10, 0], axis: [0, -1, 0], note: 'T-slot face −Y' },
  ];
  return builtin({
    id: `structure.extrusion.20${width}-${L}`,
    name: `Aluminium extrusion 20${width} × ${L} mm`,
    domain: 'mechanical',
    category: 'structure',
    subcategory: 'T-slot extrusion',
    description: `6063-T5 T-slot profile 20×${width} mm, slot 6, cut to ${L} mm. Runs along Z. Accepts M5 T-nuts; centre bore taps M5.`,
    tags: ['extrusion', 't-slot', `20${width}`, 'پروفیل'],
    specs: { profile: `20×${width}`, length_mm: L, slot_mm: 6, material: 'Al 6063-T5', mass_per_m_kg: kgPerM },
    mass_g: Math.round(kgPerM * L),
    geometry: {
      primitives: offsets.map((x) => extrude(PROFILE_2020, L, [x, 0, 0], COLOR.alu, 'metal', { circles: [[0, 0, 2.1]] })),
    },
    ports: [...ends, ...sides],
  });
}

const extrusions = [extrusion(20, 100), extrusion(20, 200), extrusion(20, 300), extrusion(20, 500), extrusion(40, 200), extrusion(40, 500)];

const cornerBracket = builtin({
  id: 'structure.bracket.corner-2020',
  name: 'Corner bracket for 2020 extrusion',
  domain: 'mechanical',
  category: 'structure',
  subcategory: 'Bracket',
  description: 'Cast aluminium 90° corner bracket, 20×20×17 mm, two M5 slots. Joins two 2020 profiles at a right angle.',
  tags: ['bracket', 'corner', '2020'],
  specs: { size_mm: '20×20×17', screw: 'M5', material: 'cast aluminium' },
  mass_g: 9,
  geometry: {
    primitives: [
      extrude([[0, 0], [20, 0], [20, 3], [3, 3], [3, 20], [0, 20]], 17, [0, 0, 0], COLOR.alu, 'metal'),
      extrude([[3, 3], [18, 3], [3, 18]], 2.5, [0, 0, 7.25], COLOR.alu, 'metal'),
      extrude([[3, 3], [18, 3], [3, 18]], 2.5, [0, 0, -7.25], COLOR.alu, 'metal'),
    ],
  },
  ports: [
    { id: 'face_a', kind: 'face', position: [11, 0, 0], axis: [0, -1, 0] },
    { id: 'face_b', kind: 'face', position: [0, 11, 0], axis: [-1, 0, 0] },
  ],
});

// ═══════════════════════════ Linear motion ═══════════════════════════

const rods = ([[8, 300], [8, 500], [10, 500], [12, 500]] as [number, number][]).map(([d, L]) =>
  builtin({
    id: `linear.rod.d${d}x${L}`,
    name: `Linear rod Ø${d} × ${L} mm`,
    domain: 'mechanical',
    category: 'linear',
    subcategory: 'Rod',
    description: `Hardened chrome-plated steel shaft, h6 tolerance, Ø${d}×${L} mm. Runs along Z. Pairs with LM${d}UU bushings.`,
    tags: ['rod', 'shaft', 'linear', 'شفت'],
    specs: { diameter_mm: d, length_mm: L, tolerance: 'h6', hardness_HRC: 60 },
    mass_g: Math.round((Math.PI / 4) * d * d * L * 7.85e-3),
    geometry: { primitives: [cyl(d / 2, L, [0, 0, 0], COLOR.chrome, 'metal')] },
    ports: [
      { id: 'axis', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: L, note: 'Rod centre' },
      { id: 'end_a', kind: 'shaft', position: [0, 0, L / 2], axis: [0, 0, 1], diameter: d },
      { id: 'end_b', kind: 'shaft', position: [0, 0, -L / 2], axis: [0, 0, -1], diameter: d },
    ],
  }),
);

/** Upright block with a horizontal bore (axis along Y), base on z = 0. */
function boredBlock(o: { baseW: number; baseT: number; bodyW: number; height: number; depth: number; bore: number; boreZ: number; color?: string }) {
  const hw = o.baseW / 2;
  const bw = o.bodyW / 2;
  const outline: Vec2[] = [
    [-hw, 0], [hw, 0], [hw, o.baseT], [bw, o.baseT], [bw, o.height], [-bw, o.height], [-bw, o.baseT], [-hw, o.baseT],
  ];
  // The outline is drawn in XY and stood up: local Y → world Z, local Z → world −Y.
  return extrude(outline, o.depth, [0, 0, 0], o.color ?? COLOR.alu, 'metal', { circles: [[0, o.boreZ, o.bore / 2]], rotation: [90, 0, 0] });
}

const sk8 = builtin({
  id: 'linear.support.sk8',
  name: 'SK8 shaft support',
  domain: 'mechanical',
  category: 'linear',
  subcategory: 'Shaft support',
  description: 'Clamping end support for a Ø8 mm rod. 42×14×32.8 mm, shaft centre 20 mm above the base, two M5 mounting holes on 32 mm pitch.',
  tags: ['sk8', 'shaft support', 'rod holder'],
  specs: { bore_mm: 8, centre_height_mm: 20, base_mm: '42×14', mount: '2× M5 on 32 mm' },
  mass_g: 24,
  geometry: { primitives: [boredBlock({ baseW: 42, baseT: 6, bodyW: 20, height: 32.8, depth: 14, bore: 8, boreZ: 20 })] },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 20], axis: [0, 1, 0], diameter: 8, length: 14 },
    { id: 'base', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
  ],
});

const kp08 = builtin({
  id: 'bearing.mounted.kp08',
  name: 'KP08 pillow block bearing Ø8',
  domain: 'mechanical',
  category: 'bearing',
  subcategory: 'Mounted (pillow block)',
  description: 'Zinc-alloy pillow block with a self-aligning Ø8 mm insert bearing and set screws. Shaft centre 15 mm above the base, two holes on 42 mm pitch.',
  tags: ['pillow block', 'kp08', 'mounted bearing', 'یاتاقان'],
  specs: { bore_mm: 8, centre_height_mm: 15, base_mm: '55×13', mount: '2× M4 on 42 mm' },
  mass_g: 40,
  geometry: {
    primitives: [
      boredBlock({ baseW: 55, baseT: 5, bodyW: 26, height: 28, depth: 13, bore: 11, boreZ: 15, color: COLOR.steel }),
      tube(5.5, 4, 14, [0, 0, 15], COLOR.chrome, 'metal', [90, 0, 0]),
    ],
  },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 15], axis: [0, 1, 0], diameter: 8, length: 14 },
    { id: 'base', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
  ],
});

// MGN12 rails are sold cut to length; holes every 25 mm, the end ones 12.5 mm in.
const mgn12Rails = [100, 150, 200, 300, 400, 500].map((L) =>
  builtin({
    id: `linear.rail.mgn12-${L}`,
    name: `MGN12 linear rail ${L} mm`,
    domain: 'mechanical',
    category: 'linear',
    subcategory: 'Profile rail',
    description: 'Miniature profile guide rail, 12 mm wide × 8 mm high, M3 counterbored holes every 25 mm. Runs along X, base on z = 0.',
    tags: ['mgn12', 'linear rail', 'guide', 'ریل'],
    specs: { width_mm: 12, height_mm: 8, length_mm: L, hole_pitch_mm: 25, screw: 'M3' },
    mass_g: Math.round(L * 0.65),
    geometry: {
      primitives: [
        box([L, 12, 8], [0, 0, 4], COLOR.chrome, 'metal'),
        // The counterbores show as dark discs flush with the top, where a carriage runs over them.
        ...Array.from({ length: L / 25 }, (_, i) => cyl(3, 0.3, [-L / 2 + 12.5 + i * 25, 0, 7.85], COLOR.darkSteel, 'metal')),
      ],
    },
    ports: [
      { id: 'base', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
      { id: 'top', kind: 'face', position: [0, 0, 8], axis: [0, 0, 1], note: 'Carriage rides here' },
      { id: 'travel', kind: 'axis', position: [0, 0, 8], axis: [1, 0, 0], note: 'Along the rail, on its top: mate the travel of a carriage here and make the mate a slide' },
    ],
  }),
);

const mgn12Block = builtin({
  id: 'linear.carriage.mgn12h',
  name: 'MGN12H carriage',
  domain: 'mechanical',
  category: 'linear',
  subcategory: 'Profile rail',
  description: 'Long recirculating-ball carriage for MGN12 rail: 27 mm wide, 45.4 mm long, top surface 13 mm above the rail base, 4× M3 on 20×20 mm.',
  tags: ['mgn12', 'carriage', 'linear block'],
  specs: { width_mm: 27, length_mm: 45.4, height_on_rail_mm: 13, mount: '4× M3 on 20×20 mm', dynamic_load_N: 3720 },
  mass_g: 54,
  geometry: {
    primitives: [
      // The four tapped M3 holes of its top, at their nominal size: a screw of the payload goes in without overlap.
      extrude([[-22.7, -13.5], [22.7, -13.5], [22.7, 13.5], [-22.7, 13.5]], 7, [0, 0, 6.5], COLOR.steel, 'metal', { circles: [[10, 10, 1.5], [-10, 10, 1.5], [-10, -10, 1.5], [10, -10, 1.5]] }),
      box([45.4, 7, 3], [0, 10, 1.5], COLOR.steel, 'metal'),
      box([45.4, 7, 3], [0, -10, 1.5], COLOR.steel, 'metal'),
      // End seals: over the rail and down its sides, clear of its profile.
      ...[23.7, -23.7].flatMap((x) => [box([2, 27, 7], [x, 0, 6.5], COLOR.red, 'plastic'), box([2, 7, 3], [x, 10, 1.5], COLOR.red, 'plastic'), box([2, 7, 3], [x, -10, 1.5], COLOR.red, 'plastic')]),
    ],
  },
  ports: [
    { id: 'rail', kind: 'face', position: [0, 0, 3], axis: [0, 0, -1], note: 'Sits on the rail top (z = 8 of the rail)' },
    { id: 'top', kind: 'face', position: [0, 0, 10], axis: [0, 0, 1], note: 'Payload mounting face' },
    { id: 'travel', kind: 'axis', position: [0, 0, 3], axis: [1, 0, 0], note: 'Along its length, on the rail top: mated to the travel of a rail' },
  ],
});

// ═══════════════════════════ Transmission ═══════════════════════════

function gt2Pulley(teeth: number, bore: number): ModuleDef {
  const pd = Math.round(((teeth * 2) / Math.PI) * 100) / 100;
  const od = pd - 0.76;
  const flange = od + 3.5;
  return builtin({
    id: `transmission.pulley.gt2-${teeth}t-b${bore}`,
    name: `GT2 pulley ${teeth}T, bore ${bore} mm`,
    domain: 'mechanical',
    category: 'transmission',
    subcategory: 'Timing pulley',
    description: `GT2 (2 mm pitch) timing pulley for 6 mm belt, ${teeth} teeth, pitch Ø${pd} mm, two M3 set screws in the hub.`,
    tags: ['pulley', 'gt2', 'belt', 'timing', 'پولی'],
    specs: { teeth, pitch_mm: 2, pitch_diameter_mm: pd, bore_mm: bore, belt_width_mm: 6, travel_per_rev_mm: teeth * 2 },
    mass_g: Math.round((Math.PI / 4) * (od * od - bore * bore) * 16 * 2.7e-3 * 10) / 10,
    geometry: {
      primitives: [
        tube(flange / 2, bore / 2, 6, [0, 0, 3], COLOR.alu, 'metal'),
        tube(flange / 2, bore / 2, 1, [0, 0, 6.5], COLOR.alu, 'metal'),
        tube(od / 2, bore / 2, 7, [0, 0, 10.5], COLOR.darkSteel, 'metal'),
        tube(flange / 2, bore / 2, 1, [0, 0, 14.5], COLOR.alu, 'metal'),
      ],
    },
    ports: [{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: bore, length: 15 }],
  });
}

const gt2Idler = builtin({
  id: 'transmission.pulley.gt2-idler-20t-b5',
  name: 'GT2 idler pulley 20T, bore 5 mm (bearing)',
  domain: 'mechanical',
  category: 'transmission',
  subcategory: 'Timing pulley',
  description: 'Toothed GT2 idler with two built-in ball bearings for 6 mm belt. Runs on an M5 bolt.',
  tags: ['idler', 'gt2', 'belt'],
  specs: { teeth: 20, bore_mm: 5, belt_width_mm: 6, outer_diameter_mm: 18 },
  mass_g: 9,
  geometry: {
    primitives: [
      tube(9, 2.5, 1, [0, 0, 0.5], COLOR.alu, 'metal'),
      tube(6, 2.5, 6.5, [0, 0, 4.25], COLOR.darkSteel, 'metal'),
      tube(9, 2.5, 1, [0, 0, 8], COLOR.alu, 'metal'),
    ],
  },
  ports: [{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5, length: 8.5 }],
});

function coupling(d1: number, d2: number): ModuleDef {
  return builtin({
    id: `transmission.coupling.flex-${d1}x${d2}`.replace(/\./g, '_'),
    name: `Flexible shaft coupling ${d1} → ${d2} mm`,
    domain: 'mechanical',
    category: 'transmission',
    subcategory: 'Shaft coupling',
    description: `Aluminium helical-beam coupling Ø19×25 mm joining a Ø${d1} mm shaft to a Ø${d2} mm shaft. Tolerates small misalignment; not for high torque.`,
    tags: ['coupler', 'coupling', 'shaft', 'کوپلینگ'],
    specs: { bore_a_mm: d1, bore_b_mm: d2, outer_diameter_mm: 19, length_mm: 25, rated_torque_Nm: 1.5 },
    mass_g: 15,
    geometry: {
      primitives: [
        tube(9.5, d1 / 2, 8, [0, 0, 4], COLOR.alu, 'metal'),
        tube(8.6, Math.max(d1, d2) / 2, 9, [0, 0, 12.5], COLOR.darkSteel, 'metal'),
        tube(9.5, d2 / 2, 8, [0, 0, 21], COLOR.alu, 'metal'),
      ],
    },
    ports: [
      { id: 'bore_a', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d1, length: 11, note: 'Input end' },
      { id: 'bore_b', kind: 'bore', position: [0, 0, 25], axis: [0, 0, -1], diameter: d2, length: 11, note: 'Output end' },
    ],
  });
}

const leadScrews = [100, 150, 200, 300, 400, 500].map((L) =>
  builtin({
    id: `transmission.leadscrew.t8x8-${L}`,
    name: `Lead screw T8×8 × ${L} mm`,
    domain: 'mechanical',
    category: 'transmission',
    subcategory: 'Lead screw',
    description: `Tr8×8 trapezoidal lead screw (2 mm pitch, 4 starts, 8 mm travel per revolution), stainless steel, ${L} mm. Runs along Z.`,
    tags: ['lead screw', 't8', 'trapezoidal', 'پیچ هرزگرد'],
    specs: { diameter_mm: 8, pitch_mm: 2, starts: 4, lead_mm: 8, length_mm: L },
    mass_g: Math.round((Math.PI / 4) * 49 * L * 7.9e-3),
    geometry: { primitives: [cyl(4, L, [0, 0, 0], COLOR.steel, 'metal')] },
    ports: [
      { id: 'axis', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: 8, length: L },
      { id: 'end_a', kind: 'shaft', position: [0, 0, -L / 2], axis: [0, 0, -1], diameter: 8, note: 'Driven end' },
      { id: 'end_b', kind: 'shaft', position: [0, 0, L / 2], axis: [0, 0, 1], diameter: 8 },
    ],
  }),
);

const t8Nut = builtin({
  id: 'transmission.leadscrew.t8-nut',
  name: 'T8×8 brass flange nut',
  domain: 'mechanical',
  category: 'transmission',
  subcategory: 'Lead screw',
  description: 'Brass nut for Tr8×8 lead screws: Ø22 mm flange with four M3 holes on Ø16 mm, Ø10.2 mm body, 15 mm long.',
  tags: ['lead screw nut', 't8'],
  specs: { thread: 'Tr8×8', flange_diameter_mm: 22, body_diameter_mm: 10.2, length_mm: 15, mount: '4× M3 on Ø16 mm' },
  mass_g: 14,
  geometry: {
    primitives: [
      extrude(
        Array.from({ length: 40 }, (_, i) => [Math.round(11 * Math.cos((i * Math.PI) / 20) * 1000) / 1000, Math.round(11 * Math.sin((i * Math.PI) / 20) * 1000) / 1000] as Vec2),
        3.5,
        [0, 0, 1.75],
        COLOR.brass,
        'metal',
        { circles: [[0, 0, 4], [8, 0, 1.75], [-8, 0, 1.75], [0, 8, 1.75], [0, -8, 1.75]] },
      ),
      tube(5.1, 4, 10, [0, 0, 8.5], COLOR.brass, 'metal'),
      tube(5.1, 4, 1.5, [0, 0, -0.75], COLOR.brass, 'metal'),
    ],
  },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 8, length: 15 },
    { id: 'flange', kind: 'face', position: [0, 0, 3.5], axis: [0, 0, 1] },
  ],
});

const servoHorn = builtin({
  id: 'transmission.horn.servo-25t-disc',
  name: 'Servo horn 25T aluminium disc',
  domain: 'mechanical',
  category: 'transmission',
  subcategory: 'Servo horn',
  description: 'Aluminium disc horn for 25T (Futaba-style, MG996R / DS3218) splines: Ø20 mm, four M3 threaded holes on Ø14 mm, held on the spline by an M3 screw through its centre. Dimensions follow common retail horns and vary by maker — measure yours before printing parts that fit it.',
  tags: ['servo horn', '25t'],
  specs: { spline: '25T', diameter_mm: 20, thickness_mm: 6, mount: '4× M3 on Ø14 mm' },
  mass_g: 5,
  geometry: {
    primitives: [
      extrude(
        Array.from({ length: 36 }, (_, i) => [Math.round(10 * Math.cos((i * Math.PI) / 18) * 1000) / 1000, Math.round(10 * Math.sin((i * Math.PI) / 18) * 1000) / 1000] as Vec2),
        2,
        [0, 0, 5],
        COLOR.alu,
        'metal',
        { circles: [[0, 0, 1.5], [7, 0, 1.5], [-7, 0, 1.5], [0, 7, 1.5], [0, -7, 1.5]] },
      ),
      tube(4.5, 2.95, 4, [0, 0, 2], COLOR.alu, 'metal'),
    ],
  },
  ports: [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5.9, length: 4 },
    { id: 'face', kind: 'face', position: [0, 0, 6], axis: [0, 0, 1], note: 'Output face' },
  ],
});

// ═══════════════════════════ Wheels ═══════════════════════════

function wheel(o: { id: string; name: string; D: number; W: number; bore: number; hub: string; description: string; mass: number }): ModuleDef {
  const tire = Math.max(4, o.D * 0.09);
  return builtin({
    id: `wheel.${o.id}`,
    name: o.name,
    domain: 'mechanical',
    category: 'wheel',
    subcategory: 'Drive wheel',
    description: o.description,
    tags: ['wheel', 'tyre', 'چرخ'],
    specs: { diameter_mm: o.D, width_mm: o.W, bore_mm: o.bore, circumference_mm: Math.round(Math.PI * o.D * 10) / 10 },
    mass_g: o.mass,
    geometry: {
      primitives: [
        tube(o.D / 2, o.D / 2 - tire, o.W, [0, 0, 0], COLOR.rubber, 'rubber'),
        tube(o.D / 2 - tire, o.D / 2 - tire - 3, o.W * 0.92, [0, 0, 0], o.hub, 'plastic'),
        tube(o.D / 2 - tire - 3, o.bore / 2 + 3, o.W * 0.3, [0, 0, 0], o.hub, 'plastic'),
        tube(o.bore / 2 + 3, o.bore / 2, o.W * 0.8, [0, 0, 0], o.hub, 'plastic'),
      ],
    },
    ports: [
      { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: o.bore, length: o.W * 0.8 },
      { id: 'contact', kind: 'axis', position: [0, -o.D / 2, 0], axis: [0, -1, 0], note: 'Ground contact point' },
    ],
  });
}

const wheels = [
  wheel({ id: 'tt-65mm', name: 'Robot wheel 65 mm (TT motor)', D: 65, W: 27, bore: 5.4, hub: COLOR.yellow, description: 'Rubber tyre on a plastic rim, press-fits the TT gear-motor double-flat shaft.', mass: 34 }),
  wheel({ id: 'rubber-85mm-6mm', name: 'Rubber wheel 85 mm, 6 mm hub', D: 85, W: 38, bore: 6, hub: COLOR.black, description: 'Wide rubber tyre with a hex/clamp hub for 6 mm D-shafts (JGB37 gear motors).', mass: 110 }),
  wheel({ id: 'n20-43mm', name: 'Micro wheel 43 mm (N20 motor)', D: 43, W: 19, bore: 3, hub: COLOR.white, description: 'Silicone tyre wheel with a 3 mm D-bore for N20 micro gear motors.', mass: 12 }),
];

const caster = builtin({
  id: 'wheel.caster.ball-12mm',
  name: 'Ball caster, 12 mm steel ball',
  domain: 'mechanical',
  category: 'wheel',
  subcategory: 'Caster',
  description: 'Omnidirectional ball caster: 12 mm steel ball in a housing, total height 15 mm, two M3 holes on 18 mm pitch. Third support point for two-wheel-drive robots.',
  tags: ['caster', 'ball caster'],
  specs: { ball_diameter_mm: 12, height_mm: 15, mount: '2× M3 on 18 mm' },
  mass_g: 12,
  geometry: {
    primitives: [
      box([26, 14, 2], [0, 0, -1], COLOR.black, 'plastic'),
      cyl(8, 8, [0, 0, -6], COLOR.black, 'plastic'),
      sphere(6, [0, 0, -9], COLOR.chrome, 'metal'),
    ],
  },
  ports: [
    { id: 'top', kind: 'face', position: [0, 0, 0], axis: [0, 0, 1], note: 'Mounting face' },
    { id: 'contact', kind: 'axis', position: [0, 0, -15], axis: [0, 0, -1], note: 'Ground contact point' },
  ],
});

export const HARDWARE: ModuleDef[] = [
  ...standoffs,
  ...studStandoffs,
  ...extrusions,
  cornerBracket,
  ...rods,
  sk8,
  kp08,
  ...mgn12Rails,
  mgn12Block,
  gt2Pulley(16, 5),
  gt2Pulley(20, 5),
  gt2Pulley(20, 8),
  gt2Pulley(40, 8),
  gt2Idler,
  coupling(5, 5),
  coupling(5, 8),
  coupling(6.35, 8),
  ...leadScrews,
  t8Nut,
  servoHorn,
  ...wheels,
  caster,
];
