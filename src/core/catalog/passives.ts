import type { ModuleDef, PinDef, Primitive } from '../types';
import { COLOR, box, builtin, cyl, sphere } from './helpers';

const resistorSource = 'https://www.vishay.com/docs/28724/mrs16m25.pdf';
const ceramicSource = 'https://search.kemet.com/component-documentation/download/specsheet/C315C104K5R5TA';
const aluminumSource = 'https://na.industrial.panasonic.com/products/capacitors/aluminum-electrolytic-capacitors/lineup/aluminum-electrolytic-capacitors-radial-lead-type/series/83367/model/83807';
const tantalumSource = 'https://search.kemet.com/download/specsheet/T350E106K016AT';
const tantalumMarkings = 'https://content.kemet.com/datasheets/KEM_T2043_T35X.pdf';

const twoPins = (pitch: number, polarized = false): PinDef[] => [
  { id: '1', name: polarized ? '+' : '1', kind: 'passive', side: 'left', pos: [-pitch / 2, 0], ...(polarized ? { functions: ['POSITIVE_TERMINAL'] } : {}) },
  { id: '2', name: polarized ? '−' : '2', kind: 'passive', side: 'right', pos: [pitch / 2, 0], ...(polarized ? { functions: ['NEGATIVE_TERMINAL'] } : {}) },
];
const radialLeads = (pitch: number, diameter: number): Primitive[] => [-pitch / 2, pitch / 2].map((x) => cyl(diameter / 2, 3, [x, 0, -1.5], COLOR.chrome, 'metal'));

function resistor(ohms: number, label: string, code: string): ModuleDef {
  return builtin({
    id: `passive.resistor.mrs25-${ohms}`, name: `${label} resistor · 1% · 0.6 W`,
    domain: 'electronic', category: 'passive', subcategory: 'Metal film resistor', refPrefix: 'R', manufacturer: 'Vishay BCcomponents',
    description: 'MRS25 metal-film resistor. Datasheet maximum body Ø2.5 × 6.5 mm; 0.6 W rating at 70°C subject to thermal limits. Non-polarized. Formed 10.16 mm lead pitch, seating and bends are simplified illustrative geometry; review the footprint before fabrication.',
    tags: ['resistor', 'metal-film', 'axial', 'through-hole', 'non-polarized', label],
    specs: { resistance_ohm: ohms, tolerance_pct: 1, power_W: 0.6, max_operating_V: 350, tcr_ppm_K: 50, body_diameter_max_mm: 2.5, body_length_max_mm: 6.5, lead_diameter_mm: 0.6, formed_pitch_mm: 10.16, polarity: 'non-polarized', manufacturer_part: `MRS25000C${code}FCT00`, datasheet_url: resistorSource },
    mass_g: 0.22, pins: twoPins(10.16), footprint: { width: 11.8, height: 3.8 },
    geometry: { primitives: [
      cyl(1.25, 6.5, [0, 0, 1.6], COLOR.blue, 'plastic', { rotation: [0, 90, 0] }),
      cyl(0.3, 10.16, [0, 0, 1.6], COLOR.chrome, 'metal', { rotation: [0, 90, 0] }),
      ...[-5.08, 5.08].map((x) => cyl(0.3, 4, [x, 0, -0.4], COLOR.chrome, 'metal')),
    ] },
    schematicSymbol: { kind: 'resistor', value: `${label} · 1%` },
  });
}

const ceramic = builtin({
  id: 'passive.capacitor.c315-100nf-50v', name: '100 nF ceramic capacitor · 50 V',
  domain: 'electronic', category: 'passive', subcategory: 'Ceramic capacitor', refPrefix: 'C', manufacturer: 'KEMET',
  description: 'C315C104K5R5TA radial X7R ceramic capacitor; 100 nF ±10%, 50 VDC. No polarity: either lead may face either net. Maximum body envelope 3.81 × 2.54 × 3.14 mm and nominal 2.54 mm lead pitch from the manufacturer. Rectangular coating, seating and shortened leads are approximate.',
  tags: ['capacitor', 'ceramic', 'x7r', '100nf', 'decoupling', 'radial', 'through-hole', 'non-polarized'],
  specs: { capacitance_uF: 0.1, rated_voltage_V: 50, tolerance_pct: 10, capacitor_type: 'ceramic', dielectric: 'X7R', polarity: 'non-polarized', lead_pitch_mm: 2.54, lead_diameter_mm: 0.51, body_length_max_mm: 3.81, body_width_max_mm: 2.54, body_height_max_mm: 3.14, manufacturer_part: 'C315C104K5R5TA', datasheet_url: ceramicSource },
  pins: twoPins(2.54), footprint: { width: 4.8, height: 3.6 },
  geometry: { primitives: [box([3.81, 2.54, 3.14], [0, 0, 1.57], COLOR.orange), ...radialLeads(2.54, 0.51)] },
  schematicSymbol: { kind: 'capacitor', value: '100 nF · 50 V · X7R' },
});

