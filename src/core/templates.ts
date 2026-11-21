import { circlePoints, extrude, rectPoints, tube, cyl } from './catalog/helpers';
import type { Feature } from './solid';
import { bentFlange } from './templateBent';
import { slottedPlate, stockBlock } from './templateStock';
import { PROCESS_LABEL, type Category, type Geometry, type ManufacturingProcess, type MechPort, type ModuleDef, type SpecValue, type Vec2, type Vec3 } from './types';

/**
 * Parametric mechanical parts. A template turns a handful of numbers into a full
 * ModuleDef (geometry + ports + specs), so custom brackets, plates, gears and shafts
 * behave exactly like catalog parts everywhere in the studio.
 */

export interface TemplateParam {
  key: string;
  label: string;
  unit?: string;
  default: number;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
}

export interface TemplateResult {
  geometry: Geometry;
  ports: MechPort[];
  specs: Record<string, SpecValue>;
  /** Solid volume in mm³, for the mass estimate. */
  volume?: number;
  /** The same part as real solid geometry for the CAD kernel. Absent for multi-material parts. */
  features?: Feature[];
}

export const TEMPLATE_FAMILY_LABEL = {
  stock: 'Stock',
  profiles: 'Plates & profiles',
  sheet: 'Sheet metal',
  mounts: 'Mounts',
  round: 'Round parts',
  drive: 'Drive',
} as const;

export type TemplateFamily = keyof typeof TEMPLATE_FAMILY_LABEL;

export interface PartTemplate {
  id: string;
  name: string;
  description: string;
  category: Category;
  family: TemplateFamily;
  recommendedProcess?: ManufacturingProcess;
  params: TemplateParam[];
  build(p: Record<string, number>, color: string): TemplateResult;
}

export interface TemplateMaterial {
  id: string;
  name: string;
  color: string;
  kind: 'metal' | 'plastic';
  /** g / mm³ */
  density: number;
  /** How a part of this material is usually made; the user can choose another process. */
  process: ManufacturingProcess;
}

export const TEMPLATE_MATERIALS: TemplateMaterial[] = [
  { id: 'aluminium', name: 'Aluminium 6061', color: '#c9cdd3', kind: 'metal', density: 2.7e-3, process: 'cnc' },
  { id: 'steel', name: 'Steel', color: '#9aa0a8', kind: 'metal', density: 7.85e-3, process: 'cnc' },
  { id: 'pla', name: 'PLA', color: '#e2742b', kind: 'plastic', density: 1.24e-3, process: '3d-print' },
  { id: 'petg', name: 'PETG', color: '#2f7fd1', kind: 'plastic', density: 1.27e-3, process: '3d-print' },
  { id: 'tpu', name: 'TPU', color: '#1c1d21', kind: 'plastic', density: 1.21e-3, process: '3d-print' },
  { id: 'acrylic', name: 'Acrylic', color: '#bfe3ee', kind: 'plastic', density: 1.18e-3, process: 'laser-cut' },
  { id: 'plywood', name: 'Plywood', color: '#c8a36a', kind: 'plastic', density: 0.6e-3, process: 'laser-cut' },
  // The grades a robot's made parts are usually of (brief 137). Densities from the usual handbooks; those of brass and of carbon-fibre plate vary by a few per cent with the alloy and the lay-up.
  { id: 'aluminium-5052', name: 'Aluminium 5052', color: '#cdd1d6', kind: 'metal', density: 2.68e-3, process: 'sheet-metal' },
  { id: 'aluminium-7075', name: 'Aluminium 7075', color: '#bfc4cb', kind: 'metal', density: 2.81e-3, process: 'cnc' },
  { id: 'stainless-304', name: 'Stainless steel 304', color: '#b4b9c0', kind: 'metal', density: 7.93e-3, process: 'cnc' },
  { id: 'brass', name: 'Brass', color: '#c9a44c', kind: 'metal', density: 8.5e-3, process: 'cnc' },
  { id: 'titanium-gr5', name: 'Titanium Grade 5', color: '#a5a8ad', kind: 'metal', density: 4.43e-3, process: 'cnc' },
  { id: 'pom', name: 'POM (acetal)', color: '#f2f2ee', kind: 'plastic', density: 1.41e-3, process: 'cnc' },
  { id: 'nylon-pa12', name: 'Nylon PA12', color: '#e9e7e1', kind: 'plastic', density: 1.01e-3, process: '3d-print' },
  { id: 'abs', name: 'ABS', color: '#d8d6cf', kind: 'plastic', density: 1.04e-3, process: '3d-print' },
  { id: 'asa', name: 'ASA', color: '#3b3d42', kind: 'plastic', density: 1.07e-3, process: '3d-print' },
  { id: 'polycarbonate', name: 'Polycarbonate', color: '#cfe2ea', kind: 'plastic', density: 1.2e-3, process: 'laser-cut' },
  { id: 'carbon-fibre', name: 'Carbon-fibre plate', color: '#23252a', kind: 'plastic', density: 1.55e-3, process: 'cnc' },
];

