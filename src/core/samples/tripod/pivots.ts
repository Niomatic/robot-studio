import { Assembler } from '../hexapod/assembler';

/** Inner-ring-only abutment: an ordinary M3 cap head is too wide for the F693 bearing. */
export const pivotModules = (): Record<string, unknown>[] => [...[8.5, 12].map((length) => ({
  id: `tripod.pivot-m3x${length}`,
  name: `T2 bearing journal, M3 × ${length}`,
  domain: 'mechanical', category: 'fastener', group: 'motion', refPrefix: 'F',
  description: 'Custom turned pivot. The smooth Ø3 journal supports the F693 inner ring; the Ø4 head contacts only its inner ring. A slotted head permits assembly. Select the measured inner-ring shim and verify free rotation and secure retention before use.',
  tags: ['tripod', 'pivot', 'bearing', 'custom'],
  specs: { material: '303 stainless steel', journal_mm: 3, journal_length_mm: 4.1, thread: 'M3×0.5', length_mm: length, head_diameter_mm: 4 },
  mass_g: Math.round((Math.PI * (4 * 2.4 + 2.25 * length) - 2.4) * .0079 * 100) / 100,
  manufacturing: {
    process: 'cnc', material: '303 stainless steel', stock: { form: 'rod', size: [5] },
    tolerance: 'm', revision: 'A', finish: 'Deburred; journal polished',
    tolerances: [{ feature: 'shaft', diameter: 3, fit: 'g6', ra_um: .8, note: 'Smooth journal; M3 thread begins 4.1 mm below the head. Never run the bearing on the thread.' }],
    steps: [
      { op: 'turn', note: `Turn Ø4 × 2.4 head and Ø3 g6 × 4.1 smooth journal; under-head length ${length} mm. Keep head abutment within Ø4.3 maximum and its root radius at most 0.15 mm.` },
      { op: 'thread', on: [{ feature: 'shaft', diameter: 3 }], note: `M3×0.5 external thread from 4.1 mm below the head to the tip; ${length - 4.1} mm nominal threaded length. Leave the bearing journal unthreaded.` },
      { op: 'mill', note: 'Cut 1 mm wide × 0.6 mm deep screwdriver slot in the head.' },
      { op: 'deburr', note: 'Break sharp edges without rounding the journal abutment. Select an inner-ring shim to fill the actual bearing-to-support gap; check free rotation after retaining the nut.' },
    ],
    note: 'The nominal 0.1 mm shim fills the gap behind the inner ring. Measure and select the real shim before clamping: head, inner ring, shim and stationary support form the stack; never clamp the outer ring. Use only enough retention load to prevent movement without crushing PETG; verify retention/creep under load. These journals are not fatigue-certified.',
  },
  solid: { color: '#abb4c0', features: [
    { op: 'cylinder', radius: 2, height: 2.4 },
    { op: 'cylinder', radius: 1.5, height: length, base: [0, 0, -length] },
    { op: 'box', size: [5, 1, .8], center: [0, 0, 2.2], mode: 'cut' },
  ] },
  ports: [{ id: 'shank', kind: 'shaft', position: [0, 0, 0], axis: [0, 0, -1], diameter: 3, length }],
})), {
  id: 'tripod.inner-ring-shim', name: 'T2 inner-ring shim · 3.1 × 4 × 0.1',
  domain: 'mechanical', category: 'fastener', group: 'motion', refPrefix: 'F',
  description: 'Nominal inner-ring-only shim between the F693 bearing and its stationary support. Select thickness from measured clearance; do not pull the inner ring axially to close an unfilled gap.',
  tags: ['tripod', 'bearing', 'shim', 'custom'],
  specs: { material: '301 stainless steel shim stock', inner_mm: 3.1, outer_mm: 4, thickness_mm: .1 }, mass_g: .004,
  manufacturing: {
    process: 'laser-cut', material: '301 stainless steel shim stock', stock: { form: 'sheet', size: [.1] },
    tolerance: 'm', revision: 'A', finish: 'Flat, burr-free faces',
    steps: [{ op: 'laser', note: 'Cut Ø4 outside / Ø3.1 inside from 0.1 mm precision shim stock; use a fine sheet process suitable for this narrow annulus.' },
      { op: 'deburr', note: 'Remove burrs without changing flatness. Measure the installed bearing gap and substitute 0.05, 0.1 or 0.2 mm stock as needed. Both faces must contact only the inner ring and stationary support.' }],
    note: 'Select by measurement, not by bolt torque. Negative clearance requires correcting the printed seat. Check the joint rotates freely after the retained inner-ring stack is tightened; bench-test PETG creep and retention.',
  },
  solid: { color: '#b9c2ce', features: [{ op: 'cylinder', radius: 2, height: .1, base: [0, 0, -.1] }, { op: 'hole', diameter: 3.1, at: [0, 0, 1], axis: [0, 0, -1], depth: 2 }] },
  ports: [{ id: 'seat', kind: 'axis', position: [0, 0, 0], axis: [0, 0, -1], note: 'Depth reference in the direction of the journal' }],
}];

/** Reuse the established leg geometry, with smooth journals at its three passive supports. */
export class TripodAssembler extends Assembler {
  override screw(size: string, seat: string, group: string): string {
    if (!/\.(pivot(?:_T[123])?|femur_pivot)$/.test(seat)) return super.screw(size, seat, group);
    const pin = this.add(`tripod.pivot-${size === 'm3x8' ? 'm3x8.5' : size}`, group);
    this.mate(seat, `${pin}.shank`);
    const shim = this.add('tripod.inner-ring-shim', group);
    this.mate(`${pin}.shank`, `${shim}.seat`, { offset: 4 });
    return pin;
  }
}
