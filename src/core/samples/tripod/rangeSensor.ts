import { box, extrude, rectPoints } from '../../catalog/helpers';
import type { PinDef, Vec2 } from '../../types';
import type { PartInput } from '../hexapod/parts';
import type { Assembler } from '../hexapod/assembler';
import { at, block, drill, facePort, frame } from '../hexapod/kit';
import { COVER_Z } from './dims';
import { PRINTED, onBed, print, screw } from './head/shared';

export const RANGE = {
  module: 'tripod.sensor.pololu-vl53l0x-2490',
  bracket: 'tripod-t2.range-sensor-pod',
  source: 'https://www.pololu.com/product/2490',
  drawing: 'https://www.pololu.com/file/0J1194/vl53l0x-vl53l1x-vl53l3cx-vl53l4cd-carrier-dimension-diagram.pdf',
  chip: 'https://www.pololu.com/file/0J1187/vl53l0x.pdf',
  boardX: 112,
  boardZ: 175.492,
  opticalZ: 176,
  address: 0x29,
} as const;

const HOLES: Vec2[] = [[3.81, 6.35], [3.81, -6.35]];
const PIN_NAMES = ['VDD', 'VIN', 'GND', 'SDA', 'SCL', 'XSHUT', 'GPIO1'];

/** Pololu's drawing uses 0.1 inch mounting offsets; its displayed millimetres are rounded. */
export function sensorModule(): Record<string, unknown> {
  const pins: PinDef[] = PIN_NAMES.map((id, i) => ({
    id, name: id, kind: id === 'VIN' ? 'power_in' : id === 'VDD' ? 'power_out' : id === 'GND' ? 'ground' : id === 'XSHUT' ? 'input' : id === 'GPIO1' ? 'output' : 'io',
    pos: [-5.08, 7.62 - i * 2.54],
    ...(id === 'VIN' ? { vmin: 2.6, vmax: 5.5 } : id === 'VDD' || id === 'GPIO1' ? { voltage: 2.8 } : {}),
    ...(id === 'SDA' ? { functions: ['I2C_SDA'] } : id === 'SCL' ? { functions: ['I2C_SCL'] } : id === 'XSHUT' ? { functions: ['ACTIVE_LOW', 'OPEN_DRAIN_LOW_ONLY'] } : id === 'GPIO1' ? { functions: ['INTERRUPT', 'OPEN_DRAIN'] } : {}),
  }));
  return {
    id: RANGE.module, name: 'Pololu #2490 VL53L0X range sensor', domain: 'electronic', category: 'sensor', group: 'electronics', refPrefix: 'S', manufacturer: 'Pololu',
    description: 'Purchased Pololu #2490 VL53L0X carrier, irs11a. PCB, mounting/pin holes and sensor-centre position follow the official 30 July 2024 drawing; the ST sensor package is 4.4 × 2.4 × 1.0 mm. Small passives and regulator interiors are omitted. VIN and I²C logic use 3.3 V in T2. XSHUT and GPIO1 are unshifted 2.8 V signals: drive XSHUT only low or high impedance, never push-pull 5 V. Remove the optical protective liner before use.',
    tags: ['tof', 'vl53l0x', 'pololu', '2490', 'purchased', 'tripod'],
    specs: { mpn: '2490', board_mm: '12.7×17.78×1.02', mounting_mm: '2×Ø2.2 on 12.7 pitch; local X+3.81', board_edge_tolerance_mm: .3, drill_position_tolerance_mm: .1, package_mm: '4.4×2.4×1.0', maximum_component_height_mm: 1.2, supply_V: '2.6–5.5', i2c_address: '0x29', typical_current_mA: 20, peak_current_mA: 40, nominal_max_range_mm: 2000, range_note: 'Range and accuracy depend on target, ambient light and timing configuration; 2000 mm is not a guaranteed operating range.', source: RANGE.source, dimension_source: RANGE.drawing, package_source: RANGE.chip },
    mass_g: .5,
    geometry: { primitives: [
      extrude(rectPoints(12.7, 17.78), 1.02, [0, 0, .51], '#285338', 'pcb', { circles: [...HOLES.map(([x, y]): [number, number, number] => [x, y, 1.1]), ...pins.map((pin): [number, number, number] => [pin.pos![0], pin.pos![1], .51])] }),
      box([4.4, 2.4, 1], [.508, 0, 1.52], '#171c23', 'plastic'),
    ] },
    pins,
    ports: [
      facePort('back', [0, 0, 0], [0, 0, -1]),
      ...HOLES.map(([x, y], i) => screw(`hole${i + 1}`, [x, y, 1.02], [0, 0, 1], 2)),
      { id: 'optical', kind: 'axis', position: [.508, 0, 2.02], axis: [0, 0, 1], note: 'Nominal package centre; optical boresight is verified on the actual sensor.' },
    ],
  };
}