/** Density in g/mm³ of a material given by template id ("pla") or display name ("PLA"); undefined when unknown. */
export const densityOf = (material: string | undefined): number | undefined => TEMPLATE_MATERIALS.find((m) => m.id === material || m.name === material)?.density;

const r2 = (n: number) => Math.round(n * 100) / 100;
const circleArea = (d: number) => (Math.PI * d * d) / 4;

/** Evenly spaced hole centres on a rectangle inset from the edges. */
function gridHoles(w: number, h: number, nx: number, ny: number, inset: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = nx === 1 ? 0 : -w / 2 + inset + (ix * (w - 2 * inset)) / (nx - 1);
      const y = ny === 1 ? 0 : -h / 2 + inset + (iy * (h - 2 * inset)) / (ny - 1);
      pts.push([r2(x), r2(y)]);
    }
  }
  return pts;
}

const plate: PartTemplate = {
  id: 'plate',
  name: 'Plate with holes',
  description: 'Flat rectangular plate with rounded corners and a grid of through-holes. Lies in XY, bottom face on z = 0.',
  category: 'structure',
  family: 'profiles',
  params: [
    { key: 'width', label: 'Width (X)', unit: 'mm', default: 120, min: 5, max: 2000 },
    { key: 'depth', label: 'Depth (Y)', unit: 'mm', default: 80, min: 5, max: 2000 },
    { key: 'thickness', label: 'Thickness', unit: 'mm', default: 3, min: 0.5, max: 100, step: 0.5 },
    { key: 'corner_radius', label: 'Corner radius', unit: 'mm', default: 4, min: 0, max: 500 },
    { key: 'holes_x', label: 'Holes along X', default: 2, min: 0, max: 40, integer: true },
    { key: 'holes_y', label: 'Holes along Y', default: 2, min: 0, max: 40, integer: true },
    { key: 'hole_diameter', label: 'Hole diameter', unit: 'mm', default: 3.2, min: 0.5, max: 100, step: 0.1 },
    { key: 'hole_inset', label: 'Hole inset from edge', unit: 'mm', default: 6, min: 1, max: 500 },
  ],
  build(p, color) {
    const holes = p.holes_x > 0 && p.holes_y > 0 ? gridHoles(p.width, p.depth, p.holes_x, p.holes_y, p.hole_inset) : [];
    const t = p.thickness;
    return {
      geometry: {
        primitives: [
          extrude(rectPoints(p.width, p.depth, p.corner_radius), t, [0, 0, t / 2], color, 'metal', {
            circles: holes.map(([x, y]) => [x, y, p.hole_diameter / 2] as Vec3),
          }),
        ],
      },
      ports: [
        { id: 'top', kind: 'face', position: [0, 0, t], axis: [0, 0, 1], note: 'Top face centre' },
        { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Bottom face centre' },
        ...holes.map(([x, y], i) => ({ id: `hole${i + 1}`, kind: 'hole' as const, position: [x, y, t] as Vec3, axis: [0, 0, 1] as Vec3, diameter: p.hole_diameter, length: t })),
      ],
      specs: { size_mm: `${p.width}×${p.depth}×${t}`, holes: holes.length, hole_diameter_mm: p.hole_diameter },
      volume: (p.width * p.depth - holes.length * circleArea(p.hole_diameter)) * t,
      features: [
        { op: 'extrude', sketch: { type: 'rect', width: p.width, height: p.depth, radius: Math.min(p.corner_radius, p.width / 2, p.depth / 2) }, height: t },
        ...holes.map(([x, y]): Feature => ({ op: 'hole', diameter: p.hole_diameter, at: [x, y, t] })),
      ],
    };
  },
};

const lBracket: PartTemplate = {
  id: 'l_bracket',
  name: 'L-bracket',
  description: 'Right-angle bracket: a base leg along +X on z = 0 and an upright leg along +Z, both with a row of holes.',
  category: 'structure',
  family: 'mounts',
  params: [
    { key: 'width', label: 'Width (Y)', unit: 'mm', default: 40, min: 5, max: 1000 },
    { key: 'base_length', label: 'Base leg length', unit: 'mm', default: 40, min: 5, max: 1000 },
    { key: 'upright_height', label: 'Upright leg height', unit: 'mm', default: 40, min: 5, max: 1000 },
    { key: 'thickness', label: 'Thickness', unit: 'mm', default: 3, min: 0.5, max: 50, step: 0.5 },
    { key: 'holes_per_leg', label: 'Holes per leg', default: 2, min: 0, max: 20, integer: true },
    { key: 'hole_diameter', label: 'Hole diameter', unit: 'mm', default: 4.3, min: 0.5, max: 50, step: 0.1 },
  ],
  build(p, color) {
    const t = p.thickness;
    const n = p.holes_per_leg;
    const ys = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : r2(-p.width / 2 + p.width / (2 * n) + (i * p.width) / n)));
    const baseX = r2(t + (p.base_length - t) / 2);
    const upZ = r2(t + (p.upright_height - t) / 2);
    const r = p.hole_diameter / 2;
    return {
      geometry: {
        primitives: [
          extrude(rectPoints(p.base_length, p.width), t, [p.base_length / 2, 0, t / 2], color, 'metal', {
            circles: ys.map((y) => [baseX - p.base_length / 2, y, r] as Vec3),
          }),
          // Upright: outline drawn in XY (X = height, Y = width) and rotated so +X becomes +Z.
          extrude(rectPoints(p.upright_height, p.width), t, [t / 2, 0, p.upright_height / 2], color, 'metal', {
            circles: ys.map((y) => [upZ - p.upright_height / 2, y, r] as Vec3),
            rotation: [0, -90, 0],
          }),
        ],
      },
      ports: [
        { id: 'base', kind: 'face', position: [p.base_length / 2, 0, 0], axis: [0, 0, -1], note: 'Underside of the base leg' },
        { id: 'back', kind: 'face', position: [0, 0, p.upright_height / 2], axis: [-1, 0, 0], note: 'Back of the upright leg' },
        ...ys.map((y, i) => ({ id: `base_hole${i + 1}`, kind: 'hole' as const, position: [baseX, y, t] as Vec3, axis: [0, 0, 1] as Vec3, diameter: p.hole_diameter })),
        ...ys.map((y, i) => ({ id: `upright_hole${i + 1}`, kind: 'hole' as const, position: [t, y, upZ] as Vec3, axis: [1, 0, 0] as Vec3, diameter: p.hole_diameter })),
      ],
      specs: { size_mm: `${p.base_length}×${p.width}×${p.upright_height}`, thickness_mm: t, hole_diameter_mm: p.hole_diameter },
      volume: (p.base_length * p.width + (p.upright_height - t) * p.width - 2 * n * circleArea(p.hole_diameter)) * t,
      features: [
        { op: 'box', size: [p.base_length, p.width, t], center: [p.base_length / 2, 0, t / 2] },
        { op: 'box', size: [t, p.width, p.upright_height], center: [t / 2, 0, p.upright_height / 2] },
        // The bend: a real bracket has a radius in the inside corner, where the two legs meet.
        ...(Math.min(p.base_length, p.upright_height) > 3 * t ? [{ op: 'fillet', radius: t, edges: { direction: 'Y', near: [t, 0, t] } } as Feature] : []),
        ...ys.map((y): Feature => ({ op: 'hole', diameter: p.hole_diameter, at: [baseX, y, t] })),
        ...ys.map((y): Feature => ({ op: 'hole', diameter: p.hole_diameter, at: [t, y, upZ], axis: [-1, 0, 0], depth: t })),
      ],
    };
  },
};