const aluminum = builtin({
  id: 'passive.capacitor.eeu-fr-100uf-35v', name: '100 µF aluminum electrolytic · 35 V',
  domain: 'electronic', category: 'passive', subcategory: 'Aluminum electrolytic capacitor', refPrefix: 'C', manufacturer: 'Panasonic',
  description: 'EEUFR1V101 radial aluminum electrolytic; 100 µF ±20%, 35 V. Polarized: terminal 1 is +, terminal 2 is −; the sleeve stripe marks the negative side. Nominal can Ø8 × 11.5 mm, 3.5 mm lead pitch. Can, stripe, seating and shortened leads are a simplified silhouette; not a vendor STEP model.',
  tags: ['capacitor', 'electrolytic', 'aluminum', '100uf', 'bulk', 'polarized', 'radial', 'through-hole'],
  specs: { capacitance_uF: 100, rated_voltage_V: 35, tolerance_pct: 20, capacitor_type: 'aluminum-electrolytic', polarity: 'polarized', positive_pin: '1', negative_pin: '2', lead_pitch_mm: 3.5, body_diameter_mm: 8, body_height_mm: 11.5, impedance_max_mohm_100kHz: 56, ripple_current_mA_100kHz: 950, manufacturer_part: 'EEUFR1V101', datasheet_url: aluminumSource },
  mass_g: 1.08, pins: twoPins(3.5, true), footprint: { width: 9, height: 9 },
  geometry: { primitives: [
    cyl(4, 11.5, [0, 0, 5.75], COLOR.black, 'metal'),
    cyl(3.7, 0.1, [0, 0, 11.45], COLOR.chrome, 'metal'),
    box([0.8, 0.18, 8], [1.75, -3.85, 5.75], COLOR.white),
    ...radialLeads(3.5, 0.6),
  ] },
  schematicSymbol: { kind: 'capacitor-polarized', value: '100 µF · 35 V · aluminum' },
});

const tantalum = builtin({
  id: 'passive.capacitor.t350-10uf-16v', name: '10 µF tantalum capacitor · 16 V',
  domain: 'electronic', category: 'passive', subcategory: 'Tantalum capacitor', refPrefix: 'C', manufacturer: 'KEMET',
  description: 'T350E106K016AT dipped MnO₂ tantalum; 10 µF ±10%, 16 VDC at 85°C (10 VDC at 125°C). Polarized: terminal 1 is +, terminal 2 is −. The stripe and + marking identify the positive side, unlike an aluminum negative sleeve stripe. Maximum Ø5.5 × 8.9 mm; 2.54 mm pitch. Yellow dipped body and shortened leads are approximate.',
  tags: ['capacitor', 'tantalum', 'mno2', '10uf', 'polarized', 'radial', 'through-hole'],
  specs: { capacitance_uF: 10, rated_voltage_V: 16, rated_voltage_125C_V: 10, tolerance_pct: 10, capacitor_type: 'tantalum', dielectric: 'MnO2 tantalum', polarity: 'polarized', positive_pin: '1', negative_pin: '2', lead_pitch_mm: 2.54, lead_diameter_mm: 0.5, body_diameter_max_mm: 5.5, body_height_max_mm: 8.9, manufacturer_part: 'T350E106K016AT', datasheet_url: tantalumSource, marking_source_url: tantalumMarkings },
  pins: twoPins(2.54, true), footprint: { width: 6.5, height: 6.5 },
  geometry: { primitives: [
    cyl(2.75, 6.15, [0, 0, 3.075], COLOR.yellow, 'plastic', { radiusTop: 2.3 }),
    sphere(2.3, [0, 0, 6.6], COLOR.yellow, 'plastic'),
    box([0.35, 0.16, 3], [-1.27, -2.5, 4.2], COLOR.black),
    ...radialLeads(2.54, 0.5),
  ] },
  schematicSymbol: { kind: 'capacitor-polarized', value: '10 µF · 16 V · tantalum' },
});

function header(count: 2 | 3): ModuleDef {
  const width = count * 2.54;
  const pins: PinDef[] = Array.from({ length: count }, (_, i) => ({ id: String(i + 1), name: String(i + 1), kind: 'passive', side: 'left', pos: [(i - (count - 1) / 2) * 2.54, 0] }));
  const part = `61300${count}11121`;
  return builtin({
    id: `connector.header.wr-phd-1x${count}`, name: `1×${count} pin header · 2.54 mm`,
    domain: 'electronic', category: 'connector', subcategory: 'Straight pin header', refPrefix: 'J', manufacturer: 'Würth Elektronik',
    description: `WR-PHD ${part} unshrouded straight header. Pin 1 is at the left end in the model. Datasheet: 2.54 mm pitch, ${width} × 2.54 mm body, 0.64 mm square contacts, 6 mm post and 3 mm tail. Simplified rectangular contacts. Recommended drill is 1.1 mm; the current generic PCB pads require footprint review.`,
    tags: ['connector', 'header', '2.54mm', 'through-hole', `${count}-pin`, 'wr-phd'],
    specs: { pins: count, pitch_mm: 2.54, body_length_mm: width, body_width_mm: 2.54, insulator_height_mm: 2.54, pin_square_mm: 0.64, post_length_mm: 6, tail_length_mm: 3, recommended_drill_mm: 1.1, rated_current_A: 3, working_voltage_AC_V: 250, manufacturer_part: part, datasheet_url: `https://www.we-online.com/components/products/datasheet/${part}.pdf` },
    pins, footprint: { width: width + 1, height: 3.6 },
    geometry: { primitives: [box([width, 2.54, 2.54], [0, 0, 1.27], COLOR.black), ...pins.map((pin) => box([0.64, 0.64, 11.54], [pin.pos![0], 0, 2.77], COLOR.gold, 'metal'))] },
    schematicSymbol: { kind: count === 2 ? 'connector-2' : 'connector-3', value: `1×${count} · 2.54 mm` },
  });
}

/** Through-hole foundations; values identify sourced parts rather than imaginary generic ratings. */
export const PASSIVES: ModuleDef[] = [resistor(220, '220 Ω', '2200'), resistor(1000, '1 kΩ', '1001'), resistor(10000, '10 kΩ', '1002'), ceramic, aluminum, tantalum, header(2), header(3)];