/** The board is turned in-plane so its 12.7 mm side fits between joint and camera. */
export function sensorBracket(): PartInput {
  const sensorZ = RANGE.boardZ - COVER_Z;
  return {
    ...PRINTED, id: RANGE.bracket, name: 'T2 bolted front range-sensor pod', group: 'cover', color: '#26313e',
    description: 'A removable open-front ToF pod fastened to two real spotfaced seats on the black collar. The board is turned 90 degrees in its own plane, leaving its optical package unobstructed and its pin row accessible for a soldered four-wire lead. Two M2 screws support the purchased board; the printed housing stays outside X108 below the collar.',
    print: onBed('-x', 'bed'),
    steps: print('On its back, the open optical side upward: the two spotfaced pads that seat on the collar lie on the bed, so they print flat and the M2 and M3 holes print round. The rear panel and its ears stand 3 mm above the bed on supports. Trial-fit the actual board and solder its lead before installation.'),
    tolerances: [{ feature: 'hole', diameter: 2.2, fit: 'H12', note: 'M2 sensor clearance' }, { feature: 'hole', diameter: 3.4, fit: 'H13', note: 'M3 collar mounting clearance' }],
    note: 'The optical aperture is open: no cover-glass or weather-sealing claim. Check the actual sensor field of view, crosstalk and mounting calibration after assembly. Do not coat or cover the optical package.',
    features: [
      block([108, 110], [-10, 10], [168 - COVER_Z, 182.5 - COVER_Z]),
      block([108, 115], [-11.5, 11.5], [168 - COVER_Z, 168.5 - COVER_Z]),
      ...[-1, 1].map((s) => block([108, 115], s > 0 ? [10, 11.5] : [-11.5, -10], [168 - COVER_Z, 182.5 - COVER_Z])),
      ...[-1, 1].map((s) => block([108, 110], s > 0 ? [8, 24] : [-24, -8], [1, 3.5])),
      ...[-20, 20].map((y) => block([105, 108], [y - 4, y + 4], [.5, 4.5])),
      ...HOLES.map(([x, y]): import('../../solid').Feature => ({ op: 'cylinder', radius: 2, height: 2.5, base: [109.5, -y, sensorZ + x], axis: [1, 0, 0] })),
      ...HOLES.map(([x, y]) => drill(2.2, [113.1, -y, sensorZ + x], [-1, 0, 0], 6)),
      ...[-20, 20].map((y) => drill(3.4, [109, y, 2.5], [-1, 0, 0], 5)),
      ...[-20, 20].map((y) => drill(6.3, [108, y, 2.5], [1, 0, 0], 12)),
      // The turning coxa web reaches behind the pod; its lower shield stays forward of that swept volume.
      block([107, 110.5], [-12, 12], [167.5 - COVER_Z, 173 - COVER_Z], 'cut'),
    ],
    ports: [
      ...[-20, 20].flatMap((y, i) => [facePort(`seat_${i + 1}`, [105, y, 2.5], [-1, 0, 0]), screw(`screw_${i + 1}`, [108, y, 2.5], [1, 0, 0])]),
      facePort('sensor', [RANGE.boardX, 0, sensorZ], [1, 0, 0]),
    ],
  };
}

export function buildRangeSensor(asm: Assembler, group: string, collar: string): string {
  const pod = asm.fixed(RANGE.bracket, group, 'Front ToF sensor pod', at([0, 0, COVER_Z]), `${collar}.range_1`, 'seat_1');
  for (const n of [1, 2]) asm.nut(asm.screw('m3x16', `${pod}.screw_${n}`, group), 12.2, group);
  const pose = frame([0, 0, 1], [0, -1, 0], [1, 0, 0], [RANGE.boardX, 0, RANGE.boardZ]);
  const sensor = asm.fixed(RANGE.module, group, 'Forward ToF distance sensor', pose, `${pod}.sensor`, 'back');
  for (const n of [1, 2]) asm.nut(asm.screw('m2x8', `${sensor}.hole${n}`, group), 5.82, group, { module: 'fastener.nut.hex-m2' });
  return sensor;
}