const nema17Mount: PartTemplate = {
  id: 'nema17_mount',
  name: 'NEMA 17 motor mount',
  description: 'L-bracket with the NEMA 17 pattern (Ø22.5 pilot, 4× M3 on 31 mm) in the upright leg. The motor sits over the base on the −X side; its shaft passes through toward +X.',
  category: 'structure',
  family: 'mounts',
  params: [
    { key: 'width', label: 'Width (Y)', unit: 'mm', default: 50, min: 44, max: 200 },
    { key: 'base_length', label: 'Base leg length', unit: 'mm', default: 50, min: 15, max: 300 },
    { key: 'shaft_height', label: 'Shaft centre height', unit: 'mm', default: 28, min: 24, max: 200 },
    { key: 'thickness', label: 'Thickness', unit: 'mm', default: 3, min: 1, max: 20, step: 0.5 },
    { key: 'base_hole_diameter', label: 'Base hole diameter', unit: 'mm', default: 4.3, min: 1, max: 20, step: 0.1 },
  ],
  build(p, color) {
    const t = p.thickness;
    const H = p.shaft_height + 24;
    const cz = p.shaft_height - H / 2;
    const pattern: Vec2[] = [[15.5, 15.5], [-15.5, 15.5], [-15.5, -15.5], [15.5, -15.5]];
    // Base holes sit at the far end of the base, in world coordinates.
    const holeX = r2(-(p.base_length - 8));
    const baseHoles: Vec2[] = [[holeX, r2(p.width / 2 - 8)], [holeX, r2(-p.width / 2 + 8)]];
    return {
      geometry: {
        primitives: [
          // Base leg: x ∈ [−base_length, 0], z ∈ [0, t].
          extrude(rectPoints(p.base_length, p.width), t, [-p.base_length / 2, 0, t / 2], color, 'metal', {
            circles: baseHoles.map(([x, y]) => [x + p.base_length / 2, y, p.base_hole_diameter / 2] as Vec3),
          }),
          // Upright: outline drawn with local X = height, rotated so local X → world +Z; x ∈ [−t, 0].
          extrude(rectPoints(H, p.width), t, [-t / 2, 0, H / 2], color, 'metal', {
            circles: [[cz, 0, 11.25], ...pattern.map(([a, b]) => [cz + a, b, 1.6] as Vec3)],
            rotation: [0, -90, 0],
          }),
        ],
      },
      ports: [
        { id: 'motor_face', kind: 'face', position: [-t, 0, p.shaft_height], axis: [-1, 0, 0], note: 'Mate the motor "face" port here; the shaft passes through toward +X' },
        { id: 'pilot', kind: 'hole', position: [0, 0, p.shaft_height], axis: [1, 0, 0], diameter: 22.5, note: 'Shaft / pilot opening' },
        { id: 'base', kind: 'face', position: [-p.base_length / 2, 0, 0], axis: [0, 0, -1], note: 'Underside of the base' },
        ...baseHoles.map(([x, y], i) => ({ id: `base_hole${i + 1}`, kind: 'hole' as const, position: [x, y, t] as Vec3, axis: [0, 0, 1] as Vec3, diameter: p.base_hole_diameter })),
      ],
      specs: { pattern: 'NEMA 17 (31 mm, M3)', shaft_height_mm: p.shaft_height, thickness_mm: t, size_mm: `${p.base_length}×${p.width}×${H}` },
      volume: (p.base_length * p.width + H * p.width - circleArea(22.5)) * t,
      features: [
        { op: 'box', size: [p.base_length, p.width, t], center: [-p.base_length / 2, 0, t / 2] },
        { op: 'box', size: [t, p.width, H], center: [-t / 2, 0, H / 2] },
        ...(p.base_length > 3 * t ? [{ op: 'fillet', radius: t, edges: { direction: 'Y', near: [-t, 0, t] } } as Feature] : []),
        // Drilled from the front face (x = 0) through the upright only.
        { op: 'hole', diameter: 22.5, at: [0, 0, p.shaft_height], axis: [-1, 0, 0], depth: t },
        ...pattern.map(([a, b]): Feature => ({ op: 'hole', diameter: 3.2, at: [0, b, p.shaft_height + a], axis: [-1, 0, 0], depth: t })),
        ...baseHoles.map(([x, y]): Feature => ({ op: 'hole', diameter: p.base_hole_diameter, at: [x, y, t] })),
      ],
    };
  },
};

