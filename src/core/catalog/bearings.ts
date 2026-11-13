import type { MechPort, ModuleDef, Primitive } from '../types';
import { COLOR, builtin, tube } from './helpers';

/** Ring wall thickness used for the simplified cross-section. */
const wall = (d: number, D: number) => Math.max(0.6, (D - d) * 0.14);

function ringPorts(d: number, D: number, B: number): MechPort[] {
  return [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: d, length: B, note: 'Inner ring bore (shaft fit)' },
    { id: 'outer', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: D, length: B, note: 'Outer ring OD (housing fit)' },
    { id: 'face_a', kind: 'face', position: [0, 0, B / 2], axis: [0, 0, 1], note: 'Side face +Z' },
    { id: 'face_b', kind: 'face', position: [0, 0, -B / 2], axis: [0, 0, -1], note: 'Side face −Z' },
  ];
}

/** Outer ring, inner ring and a recessed shield/cage between them. */
function ringGeometry(d: number, D: number, B: number, fill: string = COLOR.shield): Primitive[] {
  const t = wall(d, D);
  return [
    tube(D / 2, D / 2 - t, B, [0, 0, 0], COLOR.chrome, 'metal'),
    tube(d / 2 + t, d / 2, B, [0, 0, 0], COLOR.chrome, 'metal'),
    tube(D / 2 - t, d / 2 + t, B * 0.82, [0, 0, 0], fill, 'metal'),
  ];
}

const steelRingMass = (d: number, D: number, B: number, fillFactor: number) =>
  Math.round(((Math.PI / 4) * (D * D - d * d) * B * 7.85e-3 * fillFactor) * 10) / 10;

// ─────────────── Deep-groove ball bearings (ISO 15) ───────────────
// designation, bore d, outside D, width B, dynamic load C (N), limiting speed (rpm)
const DEEP_GROOVE: [string, number, number, number, number, number][] = [
  ['MR105', 5, 10, 4, 430, 50000],
  ['623', 3, 10, 4, 630, 50000],
  ['624', 4, 13, 5, 1300, 40000],
  ['625', 5, 16, 5, 1730, 36000],
  ['626', 6, 19, 6, 2340, 32000],
  ['688', 8, 16, 5, 1250, 35000],
  ['608', 8, 22, 7, 3300, 34000],
  ['6000', 10, 26, 8, 4550, 30000],
  ['6001', 12, 28, 8, 5100, 28000],
  ['6002', 15, 32, 9, 5600, 24000],
  ['6200', 10, 30, 9, 5100, 25000],
  ['6201', 12, 32, 10, 6800, 22000],
  ['6202', 15, 35, 11, 7650, 20000],
  ['6204', 20, 47, 14, 12800, 15000],
  ['6205', 25, 52, 15, 14000, 13000],
  ['6804', 20, 32, 7, 4000, 20000],
];

const deepGroove = DEEP_GROOVE.map(([des, d, D, B, C, rpm]) =>
  builtin({
    id: `bearing.ball.${des.toLowerCase()}zz`,
    name: `${des}ZZ ball bearing ${d}×${D}×${B}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Deep-groove ball',
    standard: 'ISO 15',
    description: `Single-row deep-groove ball bearing ${des}, metal shields (ZZ). Carries radial and moderate axial load.`,
    tags: ['ball bearing', 'radial', des, 'ZZ', 'بلبرینگ'],
    specs: { bore_mm: d, outer_diameter_mm: D, width_mm: B, dynamic_load_N: C, limiting_speed_rpm: rpm, seal: 'ZZ' },
    mass_g: steelRingMass(d, D, B, 0.62),
    geometry: { primitives: ringGeometry(d, D, B) },
    ports: ringPorts(d, D, B),
  }),
);

// ─────────────── Flanged ball bearings ───────────────
// designation, d, D, B, flange diameter, flange width
const FLANGED: [string, number, number, number, number, number][] = [
  ['F693', 3, 8, 4, 9.5, 0.9],
  ['F623', 3, 10, 4, 11.5, 1],
  ['F625', 5, 16, 5, 18, 1],
  ['F608', 8, 22, 7, 25, 1.5],
  ['F688', 8, 16, 5, 18, 1.1],
];

const flanged = FLANGED.map(([des, d, D, B, Df, Bf]) =>
  builtin({
    id: `bearing.ball.${des.toLowerCase()}zz`,
    name: `${des}ZZ flanged ball bearing ${d}×${D}×${B}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Flanged ball',
    standard: 'ISO 15',
    description: `Flanged deep-groove ball bearing ${des}; the flange locates the bearing axially in a through bore.`,
    tags: ['ball bearing', 'flanged', des, 'بلبرینگ'],
    specs: { bore_mm: d, outer_diameter_mm: D, width_mm: B, flange_diameter_mm: Df, flange_width_mm: Bf, seal: 'ZZ' },
    mass_g: steelRingMass(d, D, B, 0.66),
    geometry: {
      primitives: [...ringGeometry(d, D, B), tube(Df / 2, D / 2 - 0.2, Bf, [0, 0, -B / 2 + Bf / 2], COLOR.chrome, 'metal')],
    },
    ports: ringPorts(d, D, B),
  }),
);

