import type { PinDef } from '../../types';
import type { PcbFootprintHole, PcbFootprintModel, PcbSilkMark } from '../../pcbFootprint';
import { builtin, box, COLOR } from '../helpers';
import { boardOutline, carrierPad, courtyard, headerBox, moduleSubstrate, mountingPorts, MODULE_GAP, padLabels, pinOne } from './common';

const bus: PinDef[] = [
  { id: 'V+', name: 'V+', kind: 'passive', pos: [-29.21, -6.223] },
  { id: 'VCC', name: 'VCC', kind: 'power_in', vmin: 2.3, vmax: 5.5, pos: [-29.21, -3.683] },
  { id: 'SDA', name: 'SDA', kind: 'io', functions: ['I2C_SDA'], pos: [-29.21, -1.143] },
  { id: 'SCL', name: 'SCL', kind: 'io', functions: ['I2C_SCL'], pos: [-29.21, 1.397] },
  { id: 'OE', name: 'OE', kind: 'input', pos: [-29.21, 3.937] },
  { id: 'GND', name: 'GND', kind: 'ground', pos: [-29.21, 6.477] },
];
const pads = bus.map((pin, i) => carrierPad('JP3.' + (i + 1), pin.id, pin.pos!, i === 0));
const outputX = [-24.13, -21.59, -19.05, -16.51, -11.43, -8.89, -6.35, -3.81, 3.81, 6.35, 8.89, 11.43, 16.51, 19.05, 21.59, 24.13];
const outputs: PinDef[] = outputX.map((x, i) => ({ id: 'PWM' + i, name: 'PWM' + i, kind: 'output', functions: ['PWM'], pos: [x, -6.223] }));
// Released 815 STEP: 0.64 square contacts, housing Z1.60..4.14, tips Z9.98.
// EAGLE 3X04 gives 2.54 pitch and 7.62 housing depth; envelopes omit tip/chamfer detail.
const servoHeaders = outputX.flatMap((x) => [
  box([2.54, 7.62, 2.54], [x, -8.763, 2.87], COLOR.black, 'plastic'),
  ...[0, -2.54, -5.08].map((dy) => box([.64, .64, 8.38], [x, -6.223 + dy, 5.79], COLOR.gold, 'metal')),
]);
const holes: PcbFootprintHole[] = [[-27.94, -9.525], [27.94, -9.525], [27.94, 9.525], [-27.94, 9.525]].map((at, i) => ({ id: 'mount' + (i + 1), at: at as [number, number], diameter: 2.5 }));
// Pin 1 marked to the right of JP3 (the board's edge is too near on its left), the names after it.
const silkMarks: PcbSilkMark[] = [pinOne([-27.6, -6.223], 'left'), ...padLabels(pads, bus.map((pin) => pin.name), (pad) => [-26.3, pad.at[1]], 'left'), { kind: 'text', text: 'PCA9685 SERVO DRIVER', at: [2, 3], size: 1.2 }];
const models: PcbFootprintModel[] = [{ assetId: 'adafruit-815-revc', offset: [-29.21, -6.223, MODULE_GAP], rotation: [0, 0, 0] }, { assetId: 'samtec-ssw-106-01-g-s', offset: [-29.21, -6.223, 0], rotation: [0, 0, 180] }, { assetId: 'samtec-htsw-106-07-g-s', offset: [-29.21, -6.223, MODULE_GAP], rotation: [0, 180, 180] }];

export const ADAFRUIT_PCA9685_815 = builtin({
  id: 'driver.adafruit.pca9685-815-revc', name: 'Adafruit PCA9685 servo driver #815 rev C', manufacturer: 'Adafruit', domain: 'electronic', category: 'driver', subcategory: 'Servo driver',
  description: 'Manufacturer rev C carrier interface. Only the left JP3 six-pin bus mounts to the carrier; the 16 servo headers, second bus header and protected power terminal remain on the purchased module. Board dimensions/pin locations are from the released EAGLE CAD, not generic clone dimensions.',
  specs: { mpn: '815', revision: 'C', channels: 16, resolution_bits: 12, interface: 'I2C', i2c_address: '0x40; A0 bridge gives 0x41', logic_supply_V: '2.3–5.5', servo_power: 'External star harness; only PWM signal contacts used', board_mm: '62.23×25.4', carrier_gap_mm: MODULE_GAP, oe_pulldown_ohm: 10000 },
  geometry: { primitives: [...moduleSubstrate(62.23, 25.4, pads, holes, COLOR.pcbBlue, 1.57, 3.175).primitives, ...servoHeaders] }, pins: [...bus, ...outputs], ports: mountingPorts(holes),
  footprint: { width: 62.23, height: 25.4, name: 'Adafruit_815_RevC_JP3_Carrier', pads, holes, courtyard: courtyard(62.23, 25.4), silk: [boardOutline(62.23, 25.4, 3.175), headerBox(pads)], silkMarks, models, offboardPins: outputs.map((pin) => pin.id),
    provenance: { manufacturer: 'Adafruit', mpn: '815', revision: 'rev C; EAGLE blob 4ca74e63242841a0d8bea589bc05ac07daf3caf4', url: 'https://github.com/adafruit/Adafruit-16-Channel-PWM-Servo-Driver-PCB/blob/master/Adafruit%20PCA9685%20rev%20C.brd' },
    assembly: ['Carrier: Samtec SSW-106-01-G-S. Fit HTSW-106-07-G-S on JP3 underneath the module; servo headers stay on top.', 'Support all four mounting holes with M2 fasteners and 12 mm insulating supports. Module PCB underside is 12 mm above carrier.', 'Connect ONLY the PWM signal contact of each numbered servo header. Servo +6V and GND go directly to the external UBEC/star harness; neither servo power nor load-return current passes through this module or its JP3 socket.', 'Leave V+ and the module power terminal unconnected. Do not install ordinary three-wire servo plugs on the module: use the specified split signal/power harness.', 'OE is active low: HIGH disables every output. R7 is 10 kΩ from OE to GND. Two drivers need the carrier 1 kΩ OE pull-up to 3V3. Firmware enables only after setting safe PWM values.', 'Bridge A0 on the right-leg driver for 0x41; leave the left driver at 0x40.', 'Source CAD: Adafruit Industries, Creative Commons Attribution-ShareAlike; preserve attribution with redistributed derived CAD.'],
  },
});