const shaft: PartTemplate = {
  id: 'shaft',
  name: 'Shaft / axle',
  description: 'Plain round shaft along Z, centred on the origin.',
  category: 'linear',
  family: 'round',
  params: [
    { key: 'diameter', label: 'Diameter', unit: 'mm', default: 8, min: 0.5, max: 200, step: 0.5 },
    { key: 'length', label: 'Length', unit: 'mm', default: 100, min: 1, max: 3000 },
  ],
  build(p, color) {
    return {
      geometry: { primitives: [cyl(p.diameter / 2, p.length, [0, 0, 0], color, 'metal')] },
      ports: [
        { id: 'axis', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, 1], diameter: p.diameter, length: p.length, note: 'Shaft centre' },
        { id: 'end_a', kind: 'shaft', position: [0, 0, -p.length / 2], axis: [0, 0, -1], diameter: p.diameter },
        { id: 'end_b', kind: 'shaft', position: [0, 0, p.length / 2], axis: [0, 0, 1], diameter: p.diameter },
      ],
      specs: { diameter_mm: p.diameter, length_mm: p.length },
      volume: circleArea(p.diameter) * p.length,
      features: [
        { op: 'cylinder', radius: p.diameter / 2, height: p.length, base: [0, 0, -p.length / 2] },
        // Both ends get the small lead-in chamfer every turned shaft has.
        { op: 'chamfer', distance: Math.min(0.5, p.diameter / 10), edges: { plane: 'XY', at: p.length / 2 } },
        { op: 'chamfer', distance: Math.min(0.5, p.diameter / 10), edges: { plane: 'XY', at: -p.length / 2 } },
      ],
    };
  },
};