// ─────────────── Needle roller bearings ───────────────
// designation, d (shaft / inner bore), D, width, type
const NEEDLE: [string, number, number, number, string][] = [
  ['HK0608', 6, 10, 8, 'Drawn cup, no inner ring (ISO 3245)'],
  ['HK0810', 8, 12, 10, 'Drawn cup, no inner ring (ISO 3245)'],
  ['HK1010', 10, 14, 10, 'Drawn cup, no inner ring (ISO 3245)'],
  ['HK1212', 12, 18, 12, 'Drawn cup, no inner ring (ISO 3245)'],
  ['NA4900', 10, 22, 13, 'Machined rings, with inner ring (ISO 1206)'],
  ['NA4901', 12, 24, 13, 'Machined rings, with inner ring (ISO 1206)'],
  ['NA4902', 15, 28, 13, 'Machined rings, with inner ring (ISO 1206)'],
];

const needle = NEEDLE.map(([des, d, D, B, kind]) =>
  builtin({
    id: `bearing.needle.${des.toLowerCase()}`,
    name: `${des} needle roller bearing ${d}×${D}×${B}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Needle roller',
    standard: des.startsWith('HK') ? 'ISO 3245' : 'ISO 1206',
    description: `${kind}. High radial load in a small section; no axial load capacity.`,
    tags: ['roller bearing', 'needle', des, 'رولبرینگ', 'سوزنی'],
    specs: { bore_mm: d, outer_diameter_mm: D, width_mm: B, axial_load: 'none' },
    mass_g: steelRingMass(d, D, B, 0.7),
    geometry: { primitives: ringGeometry(d, D, B, COLOR.darkSteel) },
    ports: ringPorts(d, D, B),
  }),
);

// ─────────────── Cylindrical roller bearings (ISO 15) ───────────────
const CYLINDRICAL: [string, number, number, number, number][] = [
  ['NU202', 15, 35, 11, 12500],
  ['NU204', 20, 47, 14, 25100],
  ['NU205', 25, 52, 15, 28600],
];

const cylindrical = CYLINDRICAL.map(([des, d, D, B, C]) =>
  builtin({
    id: `bearing.cylindrical.${des.toLowerCase()}`,
    name: `${des} cylindrical roller bearing ${d}×${D}×${B}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Cylindrical roller',
    standard: 'ISO 15',
    description: `Single-row cylindrical roller bearing ${des}. Very high radial load; the inner ring floats axially (NU design).`,
    tags: ['roller bearing', 'cylindrical', des, 'رولبرینگ'],
    specs: { bore_mm: d, outer_diameter_mm: D, width_mm: B, dynamic_load_N: C, axial_load: 'none (floating)' },
    mass_g: steelRingMass(d, D, B, 0.72),
    geometry: { primitives: ringGeometry(d, D, B, COLOR.brass) },
    ports: ringPorts(d, D, B),
  }),
);

// ─────────────── Tapered roller bearings (ISO 355) ───────────────
// designation, d, D, total width T, cone width B, cup width C, dynamic load
const TAPERED: [string, number, number, number, number, number, number][] = [
  ['30202', 15, 35, 11.75, 11, 10, 14300],
  ['30203', 17, 40, 13.25, 12, 11, 19000],
  ['30204', 20, 47, 15.25, 14, 12, 27500],
  ['30205', 25, 52, 16.25, 15, 13, 30800],
];

