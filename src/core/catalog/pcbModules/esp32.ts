import type { PinDef, Vec2 } from '../../types';
import type { PcbFootprintModel } from '../../pcbFootprint';
import { builtin, COLOR } from '../helpers';
import { boardOutline, carrierPad, commonPins, courtyard, labelOffset, moduleSubstrate, MODULE_GAP, padLabels, pinOne, round } from './common';

const io = (id: string, gpio: number, functions: string[] = [], input = false): PinDef => ({ id, name: 'IO' + gpio, gpio: String(gpio), kind: input ? 'input' : 'io', functions });
const ground: PinDef = { id: 'GND', name: 'GND', kind: 'ground' };
const left: PinDef[] = [
  { id: '3V3', name: '3V3', kind: 'power_out', voltage: 3.3 }, { id: 'EN', name: 'EN', kind: 'input' },
  { ...io('VP', 36, ['ADC'], true), name: 'VP / IO36' }, { ...io('VN', 39, ['ADC'], true), name: 'VN / IO39' }, io('D34', 34, ['ADC'], true), io('D35', 35, ['ADC'], true),
  io('D32', 32, ['PWM', 'ADC']), io('D33', 33, ['PWM', 'ADC']), io('D25', 25, ['PWM', 'DAC']), io('D26', 26, ['PWM', 'DAC']), io('D27', 27, ['PWM', 'ADC']), io('D14', 14, ['PWM']), io('D12', 12, ['BOOT_STRAP']), ground, io('D13', 13, ['PWM']),
  { ...io('SD2', 9), name: 'SD2' }, { ...io('SD3', 10), name: 'SD3' }, { ...io('CMD', 11), name: 'CMD' }, { id: 'VIN', name: '5V', kind: 'power_in', vmin: 4.75, vmax: 5.25 },
];
const right: PinDef[] = [ground, io('D23', 23, ['SPI_MOSI']), io('D22', 22, ['I2C_SCL']), { ...io('TX0', 1, ['UART_TX']), name: 'TX / IO1' }, { ...io('RX0', 3, ['UART_RX']), name: 'RX / IO3' }, io('D21', 21, ['I2C_SDA']), ground, io('D19', 19, ['SPI_MISO']), io('D18', 18, ['SPI_SCK']), io('D5', 5, ['BOOT_STRAP']), { ...io('TX2', 17, ['UART_TX']), name: 'IO17' }, { ...io('RX2', 16, ['UART_RX']), name: 'IO16' }, io('D4', 4, ['PWM']), io('D0', 0, ['BOOT_STRAP']), io('D2', 2, ['BOOT_STRAP']), io('D15', 15, ['BOOT_STRAP']), { ...io('SD1', 8), name: 'SD1' }, { ...io('SD0', 7), name: 'SD0' }, { ...io('CLK', 6), name: 'CLK' }];
const physical = [left, right].flatMap((row, side) => row.map((pin, i) => ({ ...pin, side: side ? 'right' as const : 'left' as const, pos: [side ? 12.7 : -12.7, round(22.86 - i * 2.54)] as Vec2 })));
const pads = physical.map((pin, i) => carrierPad(String(i < 19 ? i + 1 : 57 - i), pin.id, pin.pos!, i === 0));
// What the DevKitC V4 prints beside each header pin, left row from 3V3 down, right row from GND down.
const printed = ['3V3', 'EN', 'VP', 'VN', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND', '13', 'D2', 'D3', 'CMD', '5V', 'GND', '23', '22', 'TX', 'RX', '21', 'GND', '19', '18', '5', '17', '16', '4', '0', '2', '15', 'D1', 'D0', 'CLK'];
const silkMarks = [
  ...padLabels(pads.slice(0, 19), printed.slice(0, 19), (pad) => [round(pad.at[0] + labelOffset(pad)), pad.at[1]], 'left'),
  ...padLabels(pads.slice(19), printed.slice(19), (pad) => [round(pad.at[0] - labelOffset(pad)), pad.at[1]], 'right'),
  pinOne([-14.35, 22.86], 'right'),
  { kind: 'text' as const, text: 'ESP32-DevKitC-32UE', at: [0, 19] as Vec2, size: 1 },
  { kind: 'text' as const, text: 'ANT', at: [0, 22.4] as Vec2, size: .8 },
  { kind: 'text' as const, text: 'USB', at: [0, -22.4] as Vec2, size: .8 },
];
const models: PcbFootprintModel[] = [{ assetId: 'espressif-esp32-devkitc-32ue', offset: [0, 0, MODULE_GAP], rotation: [0, 0, 0] }, ...[-12.7, 12.7].map((x): PcbFootprintModel => ({ assetId: 'samtec-ssw-119-01-g-s', offset: [x, 22.86, 0], rotation: [0, 0, 0] }))];

export const ESP32_DEVKITC_32UE = builtin({
  id: 'controller.espressif.esp32-devkitc-32ue', name: 'Espressif ESP32-DevKitC-32UE', manufacturer: 'Espressif', domain: 'electronic', category: 'controller', subcategory: 'Microcontroller board',
  description: 'Exact 38-pin DevKitC V4 carrier interface with WROOM-32UE external-antenna module. PCB outline and headers follow Espressif drawings. The 3D substrate is dimensional; component interiors are omitted. SD0–3/CMD/CLK are used by flash. GPIO34–39 are input-only; logic is not 5 V tolerant.',
  specs: { mpn: 'ESP32-DevKitC-32UE', mcu: 'ESP32-WROOM-32UE', flash_MB: 4, logic_V: 3.3, board_mm: '27.94×48.26', carrier_gap_mm: MODULE_GAP, external_antenna: 'Taoglas FXP73.07.0100A, 2.4 GHz, I-PEX MHF I / U.FL, 100 mm cable' },
  geometry: moduleSubstrate(27.94, 48.26, pads, [], COLOR.pcbBlack), pins: [...commonPins(physical), { id: 'ANT', name: 'ANT', kind: 'passive' }], ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
  programmable: { platform: 'esp32', fqbn: 'esp32:esp32:esp32', logicVoltage: 3.3, upload: { via: 'usb', note: 'Remove the controller completely from the carrier before USB programming. Never supply USB power while the controller is installed: header 5 V and UART pins can backfeed the carrier. Reinstall only with USB disconnected and carrier power off.' } },
  footprint: { width: 27.94, height: 48.26, name: 'Espressif_DevKitC_32UE_Carrier', pads, courtyard: courtyard(27.94, 48.26), silk: [boardOutline(27.94, 48.26)], silkMarks, models, offboardPins: ['ANT'],
    provenance: { manufacturer: 'Espressif', mpn: 'ESP32-DevKitC-32UE', revision: 'DevKitC V4 / nominal header pitch', url: 'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html' },
    assembly: ['Carrier: 2× Samtec SSW-119-01-G-S, rows 25.40 mm apart. Confirm factory posts engage 3.68–6.35 mm; do not force a mismatched spacer.', 'Nominal assembly gap: 12 mm from carrier top to module PCB underside. Factory header geometry is not supplied as detailed CAD; check engagement during assembly.', 'Required antenna: Taoglas FXP73.07.0100A, 100 mm cable, I-PEX MHF I/U.FL. Attach away from conductors and verify end-product RF performance.', 'USB programming: remove the controller completely from the carrier first. No simultaneous USB and carrier supply.'],
  },
});