const spacer: PartTemplate = {
  id: 'spacer',
  name: 'Spacer / bushing',
  description: 'Round tube along Z, bottom face on z = 0. Use it as a spacer, sleeve or plain bushing.',
  category: 'fastener',
  family: 'round',
  params: [
    { key: 'outer_diameter', label: 'Outer diameter', unit: 'mm', default: 8, min: 1, max: 500, step: 0.5 },
    { key: 'inner_diameter', label: 'Inner diameter', unit: 'mm', default: 3.2, min: 0.5, max: 499, step: 0.1 },
    { key: 'length', label: 'Length', unit: 'mm', default: 10, min: 0.5, max: 1000, step: 0.5 },
  ],
  build(p, color) {
    const inner = Math.min(p.inner_diameter, p.outer_diameter - 0.4);
    return {
      geometry: { primitives: [tube(p.outer_diameter / 2, inner / 2, p.length, [0, 0, p.length / 2], color, 'metal')] },
      ports: [
        { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: inner, length: p.length },
        { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
        { id: 'top', kind: 'face', position: [0, 0, p.length], axis: [0, 0, 1] },
      ],
      specs: { outer_diameter_mm: p.outer_diameter, inner_diameter_mm: inner, length_mm: p.length },
      volume: (circleArea(p.outer_diameter) - circleArea(inner)) * p.length,
      features: [
        { op: 'cylinder', radius: p.outer_diameter / 2, height: p.length },
        { op: 'hole', diameter: inner, at: [0, 0, p.length] },
      ],
    };
  },
};

const spurGear: PartTemplate = {
  id: 'spur_gear',
  name: 'Spur gear',
  description: 'Metric spur gear along Z. Pitch diameter = module × teeth; two gears mesh when their centres are (d1 + d2) / 2 apart. Tooth shape is simplified (trapezoidal), fine for layout — not for manufacturing.',
  category: 'transmission',
  family: 'drive',
  params: [
    { key: 'module', label: 'Module', unit: 'mm', default: 1, min: 0.2, max: 20, step: 0.1 },
    { key: 'teeth', label: 'Teeth', default: 24, min: 6, max: 400, integer: true },
    { key: 'width', label: 'Face width', unit: 'mm', default: 8, min: 0.5, max: 300, step: 0.5 },
    { key: 'bore', label: 'Bore', unit: 'mm', default: 5, min: 0.5, max: 300, step: 0.5 },
  ],
  build(p, color) {
    const z = p.teeth;
    const pitchR = (p.module * z) / 2;
    const tipR = pitchR + p.module;
    const rootR = Math.max(pitchR - 1.25 * p.module, p.bore / 2 + 0.5);
    const tau = (2 * Math.PI) / z;
    const pts: Vec2[] = [];
    const at = (r: number, a: number): Vec2 => [Math.round(r * Math.cos(a) * 1000) / 1000, Math.round(r * Math.sin(a) * 1000) / 1000];
    for (let i = 0; i < z; i++) {
      const c = i * tau;
      pts.push(at(rootR, c - 0.3 * tau), at(pitchR, c - 0.25 * tau), at(tipR, c - 0.11 * tau), at(tipR, c + 0.11 * tau), at(pitchR, c + 0.25 * tau), at(rootR, c + 0.3 * tau));
    }
    const bore = Math.min(p.bore, 2 * rootR - 1);
    return {
      geometry: { primitives: [extrude(pts, p.width, [0, 0, 0], color, 'metal', { circles: [[0, 0, bore / 2]] })] },
      ports: [
        { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: bore, length: p.width },
        { id: 'mesh', kind: 'axis', position: [r2(pitchR), 0, 0], axis: [1, 0, 0], note: 'Pitch point — the mating gear touches here' },
      ],
      specs: { module_mm: p.module, teeth: z, pitch_diameter_mm: r2(2 * pitchR), outer_diameter_mm: r2(2 * tipR), face_width_mm: p.width, bore_mm: bore },
      volume: (circleArea(2 * pitchR) - circleArea(bore)) * p.width,
      features: [
        { op: 'extrude', sketch: { type: 'polygon', points: pts }, height: p.width, offset: -p.width / 2 },
        { op: 'hole', diameter: bore, at: [0, 0, p.width / 2] },
      ],
    };
  },
};

const wheelTemplate: PartTemplate = {
  id: 'wheel',
  name: 'Wheel',
  description: 'Simple wheel along Z: rubber tyre on a hub with a bore.',
  category: 'wheel',
  family: 'drive',
  params: [
    { key: 'diameter', label: 'Diameter', unit: 'mm', default: 80, min: 10, max: 1000 },
    { key: 'width', label: 'Width', unit: 'mm', default: 25, min: 2, max: 500 },
    { key: 'bore', label: 'Bore', unit: 'mm', default: 6, min: 1, max: 100, step: 0.5 },
    { key: 'tyre_thickness', label: 'Tyre thickness', unit: 'mm', default: 6, min: 0.5, max: 100 },
  ],
  build(p, color) {
    const R = p.diameter / 2;
    const tyre = Math.min(p.tyre_thickness, R - p.bore / 2 - 1);
    return {
      geometry: {
        primitives: [
          tube(R, R - tyre, p.width, [0, 0, 0], '#141416', 'rubber'),
          tube(R - tyre, p.bore / 2, p.width * 0.85, [0, 0, 0], color, 'metal'),
        ],
      },
      ports: [
        { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: p.bore, length: p.width * 0.85 },
        { id: 'contact', kind: 'axis', position: [0, -R, 0], axis: [0, -1, 0], note: 'Ground contact point' },
      ],
      specs: { diameter_mm: p.diameter, width_mm: p.width, bore_mm: p.bore, circumference_mm: r2(Math.PI * p.diameter) },
      volume: (circleArea(p.diameter - 2 * tyre) - circleArea(p.bore)) * p.width * 0.85,
    };
  },
};

const disc: PartTemplate = {
  id: 'disc',
  name: 'Disc / flange',
  description: 'Round plate along Z with a centre bore and a bolt circle. Bottom face on z = 0.',
  category: 'structure',
  family: 'profiles',
  params: [
    { key: 'diameter', label: 'Diameter', unit: 'mm', default: 60, min: 4, max: 2000 },
    { key: 'thickness', label: 'Thickness', unit: 'mm', default: 4, min: 0.5, max: 200, step: 0.5 },
    { key: 'bore', label: 'Centre bore', unit: 'mm', default: 8, min: 0, max: 1000, step: 0.5 },
    { key: 'bolt_count', label: 'Bolt holes', default: 4, min: 0, max: 60, integer: true },
    { key: 'bolt_circle', label: 'Bolt circle diameter', unit: 'mm', default: 44, min: 2, max: 2000 },
    { key: 'bolt_diameter', label: 'Bolt hole diameter', unit: 'mm', default: 3.2, min: 0.5, max: 50, step: 0.1 },
  ],
  build(p, color) {
    const t = p.thickness;
    const bolts: Vec2[] = Array.from({ length: p.bolt_count }, (_, i) => {
      const a = (2 * Math.PI * i) / p.bolt_count;
      return [r2((p.bolt_circle / 2) * Math.cos(a)), r2((p.bolt_circle / 2) * Math.sin(a))];
    });
    const circles: Vec3[] = [...(p.bore > 0 ? [[0, 0, p.bore / 2] as Vec3] : []), ...bolts.map(([x, y]) => [x, y, p.bolt_diameter / 2] as Vec3)];
    return {
      geometry: { primitives: [extrude(circlePoints(p.diameter / 2, 64), t, [0, 0, t / 2], color, 'metal', { circles })] },
      ports: [
        ...(p.bore > 0 ? [{ id: 'bore', kind: 'bore' as const, position: [0, 0, 0] as Vec3, axis: [0, 0, 1] as Vec3, diameter: p.bore, length: t }] : []),
        { id: 'top', kind: 'face', position: [0, 0, t], axis: [0, 0, 1] },
        { id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] },
        ...bolts.map(([x, y], i) => ({ id: `hole${i + 1}`, kind: 'hole' as const, position: [x, y, t] as Vec3, axis: [0, 0, 1] as Vec3, diameter: p.bolt_diameter })),
      ],
      specs: { diameter_mm: p.diameter, thickness_mm: t, bore_mm: p.bore, bolt_circle_mm: p.bolt_circle, bolt_holes: p.bolt_count },
      volume: (circleArea(p.diameter) - circleArea(p.bore) - p.bolt_count * circleArea(p.bolt_diameter)) * t,
      features: [
        { op: 'cylinder', radius: p.diameter / 2, height: t },
        ...(p.bore > 0 ? [{ op: 'hole', diameter: p.bore, at: [0, 0, t] } as Feature] : []),
        ...bolts.map(([x, y]): Feature => ({ op: 'hole', diameter: p.bolt_diameter, at: [x, y, t] })),
      ],
    };
  },
};

