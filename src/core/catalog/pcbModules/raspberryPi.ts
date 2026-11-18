import type { PinDef, Vec2 } from '../../types';
import type { PcbFootprintHole, PcbFootprintModel, PcbSilkMark } from '../../pcbFootprint';
import { builtin, COLOR } from '../helpers';
import { boardOutline, carrierPad, commonPins, courtyard, headerBox, moduleSubstrate, mountingPorts, MODULE_GAP, pinOne, round } from './common';

const physicalIds = ['3V3', '5V', 'GPIO2', '5V', 'GPIO3', 'GND', 'GPIO4', 'GPIO14', 'GND', 'GPIO15', 'GPIO17', 'GPIO18', 'GPIO27', 'GND', 'GPIO22', 'GPIO23', '3V3', 'GPIO24', 'GPIO10', 'GND', 'GPIO9', 'GPIO25', 'GPIO11', 'GPIO8', 'GND', 'GPIO7', 'ID_SD', 'ID_SC', 'GPIO5', 'GND', 'GPIO6', 'GPIO12', 'GPIO13', 'GND', 'GPIO19', 'GPIO16', 'GPIO26', 'GPIO20', 'GND', 'GPIO21'];
const functions: Record<string, string[]> = { GPIO2: ['I2C_SDA'], GPIO3: ['I2C_SCL'], GPIO14: ['UART_TX'], GPIO15: ['UART_RX'], GPIO10: ['SPI_MOSI'], GPIO9: ['SPI_MISO'], GPIO11: ['SPI_SCK'], GPIO8: ['SPI_CE0'], GPIO7: ['SPI_CE1'], GPIO12: ['PWM'], GPIO13: ['PWM'], GPIO18: ['PWM'], GPIO19: ['PWM'] };
const physical: PinDef[] = physicalIds.map((id, i) => {
  const pos: Vec2 = [round(-24.13 + Math.floor(i / 2) * 2.54), i % 2 ? 12.77 : 10.23];
  if (id === 'GND') return { id, name: id, kind: 'ground', pos };
  if (id === '5V') return { id, name: id, kind: 'power_in', vmin: 4.75, vmax: 5.25, pos };
  if (id === '3V3') return { id, name: id, kind: 'power_out', voltage: 3.3, pos };
  return { id, name: id, kind: 'io', gpio: id === 'ID_SD' ? '0' : id === 'ID_SC' ? '1' : id.slice(4), functions: functions[id], pos };
});
const pads = physical.map((pin, i) => carrierPad(String(i + 1), pin.id, pin.pos!, i === 0));
const holes: PcbFootprintHole[] = [[-29, -11.5], [29, -11.5], [29, 11.5], [-29, 11.5]].map((at, i) => ({ id: 'mount' + (i + 1), at: at as Vec2, diameter: 2.75 }));
// The header's ends numbered; SD at the pin-1 end, the camera at the other, mini-HDMI, USB and power along the edge
// opposite the header (Raspberry Pi Zero 2 W mechanical drawing: 12.4, 41.4 and 54 mm from the left edge).
const silkMarks: PcbSilkMark[] = [
  { kind: 'text', text: '1', at: [-25.85, 10.23], size: .8, align: 'right' }, { kind: 'text', text: '2', at: [-25.85, 12.77], size: .8, align: 'right' },
  { kind: 'text', text: '39', at: [25.85, 10.23], size: .8, align: 'left' }, { kind: 'text', text: '40', at: [25.85, 12.77], size: .8, align: 'left' },
  pinOne([-24.13, 8.6], 'up'),
  { kind: 'text', text: 'RASPBERRY PI ZERO 2 W', at: [0, 2.5], size: 1.5 },
  { kind: 'text', text: 'SD', at: [-31, 0], size: .8, rotation: 90 }, { kind: 'text', text: 'CAM', at: [31, 0], size: .8, rotation: 90 },
  { kind: 'text', text: 'HDMI', at: [-20.1, -13.2], size: .8 }, { kind: 'text', text: 'USB', at: [8.9, -13.2], size: .8 }, { kind: 'text', text: 'PWR', at: [21.5, -13.2], size: .8 },
];
const models: PcbFootprintModel[] = [{ assetId: 'raspberry-pi-zero-2w', offset: [0, 0, MODULE_GAP], rotation: [0, 0, 0] }, { assetId: 'samtec-ssw-120-01-g-d', offset: [-24.13, 10.23, 0], rotation: [0, 0, 90] }, { assetId: 'samtec-htsw-120-07-g-d', offset: [-24.13, 12.77, MODULE_GAP], rotation: [180, 0, 90] }];

export const RASPBERRY_PI_ZERO_2W = builtin({
  id: 'controller.raspberry-pi.zero-2w-carrier', name: 'Raspberry Pi Zero 2 W (underside GPIO header)', manufacturer: 'Raspberry Pi', domain: 'electronic', category: 'controller', subcategory: 'Single-board computer',
  description: '65×30 mm manufacturer board outline with four58×23 mm-spaced mounting holes and the complete40-pin GPIO pattern. Buy the version without headers and fit the specified underside header. Common5V/3V3/GND contacts share logical terminals. Geometry shows the sourced substrate and connector interface; component interiors and substrate thickness are nominal, not vendor3D CAD.',
  specs: { mpn: 'Raspberry Pi Zero 2 W (without headers)', soc: 'RP3A0', ram_MB: 512, logic_V: 3.3, board_mm: '65×30', carrier_gap_mm: MODULE_GAP, gpio_pins: 40 },
  geometry: moduleSubstrate(65, 30, pads, holes, COLOR.pcbGreen, 1.6, 3), pins: commonPins(physical), ports: mountingPorts(holes),
  programmable: { platform: 'linux', logicVoltage: 3.3, upload: { via: 'on-device', note: 'Use the configured5V GPIO supply only. Do not attach a second USB power supply while the carrier is powered. Provision Linux and transfer the vision program by SD card or SSH.' } },
  footprint: { width: 65, height: 30, name: 'RaspberryPi_Zero2W_Underside_Carrier', pads, holes, courtyard: courtyard(65, 30), silk: [boardOutline(65, 30, 3), headerBox(pads)], silkMarks, models,
    provenance: { manufacturer: 'Raspberry Pi', mpn: 'Raspberry Pi Zero 2 W', revision: 'RP-008358-DS; standard 40-pin GPIO', url: 'https://pip.raspberrypi.com/documents/RP-008358-DS' },
    assembly: ['Buy the unpopulated GPIO version. Fit Samtec HTSW-120-07-G-D underneath and SSW-120-01-G-D on the carrier; check physical pin 1 before soldering.', 'Use M2.5×12 mm insulating supports at all four mounting holes; module PCB underside is 12 mm above carrier.', 'Use both physical 5V pins 2 and 4. Every GND pad maps to common ground. Never tie Pi 3V3 to the ESP32 regulator output.', 'Keep microSD, HDMI, USB and CSI accessible. Camera Module 3 needs the Pi Zero 22-way cable.', 'The mechanical model is a dimensioned envelope; component height and connector access need final assembly inspection.'],
  },
});
