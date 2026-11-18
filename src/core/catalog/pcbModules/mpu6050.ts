import type { PinDef } from '../../types';
import type { PcbFootprintHole, PcbFootprintModel, PcbSilkMark } from '../../pcbFootprint';
import { builtin, COLOR } from '../helpers';
import { boardOutline, carrierPad, commonPins, courtyard, headerBox, moduleSubstrate, mountingPorts, MODULE_GAP, padLabels, pinOne } from './common';

const rows: PinDef[][] = [[
  { id: 'VCC', name: 'VIN', kind: 'power_in', vmin: 3, vmax: 5 }, { id: '3VO', name: '3Vo', kind: 'power_out', voltage: 3.3 }, { id: 'GND', name: 'GND', kind: 'ground' }, { id: 'SCL', name: 'SCL', kind: 'io', functions: ['I2C_SCL'] }, { id: 'SDA', name: 'SDA', kind: 'io', functions: ['I2C_SDA'] }, { id: 'INT', name: 'INT', kind: 'output' },
], [
  { id: 'AD0', name: 'AD0', kind: 'input' }, { id: 'FSYNC', name: 'FSYNC', kind: 'input' }, { id: 'SCL_EXT', name: 'SCL_EXT', kind: 'io' }, { id: 'SDA_EXT', name: 'SDA_EXT', kind: 'io' }, { id: 'CLKIN', name: 'CLKIN', kind: 'input' }, { id: 'GND', name: 'GND', kind: 'ground' },
]];
const physical = rows.flatMap((row, r) => row.map((pin, i): PinDef => ({ ...pin, pos: [-6.35 + i * 2.54, r ? 6.35 : -6.35], side: r ? 'right' : 'left' })));
const pads = physical.map((pin, i) => carrierPad((i < 6 ? 'JP3.' : 'JP2.') + (i % 6 + 1), pin.id, pin.pos!, i === 0));
const holes: PcbFootprintHole[] = [[-10.16, -6.35], [10.16, -6.35], [10.16, 6.35], [-10.16, 6.35]].map((at, i) => ({ id: 'mount' + (i + 1), at: at as [number, number], diameter: 2.5 }));
const silkMarks: PcbSilkMark[] = [
  ...padLabels(pads.slice(0, 6), ['VIN', '3Vo', 'GND', 'SCL', 'SDA', 'INT'], (pad) => [pad.at[0], -4.73], 'left', 90),
  ...padLabels(pads.slice(6), ['AD0', 'FSYNC', 'XCL', 'XDA', 'CLKIN', 'GND'], (pad) => [pad.at[0], 4.73], 'right', 90),
  pinOne([-6.35, -7.95], 'up', .6),
  { kind: 'text', text: 'MPU-6050', at: [-11, 0], size: .8, rotation: 90 },
];
const models: PcbFootprintModel[] = [{ assetId: 'adafruit-mpu6050-3886', offset: [0, 0, MODULE_GAP], rotation: [0, 0, 0] }, ...[-6.35, 6.35].flatMap((y): PcbFootprintModel[] => [{ assetId: 'samtec-ssw-106-01-g-s', offset: [-6.35, y, 0], rotation: [0, 0, 90] }, { assetId: 'samtec-htsw-106-07-g-s', offset: [-6.35, y, MODULE_GAP], rotation: [180, 0, 90] }])];

export const ADAFRUIT_MPU6050_3886 = builtin({
  id: 'sensor.adafruit.mpu6050-3886', name: 'Adafruit MPU-6050 #3886', manufacturer: 'Adafruit', domain: 'electronic', category: 'sensor', subcategory: 'IMU',
  description: 'Sourced25.4×17.78 mm STEMMA QT breakout with two6-pin rows12.70 mm apart. VCC is the logical alias of the physical VIN pin;3Vo is an output and must not be tied to the carrier3V3 output. Component interiors are omitted from the dimensioned substrate model.',
  specs: { mpn: '3886', axes: 6, interface: 'I2C', i2c_address: '0x68 /0x69', supply_V: '3–5', board_mm: '25.4×17.78', carrier_gap_mm: MODULE_GAP },
  geometry: moduleSubstrate(25.4, 17.78, pads, holes, COLOR.pcbBlack, 1.6, 2.54), pins: commonPins(physical), ports: mountingPorts(holes),
  footprint: { width: 25.4, height: 17.78, name: 'Adafruit_3886_DualRow_Carrier', pads, holes, courtyard: courtyard(25.4, 17.78), silk: [boardOutline(25.4, 17.78, 2.54), headerBox(pads.slice(0, 6)), headerBox(pads.slice(6))], silkMarks, models,
    provenance: { manufacturer: 'Adafruit', mpn: '3886', revision: 'EAGLE blob d5ed5e629f8704068be3e8f00dcbc087844df193', url: 'https://github.com/adafruit/Adafruit-MPU6050-PCB/blob/master/Adafruit%20MPU6050.brd' },
    assembly: ['Carrier: 2× SSW-106-01-G-S, 12.70 mm row spacing. Fit 2× HTSW-106-07-G-S underneath the module.', 'Use 12 mm insulating round supports of at most 4 mm outside diameter with M2 through-bolts. Larger hex supports/washers can touch the adjacent socket housing. No M3 screws in Ø2.5 mm holes.', 'VIN receives carrier 3V3; leave 3Vo unconnected. It is a regulator output, not a supply input.', 'Leave auxiliary/clock/sync pins unused unless needed; preserve the factory 0x68 address configuration.', 'Source CAD: Adafruit Industries/Bryan Siepert, Creative Commons Attribution-ShareAlike; preserve attribution with redistributed derived CAD.'],
  },
});