export const TEMPLATES: PartTemplate[] = [plate, lBracket, nema17Mount, disc, shaft, spacer, spurGear, wheelTemplate, stockBlock, slottedPlate, bentFlange];

export function getTemplate(id: string): PartTemplate {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown template "${id}". Templates: ${TEMPLATES.map((x) => x.id).join(', ')}.`);
  return t;
}

/** Fills in defaults and clamps every parameter to its allowed range. */
export function resolveParams(template: PartTemplate, given: Record<string, number> = {}): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(given)) {
    if (!template.params.some((d) => d.key === k)) {
      throw new Error(`Template "${template.id}" has no parameter "${k}". Parameters: ${template.params.map((d) => d.key).join(', ')}.`);
    }
  }
  for (const d of template.params) {
    let v = given[d.key] ?? d.default;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`Parameter "${d.key}" must be a number.`);
    if (d.integer) v = Math.round(v);
    out[d.key] = Math.min(d.max, Math.max(d.min, v));
  }
  return out;
}

export interface TemplateRequest {
  template: string;
  params?: Record<string, number>;
  material?: string;
  /** How the part will be made; defaults to the template's recommendation or material's usual process. */
  process?: ManufacturingProcess;
  name?: string;
  /** Module id; generated when omitted. */
  id?: string;
}

/** Builds a complete custom module from a template request. */
export function buildTemplateModule(req: TemplateRequest): ModuleDef {
  const template = getTemplate(req.template);
  const params = resolveParams(template, req.params);
  const material = TEMPLATE_MATERIALS.find((m) => m.id === (req.material ?? 'aluminium'));
  if (!material) throw new Error(`Unknown material "${req.material}". Materials: ${TEMPLATE_MATERIALS.map((m) => m.id).join(', ')}.`);
  if (req.process !== undefined && !(req.process in PROCESS_LABEL)) throw new Error(`Unknown process "${req.process}". Processes: ${Object.keys(PROCESS_LABEL).join(', ')}.`);
  const built = template.build(params, material.color);
  for (const prim of built.geometry.primitives) {
    if (prim.material !== 'rubber') prim.material = material.kind;
  }
  const slug = (req.name ?? template.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || template.id;
  return {
    id: req.id ?? `custom.${slug}`.slice(0, 80),
    name: req.name?.trim() || template.name,
    domain: 'mechanical',
    category: template.category,
    subcategory: `Custom · ${template.name}`,
    description: template.description,
    tags: ['custom', template.id, material.id],
    specs: { ...built.specs, material: material.name },
    ...(built.volume !== undefined ? { mass_g: Math.round(built.volume * material.density * 10) / 10 } : {}),
    geometry: built.geometry,
    ports: built.ports,
    refPrefix: 'P',
    source: 'project',
    manufacturing: { process: req.process ?? template.recommendedProcess ?? material.process, material: material.name },
    ...(built.features ? { solid: { features: built.features, color: material.color } } : {}),
    parametric: { template: template.id, params, material: material.id },
  };
}