const tapered = TAPERED.map(([des, d, D, T, B, Cw, C]) => {
  const t = wall(d, D);
  return builtin({
    id: `bearing.tapered.${des}`,
    name: `${des} tapered roller bearing ${d}×${D}×${T}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Tapered roller',
    standard: 'ISO 355',
    description: `Tapered roller bearing ${des}. Combined radial and one-direction axial load; normally used in opposed pairs with preload.`,
    tags: ['roller bearing', 'tapered', des, 'رولبرینگ', 'مخروطی'],
    specs: { bore_mm: d, outer_diameter_mm: D, width_mm: T, cone_width_mm: B, cup_width_mm: Cw, dynamic_load_N: C },
    mass_g: steelRingMass(d, D, T, 0.7),
    geometry: {
      primitives: [
        // cup (outer ring) sits toward +Z, cone (inner ring) toward −Z
        tube(D / 2, D / 2 - t, Cw, [0, 0, T / 2 - Cw / 2], COLOR.chrome, 'metal'),
        tube(d / 2 + t * 1.2, d / 2, B, [0, 0, -T / 2 + B / 2], COLOR.chrome, 'metal'),
        tube(D / 2 - t, d / 2 + t * 1.2, T * 0.7, [0, 0, 0], COLOR.darkSteel, 'metal'),
      ],
    },
    ports: ringPorts(d, D, T),
  });
});

// ─────────────── Thrust ball bearings (ISO 104) ───────────────
const THRUST: [string, number, number, number, number][] = [
  ['51100', 10, 24, 9, 10000],
  ['51101', 12, 26, 9, 10300],
  ['51102', 15, 28, 9, 10600],
  ['51104', 20, 35, 10, 15100],
];

const thrust = THRUST.map(([des, d, D, H, C]) =>
  builtin({
    id: `bearing.thrust.${des}`,
    name: `${des} thrust ball bearing ${d}×${D}×${H}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Thrust ball',
    standard: 'ISO 104',
    description: `Single-direction thrust ball bearing ${des}. Axial load only — add a radial bearing to locate the shaft.`,
    tags: ['thrust bearing', 'axial', des, 'بلبرینگ کف‌گرد'],
    specs: { bore_mm: d, outer_diameter_mm: D, height_mm: H, dynamic_load_N: C, radial_load: 'none' },
    mass_g: steelRingMass(d, D, H, 0.6),
    geometry: {
      primitives: [
        tube(D / 2, d / 2, H * 0.3, [0, 0, H * 0.35], COLOR.chrome, 'metal'),
        tube(D / 2, d / 2 + 0.1, H * 0.3, [0, 0, -H * 0.35], COLOR.chrome, 'metal'),
        tube(D / 2 - 1, d / 2 + 1, H * 0.4, [0, 0, 0], COLOR.brass, 'metal'),
      ],
    },
    ports: ringPorts(d, D, H),
  }),
);

// ─────────────── Linear ball bearings (ISO 10285) ───────────────
const LINEAR: [string, number, number, number][] = [
  ['LM6UU', 6, 12, 19],
  ['LM8UU', 8, 15, 24],
  ['LM10UU', 10, 19, 29],
  ['LM12UU', 12, 21, 30],
];

const linear = LINEAR.map(([des, d, D, L]) =>
  builtin({
    id: `bearing.linear.${des.toLowerCase()}`,
    name: `${des} linear ball bearing ${d}×${D}×${L}`,
    domain: 'mechanical',
    category: 'bearing',
    subcategory: 'Linear ball',
    standard: 'ISO 10285',
    description: `Recirculating linear ball bushing ${des} for a Ø${d} mm hardened rod.`,
    tags: ['linear bearing', 'bushing', des, 'بلبرینگ خطی'],
    specs: { bore_mm: d, outer_diameter_mm: D, length_mm: L },
    mass_g: steelRingMass(d, D, L, 0.45),
    geometry: {
      primitives: [
        tube(D / 2, d / 2 + 0.6, L, [0, 0, 0], COLOR.chrome, 'metal'),
        tube(d / 2 + 0.6, d / 2, L - 1.2, [0, 0, 0], COLOR.black, 'plastic'),
        tube(D / 2 + 0.05, D / 2 - 0.4, 1.1, [0, 0, L * 0.3], COLOR.darkSteel, 'metal'),
        tube(D / 2 + 0.05, D / 2 - 0.4, 1.1, [0, 0, -L * 0.3], COLOR.darkSteel, 'metal'),
      ],
    },
    ports: ringPorts(d, D, L),
  }),
);

export const BEARINGS: ModuleDef[] = [...deepGroove, ...flanged, ...needle, ...cylindrical, ...tapered, ...thrust, ...linear];
