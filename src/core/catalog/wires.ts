import type { Geometry, ModuleDef } from '../types';
import { builtin, cyl } from './helpers';

/**
 * Wires (the Wires group, brief 58). A module here is a *kind* of wire: what runs inside
 * it, how thick it is, how tightly it may bend. Kinds that share a `subcategory` are the
 * standard sizes of one family, and a wire can be changed from one to another. Its shape
 * in the catalogue is a short sample piece; in a robot a wire is as long as it is
 * (core/wires.ts) and is drawn `outer_diameter_mm` thick in the colour of the sample.
 *
 * Conductor areas are the AWG standard (ASTM B258). Outside diameters are typical of
 * silicone-insulated hook-up wire and differ a little from maker to maker; bend radii are
 * a rule of thumb (about three times the thickness of one wire). No current rating is
 * given: it depends on the insulation, the run and the cooling — take it from the maker.
 */

/** A 40 mm piece lying along X. */
const piece = (diameter: number, color: string): Geometry => ({ primitives: [cyl(diameter / 2, 40, [0, 0, 0], color, 'rubber', { rotation: [0, 90, 0] })] });

/** gauge (AWG), conductor (mm²), outside diameter of one insulated wire (mm), tightest bend (mm) */
const SIZES: [gauge: number, area: number, outer: number, bend: number][] = [
  [28, 0.081, 1.2, 4],
  [26, 0.129, 1.5, 5],
  [24, 0.205, 1.6, 5],
  [22, 0.326, 1.7, 5],
  [20, 0.518, 1.8, 6],
  [18, 0.823, 2.3, 7],
  [16, 1.31, 3.0, 9],
  [14, 2.08, 3.5, 10],
  [12, 3.31, 4.5, 14],
];

const single = ([gauge, area, outer, bend]: (typeof SIZES)[number]): ModuleDef =>
  builtin({
    id: `wire.single.${gauge}awg`,
    name: `Wire ${gauge} AWG`,
    domain: 'mechanical',
    category: 'wire',
    subcategory: 'Single wire',
    description: `One stranded, silicone-insulated wire, ${gauge} AWG (${area} mm² of copper): the ordinary hook-up wire between two pins. The outside diameter is typical of silicone wire of this size and the bend radius a rule of thumb — check the wire you buy.`,
    tags: ['wire', 'single', 'hook-up', 'silicone', 'signal', 'سیم'],
    specs: { conductors: 1, gauge_awg: gauge, conductor_mm2: area, outer_diameter_mm: outer, min_bend_radius_mm: bend },
    geometry: piece(outer, '#d9a21b'),
  });

const pair = ([gauge, area, one, bend]: (typeof SIZES)[number]): ModuleDef => {
  // Two wires side by side are 2 × as wide as one; drawn round at 80 % of that — between their width and the round of the same section.
  const outer = Math.round(2 * one * 0.8 * 10) / 10;
  return builtin({
    id: `wire.pair.${gauge}awg`,
    name: `Wire pair ${gauge} AWG (red / black)`,
    domain: 'mechanical',
    category: 'wire',
    subcategory: 'Power pair',
    description: `Two very flexible silicone-insulated wires, supply and return, ${gauge} AWG (${area} mm² each): battery and regulator leads. Drawn as one round wire of ${outer} mm, a little under the ${2 * one} mm the two are wide side by side. The bend radius is a rule of thumb — check the wire you buy.`,
    tags: ['wire', 'pair', 'silicone', 'power', 'battery lead', 'سیم'],
    specs: { conductors: 2, gauge_awg: gauge, conductor_mm2: area, outer_diameter_mm: outer, min_bend_radius_mm: bend },
    geometry: piece(outer, '#b53a2f'),
  });
};

const servoLead = builtin({
  id: 'wire.servo-lead.22awg',
  name: 'Servo lead, 3 × 22 AWG',
  domain: 'mechanical',
  category: 'wire',
  subcategory: 'Servo lead',
  description:
    'The flat three-wire lead of an RC servo: signal, supply and ground, 22 AWG, with a 2.54 mm JR / Futaba plug. A standard servo comes with about 300 mm of it; a longer run needs an extension lead. Drawn round at 2.9 mm — the flat lead is about 4.2 × 1.4 mm; the bend radius is a rule of thumb, not a maker\'s figure.',
  tags: ['servo', 'lead', 'extension', 'wire', 'jr', 'futaba', 'سیم'],
  specs: { conductors: 3, gauge_awg: 22, conductor_mm2: 0.326, outer_diameter_mm: 2.9, min_bend_radius_mm: 6, plug: 'JR / Futaba 3-pin, 2.54 mm' },
  geometry: piece(2.9, '#8a5a3c'),
});

const airTube = builtin({
  id: 'wire.tube.pu-6x4',
  name: 'Pneumatic tube PU 6 × 4 mm',
  domain: 'mechanical',
  category: 'wire',
  subcategory: 'Pneumatic tube',
  description: 'Polyurethane air line, 6 mm outside and 4 mm inside, for push-in fittings: grippers, suction cups, small cylinders. A hose is laid, tied and checked like any wire. Pressure and bend radius are typical of PU tube of this size, not one maker\'s data.',
  tags: ['tube', 'hose', 'pneumatic', 'air', 'pu', 'piping', 'شلنگ'],
  specs: { outer_diameter_mm: 6, inner_diameter_mm: 4, min_bend_radius_mm: 15, max_pressure_bar: 8, medium: 'compressed air' },
  geometry: piece(6, '#3b7dd8'),
});

export const WIRES: ModuleDef[] = [...SIZES.map(single), ...SIZES.filter(([gauge]) => gauge <= 20).map(pair), servoLead, airTube];
