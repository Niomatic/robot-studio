import type { ModuleDef, Primitive } from '../types';
import { COLOR, PCB_T, PinSeed, SEAT, boardGeometry, box, builtin, cyl, dualRow, extrude, onBoard, pin, pins, rectPoints, singleRow } from './helpers';

const usbMicro = (x: number, y: number): Primitive => onBoard([7.6, 5.6, 2.7], x, y, COLOR.chrome, 'metal');
const chip = (w: number, h: number, x: number, y: number, t = 1.2): Primitive => onBoard([w, h, t], x, y, COLOR.black, 'plastic');
const can = (w: number, h: number, x: number, y: number, t = 3): Primitive => onBoard([w, h, t], x, y, COLOR.chrome, 'metal');
const terminal = (w: number, h: number, x: number, y: number, color: string = COLOR.blue): Primitive => onBoard([w, h, 10], x, y, color, 'plastic');

// ═══════════════════════════ Controllers ═══════════════════════════

const unoPins = (() => {
  const ox = 34.3;
  const oy = 26.67;
  const mil = (m: number) => Math.round((m * 0.0254 - 0) * 1000) / 1000;
  const top = (name: string, xmil: number, seed: PinSeed): PinSeed => ({ ...seed, name, side: 'right', pos: [mil(xmil) - ox, 50.8 - oy] });
  const bot = (name: string, xmil: number, seed: PinSeed): PinSeed => ({ ...seed, name, side: 'left', pos: [mil(xmil) - ox, 2.54 - oy] });
  const pwm = new Set([3, 5, 6, 9, 10, 11]);
  const digital: PinSeed[] = [];
  for (let d = 0; d <= 13; d++) {
    const xmil = d <= 7 ? 2500 - d * 100 : 1640 - (d - 8) * 100;
    const fn = [
      ...(pwm.has(d) ? ['PWM'] : []),
      ...(d === 0 ? ['UART_RX'] : []),
      ...(d === 1 ? ['UART_TX'] : []),
      ...(d === 2 || d === 3 ? ['INT'] : []),
      ...(d === 10 ? ['SPI_SS'] : d === 11 ? ['SPI_MOSI'] : d === 12 ? ['SPI_MISO'] : d === 13 ? ['SPI_SCK', 'LED'] : []),
    ];
    digital.push(top(`D${d}`, xmil, pin.io(`D${d}`, String(d), fn)));
  }
  const analog: PinSeed[] = [];
  for (let a = 0; a <= 5; a++) {
    analog.push(bot(`A${a}`, 2000 + a * 100, pin.io(`A${a}`, `A${a}`, ['ADC', ...(a === 4 ? ['I2C_SDA'] : a === 5 ? ['I2C_SCL'] : [])])));
  }
  return pins(
    [
      bot('RESET', 1300, pin.in('RESET')),
      bot('3V3', 1400, pin.vout('3V3', 3.3)),
      bot('5V', 1500, pin.vout('5V', 5)),
      bot('GND', 1600, pin.gnd()),
      bot('GND', 1700, pin.gnd()),
      bot('VIN', 1800, pin.vin('VIN', 7, 12)),
    ],
    analog,
    [top('GND', 1040, pin.gnd()), top('AREF', 940, pin.in('AREF'))],
    digital.reverse(),
  );
})();

const arduinoUno = builtin({
  id: 'controller.arduino-uno-r3',
  name: 'Arduino Uno R3',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Microcontroller board',
  manufacturer: 'Arduino',
  description: 'ATmega328P board, 5 V logic, 14 digital I/O (6 PWM), 6 analog inputs. I²C on A4/A5, SPI on D10–D13, UART on D0/D1.',
  tags: ['arduino', 'atmega328p', 'avr', 'mcu', 'آردوینو'],
  specs: { mcu: 'ATmega328P', clock_MHz: 16, logic_V: 5, flash_kB: 32, sram_kB: 2, digital_io: 14, pwm_pins: 6, analog_inputs: 6, io_current_mA: 20, board_mm: '68.6×53.3' },
  mass_g: 25,
  geometry: boardGeometry({
    w: 68.6,
    h: 53.3,
    color: COLOR.pcbBlue,
    pins: unoPins,
    headers: 'socket',
    extras: [
      can(16, 12, -32, 11.5, 10.8),
      onBoard([14, 9, 10.9], -30, -19, COLOR.black, 'plastic'),
      chip(35, 7.6, 8, -10, 3.6),
      can(5, 11, -12, 12, 3.5),
      onBoard([3, 3, 1], -8, 22, COLOR.red, 'plastic'),
    ],
  }),
  pins: unoPins,
  programmable: { platform: 'arduino-avr', fqbn: 'arduino:avr:uno', logicVoltage: 5, upload: { via: 'usb', note: 'Connect the USB-B socket to the computer. The built-in bootloader does the rest.' } },
  footprint: { width: 68.6, height: 53.3 },
});

const nanoPins = pins(
  dualRow(
    [
      pin.io('D13', '13', ['SPI_SCK', 'LED']),
      pin.vout('3V3', 3.3),
      pin.in('AREF'),
      ...[0, 1, 2, 3].map((a) => pin.io(`A${a}`, `A${a}`, ['ADC'])),
      pin.io('A4', 'A4', ['ADC', 'I2C_SDA']),
      pin.io('A5', 'A5', ['ADC', 'I2C_SCL']),
      pin.in('A6', { gpio: 'A6', functions: ['ADC'] }),
      pin.in('A7', { gpio: 'A7', functions: ['ADC'] }),
      pin.vout('5V', 5),
      pin.in('RST'),
      pin.gnd(),
      pin.vin('VIN', 7, 12),
    ],
    [
      pin.io('D12', '12', ['SPI_MISO']),
      pin.io('D11', '11', ['PWM', 'SPI_MOSI']),
      pin.io('D10', '10', ['PWM', 'SPI_SS']),
      pin.io('D9', '9', ['PWM']),
      pin.io('D8', '8'),
      pin.io('D7', '7'),
      pin.io('D6', '6', ['PWM']),
      pin.io('D5', '5', ['PWM']),
      pin.io('D4', '4'),
      pin.io('D3', '3', ['PWM', 'INT']),
      pin.io('D2', '2', ['INT']),
      pin.gnd(),
      pin.in('RST'),
      pin.io('D0', '0', ['UART_RX']),
      pin.io('D1', '1', ['UART_TX']),
    ],
    15.24,
  ),
);

const arduinoNano = builtin({
  id: 'controller.arduino-nano',
  name: 'Arduino Nano',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Microcontroller board',
  manufacturer: 'Arduino',
  description: 'ATmega328P in a breadboard-friendly 30-pin DIP format, 5 V logic. Same core as the Uno with two extra analog inputs (A6, A7).',
  tags: ['arduino', 'nano', 'atmega328p', 'avr', 'mcu', 'آردوینو'],
  specs: { mcu: 'ATmega328P', clock_MHz: 16, logic_V: 5, flash_kB: 32, sram_kB: 2, digital_io: 14, pwm_pins: 6, analog_inputs: 8, board_mm: '43.2×17.8' },
  mass_g: 7,
  geometry: boardGeometry({
    w: 17.8,
    h: 43.2,
    color: COLOR.pcbBlue,
    pins: nanoPins,
    extras: [usbMicro(0, 19), chip(7, 7, 0, 2), can(3.5, 3.5, 0, -9, 1.5), chip(4, 5, 0, -16, 1)],
  }),
  pins: nanoPins,
  programmable: {
    platform: 'arduino-avr',
    fqbn: 'arduino:avr:nano',
    logicVoltage: 5,
    upload: { via: 'usb', note: 'Connect its USB socket to the computer. If the upload stalls on a clone board, set the board name to arduino:avr:nano:cpu=atmega328old (old bootloader).' },
  },
  footprint: { width: 17.8, height: 43.2 },
});

const esp = (n: number, fn: string[] = [], inputOnly = false): PinSeed =>
  inputOnly ? pin.in(`D${n}`, { gpio: String(n), functions: ['ADC', ...fn] }) : pin.io(`D${n}`, String(n), fn);

const esp32Pins = pins(
  dualRow(
    [
      pin.in('EN'),
      pin.in('VP', { gpio: '36', functions: ['ADC'] }),
      pin.in('VN', { gpio: '39', functions: ['ADC'] }),
      esp(34, [], true),
      esp(35, [], true),
      esp(32, ['PWM', 'ADC']),
      esp(33, ['PWM', 'ADC']),
      esp(25, ['PWM', 'ADC', 'DAC']),
      esp(26, ['PWM', 'ADC', 'DAC']),
      esp(27, ['PWM', 'ADC']),
      esp(14, ['PWM', 'ADC']),
      esp(12, ['PWM', 'ADC', 'BOOT_STRAP']),
      esp(13, ['PWM', 'ADC']),
      pin.gnd(),
      pin.vin('VIN', 5, 12),
    ],
    [
      esp(23, ['PWM', 'SPI_MOSI']),
      esp(22, ['PWM', 'I2C_SCL']),
      pin.io('TX0', '1', ['UART_TX']),
      pin.io('RX0', '3', ['UART_RX']),
      esp(21, ['PWM', 'I2C_SDA']),
      esp(19, ['PWM', 'SPI_MISO']),
      esp(18, ['PWM', 'SPI_SCK']),
      esp(5, ['PWM', 'SPI_SS', 'BOOT_STRAP']),
      pin.io('TX2', '17', ['PWM', 'UART_TX']),
      pin.io('RX2', '16', ['PWM', 'UART_RX']),
      esp(4, ['PWM', 'ADC']),
      esp(2, ['PWM', 'ADC', 'LED', 'BOOT_STRAP']),
      esp(15, ['PWM', 'ADC', 'BOOT_STRAP']),
      pin.gnd(),
      pin.vout('3V3', 3.3),
    ],
    25.4,
  ),
);

const esp32 = builtin({
  id: 'controller.esp32-devkit-v1',
  name: 'ESP32 DevKit V1 (30-pin)',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Microcontroller board',
  manufacturer: 'Espressif / DOIT',
  description: 'ESP32-WROOM-32 dual-core board with Wi-Fi and Bluetooth, 3.3 V logic (pins are NOT 5 V tolerant). GPIO 34–39 are input-only; GPIO 2, 5, 12, 15 are boot-strapping pins.',
  tags: ['esp32', 'wifi', 'bluetooth', 'mcu'],
  specs: { mcu: 'ESP32-D0WDQ6', cores: 2, clock_MHz: 240, logic_V: 3.3, flash_MB: 4, wifi: '802.11 b/g/n', bluetooth: 'BLE 4.2 + Classic', io_current_mA: 12, board_mm: '51.4×28.2' },
  mass_g: 10,
  geometry: boardGeometry({
    w: 28.2,
    h: 51.4,
    color: COLOR.pcbBlack,
    pins: esp32Pins,
    extras: [can(16, 18, 0, 12, 3.1), onBoard([18, 6.5, 0.9], 0, 22.4, COLOR.black, 'plastic'), usbMicro(0, -22.6), chip(5, 5, 0, -8)],
  }),
  pins: esp32Pins,
  ports: [SEAT],
  programmable: {
    platform: 'esp32',
    fqbn: 'esp32:esp32:esp32doit-devkit-v1',
    logicVoltage: 3.3,
    upload: { via: 'usb', note: 'Connect the micro-USB socket. The board resets into its bootloader by itself; if the upload does not start, hold BOOT while it connects.' },
  },
  footprint: { width: 28.2, height: 51.4 },
});

const gp = (n: number, fn: string[] = []): PinSeed => pin.io(`GP${n}`, String(n), ['PWM', ...fn]);

const picoPins = pins(
  dualRow(
    [
      gp(0, ['UART_TX', 'I2C_SDA']), gp(1, ['UART_RX', 'I2C_SCL']), pin.gnd(), gp(2), gp(3), gp(4, ['I2C_SDA']), gp(5, ['I2C_SCL']), pin.gnd(),
      gp(6), gp(7), gp(8), gp(9), pin.gnd(), gp(10), gp(11), gp(12), gp(13), pin.gnd(), gp(14), gp(15),
    ],
    [
      pin.vout('VBUS', 5), pin.vin('VSYS', 1.8, 5.5), pin.gnd(), pin.in('3V3_EN'), pin.vout('3V3', 3.3), pin.in('ADC_VREF'),
      gp(28, ['ADC']), pin.gnd('AGND'), gp(27, ['ADC']), gp(26, ['ADC']), pin.in('RUN'), gp(22), pin.gnd(),
      gp(21), gp(20), gp(19, ['SPI_MOSI']), gp(18, ['SPI_SCK']), pin.gnd(), gp(17, ['SPI_SS']), gp(16, ['SPI_MISO']),
    ],
    17.78,
  ),
);

const pico = builtin({
  id: 'controller.raspberry-pi-pico',
  name: 'Raspberry Pi Pico',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Microcontroller board',
  manufacturer: 'Raspberry Pi',
  description: 'RP2040 dual-core Cortex-M0+ board, 3.3 V logic, 26 GPIO with PWM on every pin and 3 ADC inputs. VBUS only carries 5 V while USB is connected.',
  tags: ['pico', 'rp2040', 'mcu'],
  specs: { mcu: 'RP2040', cores: 2, clock_MHz: 133, logic_V: 3.3, flash_MB: 2, sram_kB: 264, gpio: 26, adc_inputs: 3, board_mm: '51×21' },
  mass_g: 3,
  geometry: boardGeometry({
    w: 21,
    h: 51,
    color: COLOR.pcbGreen,
    pins: picoPins,
    extras: [usbMicro(0, 23), chip(7, 7, 0, 0), chip(3, 4, 0, 10, 0.8), onBoard([3.5, 4.5, 2.5], -4, 12.5, COLOR.white, 'plastic')],
  }),
  pins: picoPins,
  programmable: {
    platform: 'rp2040',
    fqbn: 'rp2040:rp2040:rpipico',
    logicVoltage: 3.3,
    upload: { via: 'usb', note: 'Connect the micro-USB socket. For the very first upload hold BOOTSEL while plugging it in; after that it uploads over its serial port.' },
  },
  footprint: { width: 21, height: 51 },
});

const RPI_HEADER: PinSeed[] = [
  pin.vout('3V3', 3.3), pin.vin('5V', 4.75, 5.25),
  pin.io('GPIO2', '2', ['I2C_SDA']), pin.vin('5V', 4.75, 5.25),
  pin.io('GPIO3', '3', ['I2C_SCL']), pin.gnd(),
  pin.io('GPIO4', '4'), pin.io('GPIO14', '14', ['UART_TX']),
  pin.gnd(), pin.io('GPIO15', '15', ['UART_RX']),
  pin.io('GPIO17', '17'), pin.io('GPIO18', '18', ['PWM']),
  pin.io('GPIO27', '27'), pin.gnd(),
  pin.io('GPIO22', '22'), pin.io('GPIO23', '23'),
  pin.vout('3V3', 3.3), pin.io('GPIO24', '24'),
  pin.io('GPIO10', '10', ['SPI_MOSI']), pin.gnd(),
  pin.io('GPIO9', '9', ['SPI_MISO']), pin.io('GPIO25', '25'),
  pin.io('GPIO11', '11', ['SPI_SCK']), pin.io('GPIO8', '8', ['SPI_CE0']),
  pin.gnd(), pin.io('GPIO7', '7', ['SPI_CE1']),
  pin.io('ID_SD', '0'), pin.io('ID_SC', '1'),
  pin.io('GPIO5', '5'), pin.gnd(),
  pin.io('GPIO6', '6'), pin.io('GPIO12', '12', ['PWM']),
  pin.io('GPIO13', '13', ['PWM']), pin.gnd(),
  pin.io('GPIO19', '19', ['PWM']), pin.io('GPIO16', '16'),
  pin.io('GPIO26', '26'), pin.io('GPIO20', '20'),
  pin.gnd(), pin.io('GPIO21', '21'),
];

const rpiPins = pins(
  RPI_HEADER.map((p, i) => {
    const col = Math.floor(i / 2);
    const odd = i % 2 === 0; // physical pins 1,3,5… are the inner row
    return {
      ...p,
      side: odd ? ('left' as const) : ('right' as const),
      pos: [Math.round((8.37 + col * 2.54 - 42.5) * 1000) / 1000, (odd ? 51.23 : 53.77) - 28] as [number, number],
    };
  }),
);

const rpi4 = builtin({
  id: 'controller.raspberry-pi-4b',
  name: 'Raspberry Pi 4 Model B',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Single-board computer',
  manufacturer: 'Raspberry Pi',
  description: 'Quad-core Cortex-A72 Linux computer with a 40-pin GPIO header, 3.3 V logic (not 5 V tolerant). Needs a 5 V / 3 A supply; pins are listed in physical order 1…40.',
  tags: ['raspberry pi', 'sbc', 'linux', 'ros'],
  specs: { soc: 'BCM2711', cores: 4, clock_GHz: 1.5, logic_V: 3.3, supply: '5 V 3 A', gpio: 28, board_mm: '85×56', mount: '4× M2.5 on 58×49 mm' },
  mass_g: 46,
  geometry: boardGeometry({
    w: 85,
    h: 56,
    color: COLOR.pcbGreen,
    pins: rpiPins,
    headers: 'up',
    extras: [
      can(15, 15, -13, 4, 2.4),
      can(17.5, 13.2, 34, -18.5, 15.6),
      can(17.5, 13.2, 34, -0.5, 15.6),
      can(21, 16, 32, 17.7, 13.5),
      can(9, 7.4, -31.3, -24.5, 3.2),
      can(6.5, 7.5, -16.5, -24.2, 3),
      can(6.5, 7.5, -3, -24.2, 3),
      chip(12, 10, 8, 6, 1),
    ],
  }),
  pins: rpiPins,
  ports: [
    { id: 'hole1', kind: 'hole', position: [-39, -24.5, 0], axis: [0, 0, -1], diameter: 2.7 },
    { id: 'hole2', kind: 'hole', position: [19, -24.5, 0], axis: [0, 0, -1], diameter: 2.7 },
    { id: 'hole3', kind: 'hole', position: [-39, 24.5, 0], axis: [0, 0, -1], diameter: 2.7 },
    { id: 'hole4', kind: 'hole', position: [19, 24.5, 0], axis: [0, 0, -1], diameter: 2.7 },
  ],
  programmable: { platform: 'linux', logicVoltage: 3.3, upload: { via: 'on-device', note: 'The Pi runs Linux: copy the files to it (SSH or SD card) and run them there. Nothing is compiled or flashed from here.' } },
  footprint: { width: 85, height: 56 },
});

// The Zero has the same 40-pin header, along its top edge (mechanical drawing: board 65 × 30, holes on 58 × 23 mm).
const rpiZeroPins = pins(
  RPI_HEADER.map((p, i) => {
    const col = Math.floor(i / 2);
    const odd = i % 2 === 0;
    return {
      ...p,
      side: odd ? ('left' as const) : ('right' as const),
      pos: [Math.round((8.37 + col * 2.54 - 32.5) * 1000) / 1000, (odd ? 25.23 : 27.77) - 15] as [number, number],
    };
  }),
);

const rpiZero2 = builtin({
  id: 'controller.raspberry-pi-zero-2w',
  name: 'Raspberry Pi Zero 2 W',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Single-board computer',
  manufacturer: 'Raspberry Pi',
  description: 'Quad-core Cortex-A53 Linux computer with Wi-Fi, a camera (CSI) connector and the 40-pin GPIO header, 3.3 V logic (not 5 V tolerant). Modelled with the header soldered on the underside, so the board plugs face-up into a socket on a carrier board. Pins are listed in physical order 1…40.',
  tags: ['raspberry pi', 'sbc', 'linux', 'camera', 'vision'],
  specs: { soc: 'RP3A0 (BCM2710A1)', cores: 4, clock_GHz: 1, ram_MB: 512, logic_V: 3.3, supply: '5 V 2.5 A', wifi: '802.11 b/g/n', board_mm: '65×30', mount: '4× M2.5 on 58×23 mm' },
  mass_g: 10,
  geometry: boardGeometry({
    w: 65,
    h: 30,
    color: COLOR.pcbGreen,
    pins: rpiZeroPins,
    headers: 'down',
    extras: [can(14, 14, -6.5, -1, 1.4), can(11.4, 7.6, -20.1, -11.5, 3.3), can(7.6, 5.6, 8.9, -12.6, 2.7), can(7.6, 5.6, 21.5, -12.6, 2.7), onBoard([4, 17, 1.2], 30.6, 0, COLOR.white, 'plastic')],
  }),
  pins: rpiZeroPins,
  ports: [
    SEAT,
    { id: 'hole1', kind: 'hole', position: [-29, -11.5, 0], axis: [0, 0, -1], diameter: 2.75 },
    { id: 'hole2', kind: 'hole', position: [29, -11.5, 0], axis: [0, 0, -1], diameter: 2.75 },
    { id: 'hole3', kind: 'hole', position: [-29, 11.5, 0], axis: [0, 0, -1], diameter: 2.75 },
    { id: 'hole4', kind: 'hole', position: [29, 11.5, 0], axis: [0, 0, -1], diameter: 2.75 },
  ],
  programmable: { platform: 'linux', logicVoltage: 3.3, upload: { via: 'on-device', note: 'The Pi runs Linux: copy the files to it (SSH or SD card) and run them there. Nothing is compiled or flashed from here.' } },
  footprint: { width: 65, height: 30 },
});

// ═══════════════════════════ Drivers ═══════════════════════════

interface StepStick {
  id: string;
  name: string;
  description: string;
  specs: Record<string, number | string>;
  left: PinSeed[];
  right: PinSeed[];
  color: string;
}

const STEPSTICKS: StepStick[] = [
  {
    id: 'a4988',
    name: 'A4988 stepper driver',
    description: 'Bipolar stepper driver, up to 1/16 microstepping, ~1 A/phase without cooling (2 A peak). Set the current limit with the trimmer before connecting a motor; put ≥47 µF across VMOT/GND.',
    specs: { motor_supply_V: '8–35', logic_supply_V: '3–5.5', max_current_A: 2, microstepping: '1, 1/2, 1/4, 1/8, 1/16' },
    left: [pin.in('EN'), pin.in('MS1'), pin.in('MS2'), pin.in('MS3'), pin.in('RST'), pin.in('SLP'), pin.in('STEP'), pin.in('DIR')],
    right: [pin.vin('VMOT', 8, 35), pin.gnd(), pin.out('2B'), pin.out('2A'), pin.out('1A'), pin.out('1B'), pin.vin('VDD', 3, 5.5), pin.gnd()],
    color: COLOR.pcbRed,
  },
  {
    id: 'drv8825',
    name: 'DRV8825 stepper driver',
    description: 'Bipolar stepper driver, up to 1/32 microstepping, 1.5 A/phase without cooling (2.2 A peak). Pin-compatible with the A4988 carrier except FAULT replaces VDD.',
    specs: { motor_supply_V: '8.2–45', max_current_A: 2.2, microstepping: '1 … 1/32' },
    left: [pin.in('EN'), pin.in('M0'), pin.in('M1'), pin.in('M2'), pin.in('RST'), pin.in('SLP'), pin.in('STEP'), pin.in('DIR')],
    right: [pin.vin('VMOT', 8.2, 45), pin.gnd(), pin.out('B2'), pin.out('B1'), pin.out('A1'), pin.out('A2'), pin.out('FAULT'), pin.gnd()],
    color: COLOR.pcbPurple,
  },
  {
    id: 'tmc2209',
    name: 'TMC2209 silent stepper driver',
    description: 'Trinamic StealthChop driver, 2 A RMS, UART configuration and sensorless homing (StallGuard). Pin order of the BigTreeTech v1.2 carrier.',
    specs: { motor_supply_V: '4.75–28', logic_supply_V: '3.3–5', max_current_A_rms: 2, microstepping: 'up to 1/256 (interpolated)', interface: 'STEP/DIR + UART' },
    left: [pin.in('EN'), pin.in('MS1'), pin.in('MS2'), pin.io('PDN_UART', undefined, ['UART_RX']), pin.out('TX', { functions: ['UART_TX'] }), pin.in('CLK'), pin.in('STEP'), pin.in('DIR')],
    right: [pin.vin('VM', 4.75, 28), pin.gnd(), pin.out('A2'), pin.out('A1'), pin.out('B1'), pin.out('B2'), pin.vin('VIO', 3.3, 5), pin.gnd()],
    color: COLOR.pcbBlack,
  },
];

const stepSticks = STEPSTICKS.map((s) => {
  const p = pins(dualRow(s.left, s.right, 12.7));
  return builtin({
    id: `driver.stepper.${s.id}`,
    name: s.name,
    domain: 'electronic',
    category: 'driver',
    subcategory: 'Stepper driver',
    description: s.description,
    tags: ['stepper driver', 'stepstick', s.id],
    specs: { ...s.specs, board_mm: '20.3×15.2' },
    mass_g: 2,
    geometry: boardGeometry({
      w: 15.24,
      h: 20.32,
      color: s.color,
      pins: p,
      extras: [chip(5, 5, 0, -1, 1), onBoard([9, 9, 5], 0, -1, COLOR.alu, 'metal'), cyl(1.6, 1.5, [0, 7, PCB_T + 0.75], COLOR.chrome, 'metal')],
    }),
    pins: p,
    footprint: { width: 15.24, height: 20.32 },
  });
});

const l298nPins = pins(
  singleRow([pin.out('OUT1'), pin.out('OUT2')], { pitch: 5, x: -18, y: 6, vertical: true, side: 'right' }),
  singleRow([pin.out('OUT3'), pin.out('OUT4')], { pitch: 5, x: 18, y: 6, vertical: true, side: 'right' }),
  singleRow([pin.vin('VS', 5, 35, { id: '12V' }), pin.gnd(), pin.vout('5V', 5)], { pitch: 5, x: -8, y: -18, side: 'left' }),
  singleRow([pin.in('ENA'), pin.in('IN1'), pin.in('IN2'), pin.in('IN3'), pin.in('IN4'), pin.in('ENB')], { x: 10, y: -18, side: 'left' }),
);

const l298n = builtin({
  id: 'driver.dc.l298n',
  name: 'L298N dual H-bridge module',
  domain: 'electronic',
  category: 'driver',
  subcategory: 'DC motor driver',
  description: 'Dual 2 A bipolar H-bridge for two DC motors or one stepper. Drops ~2 V across the bridge. The 5 V terminal is a regulator OUTPUT while the on-board jumper is fitted (VS ≤ 12 V) — do not also feed it from the MCU.',
  tags: ['h-bridge', 'dc motor driver', 'l298'],
  specs: { motor_supply_V: '5–35', max_current_A_per_channel: 2, logic_V: 5, voltage_drop_V: 2, board_mm: '43×43×27' },
  mass_g: 30,
  geometry: boardGeometry({
    w: 43,
    h: 43,
    color: COLOR.pcbRed,
    pins: l298nPins,
    headers: 'none',
    extras: [
      onBoard([23, 16, 25], 0, 10, COLOR.black, 'metal'),
      terminal(8, 10, -18, 6),
      terminal(8, 10, 18, 6),
      terminal(15, 8, -8, -17.5),
      onBoard([15.5, 2.6, 8.5], 10, -18, COLOR.black, 'plastic'),
      cyl(4, 10, [-14, -6, PCB_T + 5], COLOR.black, 'plastic'),
    ],
  }),
  pins: l298nPins,
  footprint: { width: 43, height: 43 },
});

const tb6612Pins = pins(
  dualRow(
    [pin.vin('VM', 2.5, 13.5), pin.vin('VCC', 2.7, 5.5), pin.gnd(), pin.out('AO1'), pin.out('AO2'), pin.out('BO2'), pin.out('BO1'), pin.gnd()],
    [pin.in('PWMA', { functions: ['PWM'] }), pin.in('AIN2'), pin.in('AIN1'), pin.in('STBY'), pin.in('BIN1'), pin.in('BIN2'), pin.in('PWMB', { functions: ['PWM'] }), pin.gnd()],
    15.24,
  ),
);

const tb6612 = builtin({
  id: 'driver.dc.tb6612fng',
  name: 'TB6612FNG dual motor driver',
  domain: 'electronic',
  category: 'driver',
  subcategory: 'DC motor driver',
  description: 'Efficient MOSFET dual H-bridge, 1.2 A continuous (3.2 A peak) per channel. Pull STBY high to enable. Much lower loss than the L298N.',
  tags: ['h-bridge', 'dc motor driver', 'tb6612'],
  specs: { motor_supply_V: '2.5–13.5', logic_supply_V: '2.7–5.5', max_current_A_per_channel: 1.2, peak_current_A: 3.2, board_mm: '20.3×20.3' },
  mass_g: 2,
  geometry: boardGeometry({ w: 20.32, h: 20.32, color: COLOR.pcbRed, pins: tb6612Pins, extras: [chip(8, 5.5, 0, 0)] }),
  pins: tb6612Pins,
  footprint: { width: 20.32, height: 20.32 },
});

const pca9685Pins = pins(
  singleRow(
    [pin.gnd(), pin.in('OE'), pin.io('SCL', undefined, ['I2C_SCL']), pin.io('SDA', undefined, ['I2C_SDA']), pin.vin('VCC', 2.3, 5.5), pin.vin('V+', 4.8, 6)],
    { x: -28.5, y: 0, vertical: true, side: 'left' },
  ),
  singleRow(
    Array.from({ length: 16 }, (_, i) => pin.out(`PWM${i}`, { functions: ['PWM'] })),
    { x: 2, y: -9, side: 'right' },
  ),
);

const pca9685 = builtin({
  id: 'driver.servo.pca9685',
  name: 'PCA9685 16-channel PWM / servo driver',
  domain: 'electronic',
  category: 'driver',
  subcategory: 'Servo driver',
  description: '16-channel 12-bit PWM generator on I²C (default address 0x40). VCC is the logic supply; V+ is the separate servo power rail that is passed to all 16 output connectors.',
  tags: ['servo driver', 'pwm', 'i2c', 'pca9685'],
  specs: { channels: 16, resolution_bits: 12, interface: 'I2C', i2c_address: '0x40', logic_supply_V: '2.3–5.5', servo_rail_V: '≤6', board_mm: '62.5×25.4' },
  mass_g: 9,
  geometry: boardGeometry({
    w: 62.5,
    h: 25.4,
    color: COLOR.pcbBlue,
    pins: pca9685Pins,
    headers: 'up',
    extras: [chip(9.7, 4.4, 2, 2), terminal(10, 7.5, 2, 9), cyl(4, 8, [20, 6, PCB_T + 4], COLOR.black, 'plastic')],
  }),
  pins: pca9685Pins,
  ports: [SEAT],
  footprint: { width: 62.5, height: 25.4 },
});

const escPins = pins(
  singleRow([pin.vin('BAT+', 7, 16.8), pin.gnd('BAT-')], { pitch: 6, x: -22, y: 0, vertical: true, side: 'left' }),
  singleRow([pin.in('SIG', { functions: ['PWM'] }), pin.vout('BEC_5V', 5), pin.gnd()], { x: -22, y: -9, side: 'left' }),
  singleRow([pin.out('A'), pin.out('B'), pin.out('C')], { pitch: 6, x: 22, y: 0, vertical: true, side: 'right' }),
);

const esc30 = builtin({
  id: 'driver.bldc.esc-30a',
  name: 'Brushless ESC 30 A (2–4S, 5 V BEC)',
  domain: 'electronic',
  category: 'driver',
  subcategory: 'BLDC ESC',
  description: 'Sensorless brushless speed controller, 30 A continuous. Throttle is a 50 Hz servo-style PWM signal (1000–2000 µs). The BEC supplies 5 V / 2 A.',
  tags: ['esc', 'bldc', 'brushless'],
  specs: { continuous_current_A: 30, battery: '2–4S LiPo', bec: '5 V 2 A', signal: 'PWM 1000–2000 µs', size_mm: '45×24×9' },
  mass_g: 25,
  geometry: {
    primitives: [
      box([45, 24, 8], [0, 0, 4], COLOR.blue, 'plastic'),
      box([30, 20, 1.5], [0, 0, 8.75], COLOR.alu, 'metal'),
    ],
  },
  pins: escPins,
  footprint: { width: 48, height: 24 },
});

// ═══════════════════════════ Sensors ═══════════════════════════

const i2c = (): PinSeed[] => [pin.io('SCL', undefined, ['I2C_SCL']), pin.io('SDA', undefined, ['I2C_SDA'])];

function breakout(o: {
  id: string;
  name: string;
  category: ModuleDef['category'];
  subcategory: string;
  description: string;
  tags: string[];
  specs: Record<string, number | string>;
  w: number;
  h: number;
  color?: string;
  row: PinSeed[];
  mass?: number;
  extras?: Primitive[];
  ports?: ModuleDef['ports'];
}): ModuleDef {
  const p = pins(singleRow(o.row, { y: -o.h / 2 + 1.6 }));
  return builtin({
    id: o.id,
    name: o.name,
    domain: 'electronic',
    category: o.category,
    subcategory: o.subcategory,
    description: o.description,
    tags: o.tags,
    specs: { ...o.specs, board_mm: `${o.w}×${o.h}` },
    mass_g: o.mass ?? 2,
    geometry: boardGeometry({ w: o.w, h: o.h, color: o.color ?? COLOR.pcbBlue, pins: p, extras: o.extras }),
    pins: p,
    ports: [SEAT, ...(o.ports ?? [])],
    footprint: { width: o.w, height: o.h },
  });
}

// Mechanical drawing: board 25 × 23.862 mm, four Ø2.2 holes 21 mm apart, rows 12.5 mm apart, the lower row 2 mm from the edge.
const piCamera3 = builtin({
  id: 'sensor.camera.rpi-camera-3',
  name: 'Raspberry Pi Camera Module 3',
  domain: 'electronic',
  category: 'sensor',
  subcategory: 'Camera',
  manufacturer: 'Raspberry Pi',
  description: '12-megapixel autofocus camera (Sony IMX708). It connects to the camera (CSI) connector of a Raspberry Pi with a flat ribbon cable — a Pi Zero needs the narrow 22-way cable — so it has no pins to wire here. The lens looks along +Z.',
  tags: ['camera', 'vision', 'csi', 'دوربین'],
  specs: { sensor: 'IMX708', resolution: '4608×2592', field_of_view_deg: 75, focus: 'autofocus', interface: 'CSI-2', board_mm: '25×23.86', mount: '4× M2 on 21×12.5 mm' },
  mass_g: 4,
  geometry: {
    primitives: [
      extrude(rectPoints(25, 23.86, 2), 1, [0, 0, 0.5], COLOR.pcbGreen, 'pcb', { circles: [[-10.5, -9.93, 1.1], [10.5, -9.93, 1.1], [-10.5, 2.57, 1.1], [10.5, 2.57, 1.1]] }),
      box([8.5, 8.5, 4.2], [0, 2.6, 3.1], COLOR.black, 'plastic'),
      cyl(3.6, 3, [0, 2.6, 6.7], COLOR.black, 'plastic'),
      box([17, 5.5, 2.6], [0, -9.1, -1.3], COLOR.white, 'plastic'),
    ],
  },
  ports: [
    { id: 'hole1', kind: 'hole', position: [-10.5, -9.93, 1], axis: [0, 0, 1], diameter: 2.2 },
    { id: 'hole2', kind: 'hole', position: [10.5, -9.93, 1], axis: [0, 0, 1], diameter: 2.2 },
    { id: 'hole3', kind: 'hole', position: [-10.5, 2.57, 1], axis: [0, 0, 1], diameter: 2.2 },
    { id: 'hole4', kind: 'hole', position: [10.5, 2.57, 1], axis: [0, 0, 1], diameter: 2.2 },
    { id: 'back', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Back of the board' },
    { id: 'lens', kind: 'axis', position: [0, 2.6, 8.2], axis: [0, 0, 1], note: 'Optical axis' },
  ],
});

const sensors: ModuleDef[] = [
  breakout({
    id: 'sensor.imu.mpu6050',
    name: 'MPU-6050 IMU (GY-521)',
    category: 'sensor',
    subcategory: 'IMU',
    description: '6-axis accelerometer + gyroscope on I²C (0x68, or 0x69 with AD0 high). The GY-521 board has a 3.3 V regulator and I²C pull-ups.',
    tags: ['imu', 'gyro', 'accelerometer', 'i2c'],
    specs: { axes: 6, interface: 'I2C', i2c_address: '0x68 / 0x69', supply_V: '3.3–5', gyro_range_dps: '±250…±2000', accel_range_g: '±2…±16' },
    w: 20.3,
    h: 15.6,
    row: [pin.vin('VCC', 3.3, 5), pin.gnd(), ...i2c(), pin.io('XDA'), pin.io('XCL'), pin.in('AD0'), pin.out('INT')],
    extras: [chip(4, 4, 0, 2, 0.9)],
  }),
  breakout({
    id: 'sensor.distance.vl53l0x',
    name: 'VL53L0X time-of-flight distance sensor',
    category: 'sensor',
    subcategory: 'Distance',
    description: 'Laser time-of-flight ranging up to 2 m on I²C (0x29). Use XSHUT to give several sensors different addresses.',
    tags: ['tof', 'distance', 'lidar', 'i2c'],
    specs: { range_mm: '30–2000', interface: 'I2C', i2c_address: '0x29', supply_V: '2.6–5.5', field_of_view_deg: 25 },
    w: 25,
    h: 10.7,
    color: COLOR.pcbPurple,
    row: [pin.vin('VIN', 2.6, 5.5), pin.gnd(), ...i2c(), pin.out('GPIO1'), pin.in('XSHUT')],
    extras: [chip(4.4, 2.4, 0, 2.5, 1)],
  }),
  breakout({
    id: 'sensor.encoder.as5600',
    name: 'AS5600 magnetic rotary encoder',
    category: 'sensor',
    subcategory: 'Encoder',
    description: '12-bit contactless absolute angle sensor on I²C (0x36). Needs a diametrically magnetised 6 mm magnet centred 0.5–3 mm above the chip, on the shaft axis.',
    tags: ['encoder', 'magnetic', 'absolute', 'i2c', 'انکودر'],
    specs: { resolution_bits: 12, interface: 'I2C / analog / PWM', i2c_address: '0x36', supply_V: '3.3–5', magnet_gap_mm: '0.5–3' },
    w: 23,
    h: 23,
    color: COLOR.pcbBlack,
    row: [pin.vin('VCC', 3.3, 5), pin.out('OUT'), pin.gnd(), pin.in('DIR'), ...i2c(), pin.io('GPO')],
    extras: [chip(5, 4, 0, 0, 1.6)],
    ports: [{ id: 'axis', kind: 'axis', position: [0, 0, 3.2], axis: [0, 0, 1], note: 'Sensing axis — align with the shaft/magnet' }],
  }),
  breakout({
    id: 'sensor.current.ina219',
    name: 'INA219 current / power monitor',
    category: 'sensor',
    subcategory: 'Current',
    description: 'High-side current and bus-voltage monitor on I²C (0x40), ±3.2 A with the on-board 0.1 Ω shunt, bus up to 26 V. Wire the load current through VIN+ → VIN−.',
    tags: ['current sensor', 'power monitor', 'i2c'],
    specs: { max_current_A: 3.2, bus_V_max: 26, interface: 'I2C', i2c_address: '0x40', supply_V: '3–5.5' },
    w: 25.5,
    h: 22.3,
    row: [pin.vin('VCC', 3, 5.5), pin.gnd(), ...i2c(), pin.pas('VIN-'), pin.pas('VIN+')],
    extras: [chip(3, 3, 0, 3, 1), terminal(10, 7.5, 0, 7, COLOR.blue)],
  }),
  breakout({
    id: 'sensor.line.tcrt5000',
    name: 'TCRT5000 line / reflectance sensor',
    category: 'sensor',
    subcategory: 'Reflectance',
    description: 'IR reflectance sensor with comparator. DO switches at the trimmer threshold, AO is the raw analog level. Mount 2–10 mm above the surface.',
    tags: ['line follower', 'ir', 'reflectance'],
    specs: { supply_V: '3.3–5', sensing_distance_mm: '2–10', outputs: 'digital + analog' },
    w: 32,
    h: 14,
    row: [pin.vin('VCC', 3.3, 5), pin.gnd(), pin.out('DO'), pin.out('AO')],
    extras: [onBoard([10, 5.8, 7], 10, 2, COLOR.black, 'plastic'), onBoard([6.5, 6.5, 5], -6, 2, COLOR.blue, 'plastic')],
  }),
  breakout({
    id: 'sensor.switch.endstop',
    name: 'Mechanical endstop module',
    category: 'sensor',
    subcategory: 'Limit switch',
    description: 'Micro-switch limit sensor with an LED and pull-up. SIG goes low when the lever is pressed.',
    tags: ['endstop', 'limit switch', 'homing', 'میکروسوئیچ'],
    specs: { supply_V: '3.3–5', output: 'active low', switch: 'SPDT micro-switch' },
    w: 40,
    h: 16,
    color: COLOR.pcbRed,
    row: [pin.vin('VCC', 3.3, 5), pin.gnd(), pin.out('SIG')],
    extras: [onBoard([20, 6.4, 10], 8, 3, COLOR.black, 'plastic'), onBoard([18, 4, 0.5], 12, 7.5, COLOR.chrome, 'metal')],
  }),
];

const hcsr04Pins = pins(singleRow([pin.vin('VCC', 4.5, 5.5), pin.in('TRIG'), pin.out('ECHO'), pin.gnd()], { y: -8 }));

const hcsr04 = builtin({
  id: 'sensor.distance.hc-sr04',
  name: 'HC-SR04 ultrasonic distance sensor',
  domain: 'electronic',
  category: 'sensor',
  subcategory: 'Distance',
  description: 'Ultrasonic ranger, 2–400 cm. 5 V device: ECHO is a 5 V signal — use a divider or level shifter into a 3.3 V MCU.',
  tags: ['ultrasonic', 'distance', 'sonar'],
  specs: { range_cm: '2–400', supply_V: 5, beam_angle_deg: 15, trigger: '10 µs pulse', echo_level_V: 5, board_mm: '45×20' },
  mass_g: 9,
  geometry: boardGeometry({
    w: 45,
    h: 20,
    color: COLOR.pcbBlue,
    pins: hcsr04Pins,
    extras: [
      cyl(8, 12, [-13, 1, PCB_T + 6], COLOR.chrome, 'metal'),
      cyl(8, 12, [13, 1, PCB_T + 6], COLOR.chrome, 'metal'),
      cyl(6.4, 0.4, [-13, 1, PCB_T + 12.1], COLOR.black, 'metal'),
      cyl(6.4, 0.4, [13, 1, PCB_T + 12.1], COLOR.black, 'metal'),
      can(10, 3.5, 0, 7, 3.5),
    ],
  }),
  pins: hcsr04Pins,
  ports: [{ id: 'beam', kind: 'axis', position: [0, 1, PCB_T + 12], axis: [0, 0, 1], note: 'Sensing direction' }],
  footprint: { width: 45, height: 20 },
});

// ═══════════════════════════ Power ═══════════════════════════

function lipo(cells: number, mah: number, size: [number, number, number], mass: number): ModuleDef {
  const v = Math.round(cells * 3.7 * 10) / 10;
  const [L, W, H] = size;
  return builtin({
    id: `power.battery.lipo-${cells}s-${mah}`,
    electricalRole: 'battery',
    name: `LiPo battery ${cells}S ${mah} mAh (${v} V)`,
    domain: 'electronic',
    category: 'power',
    subcategory: 'Battery',
    refPrefix: 'BT',
    description: `${cells}-cell lithium-polymer pack: ${v} V nominal, ${(cells * 4.2).toFixed(1)} V full, ${(cells * 3.3).toFixed(1)} V cut-off. Always fuse the output and never discharge below the cut-off.`,
    tags: ['battery', 'lipo', 'باتری'],
    specs: { cells, nominal_V: v, full_V: Math.round(cells * 4.2 * 10) / 10, cutoff_V: Math.round(cells * 3.3 * 10) / 10, capacity_mAh: mah, energy_Wh: Math.round(v * mah) / 1000, discharge_C: 25, size_mm: `${L}×${W}×${H}` },
    mass_g: mass,
    geometry: {
      primitives: [
        box([L, W, H], [0, 0, H / 2], COLOR.blue, 'plastic'),
        box([L * 0.6, W + 0.2, H + 0.1], [0, 0, H / 2 + 0.05], COLOR.black, 'plastic'),
        box([12, 8, 6], [L / 2 + 6, 0, H / 2], COLOR.yellow, 'plastic'),
      ],
    },
    pins: pins(singleRow([pin.vout('+', v), pin.gnd('-')], { pitch: 5, side: 'right' })),
    ports: [SEAT],
    footprint: { width: 12, height: 6 },
  });
}

const ubecPins = pins(
  singleRow([pin.vin('IN+', 6.5, 25.2), pin.gnd('IN-')], { pitch: 6, x: -20, y: 0, vertical: true, side: 'left' }),
  singleRow([pin.vout('OUT+', 6), pin.gnd('OUT-')], { pitch: 6, x: 20, y: 0, vertical: true, side: 'right' }),
);

const ubec6v = builtin({
  id: 'power.regulator.ubec-6v-10a',
  name: 'Servo UBEC 6 V 10 A (switching)',
  domain: 'electronic',
  category: 'power',
  subcategory: 'DC-DC converter',
  description: "Switching battery-eliminator circuit for a servo rail: 6 V out from a 2–6S pack, 10 A continuous (about 20 A peak). One of these feeds a bank of nine standard servos; do not pull a whole 18-servo robot through one. Size and mass are typical of 10 A UBECs, not one maker's data — check the one you buy.",
  tags: ['ubec', 'bec', 'regulator', 'servo power', 'step-down'],
  specs: { input_V: '6.5–25.2 (2–6S)', output_V: 6, continuous_current_A: 10, peak_current_A: 20, size_mm: '44×22×12' },
  mass_g: 40,
  geometry: boardGeometry({ w: 44, h: 22, color: COLOR.pcbBlack, pins: ubecPins, headers: 'none', extras: [onBoard([40, 20, 9], 0, 0, COLOR.black, 'plastic'), onBoard([12, 12, 10.4], -6, 0, COLOR.shield, 'metal')] }),
  pins: ubecPins,
  ports: [SEAT],
  footprint: { width: 44, height: 22 },
});

const lm2596Pins = pins(
  singleRow([pin.vin('IN+', 4.5, 40), pin.gnd('IN-')], { pitch: 16, x: -19.5, y: 0, vertical: true, side: 'left' }),
  singleRow([pin.vout('OUT+', 5), pin.gnd('OUT-')], { pitch: 16, x: 19.5, y: 0, vertical: true, side: 'right' }),
);

const lm2596 = builtin({
  id: 'power.regulator.lm2596-5v',
  name: 'LM2596 buck converter (set to 5 V)',
  domain: 'electronic',
  category: 'power',
  subcategory: 'DC-DC converter',
  description: 'Adjustable step-down module, 3 A max (2 A continuous without heatsink). Output is trimmer-adjustable 1.25–35 V; this module is modelled as set to 5 V — measure it before connecting logic.',
  tags: ['buck', 'regulator', 'dc-dc', 'step-down'],
  specs: { input_V: '4.5–40', output_V: 5, max_current_A: 3, efficiency_pct: 88, switching_kHz: 150, board_mm: '43×21' },
  mass_g: 12,
  geometry: boardGeometry({
    w: 43,
    h: 21,
    color: COLOR.pcbBlue,
    pins: lm2596Pins,
    headers: 'none',
    extras: [
      onBoard([12, 12, 7], 6, -3, COLOR.black, 'plastic'),
      onBoard([10, 9, 4.5], -7, -4, COLOR.black, 'plastic'),
      cyl(4, 10.5, [-14, 5, PCB_T + 5.25], COLOR.darkSteel, 'metal'),
      cyl(4, 10.5, [14, 5, PCB_T + 5.25], COLOR.darkSteel, 'metal'),
      onBoard([9.5, 4.5, 10], -2, 7, COLOR.blue, 'plastic'),
    ],
  }),
  pins: lm2596Pins,
  ports: [SEAT],
  footprint: { width: 43, height: 21 },
});

const psu12 = builtin({
  id: 'power.supply.dc-12v-5a',
  name: 'DC power supply 12 V 5 A',
  domain: 'electronic',
  category: 'power',
  subcategory: 'Mains supply',
  description: 'External 12 V / 5 A (60 W) desktop adapter with a 5.5×2.1 mm barrel plug. Modelled as an ideal 12 V source.',
  tags: ['power supply', 'adapter', '12v', 'آداپتور'],
  specs: { output_V: 12, max_current_A: 5, power_W: 60, connector: '5.5×2.1 mm barrel' },
  mass_g: 250,
  geometry: {
    primitives: [box([110, 50, 32], [0, 0, 16], COLOR.black, 'plastic'), cyl(4.5, 14, [62, 0, 16], COLOR.black, 'plastic', { rotation: [0, 90, 0] })],
  },
  pins: pins(singleRow([pin.vout('V+', 12), pin.gnd('GND')], { pitch: 5, side: 'right' })),
  refPrefix: 'PS',
  footprint: { width: 14, height: 9 },
});

// ═══════════════════════════ Communication & display ═══════════════════════════

const hc05 = breakout({
  id: 'comms.bluetooth.hc-05',
  name: 'HC-05 Bluetooth serial module',
  category: 'comms',
  subcategory: 'Bluetooth',
  description: 'Bluetooth 2.0 SPP serial bridge (default 9600 baud). RXD is a 3.3 V input — divide a 5 V TX down. Cross the lines: module TXD → MCU RX.',
  tags: ['bluetooth', 'serial', 'uart'],
  specs: { supply_V: '3.6–6', logic_V: 3.3, interface: 'UART', default_baud: 9600, range_m: 10 },
  w: 15.2,
  h: 35.7,
  row: [pin.in('EN'), pin.vin('VCC', 3.6, 6), pin.gnd(), pin.out('TXD', { functions: ['UART_TX'] }), pin.in('RXD', { functions: ['UART_RX'] }), pin.out('STATE')],
  extras: [chip(13, 27, 0, 4, 2.2), can(9, 9, 0, 0, 2.6)],
});

const nrfPins = pins(
  dualRow(
    [pin.gnd(), pin.in('CE'), pin.in('SCK', { functions: ['SPI_SCK'] }), pin.out('MISO', { functions: ['SPI_MISO'] })],
    [pin.vin('VCC', 1.9, 3.6), pin.in('CSN', { functions: ['SPI_SS'] }), pin.in('MOSI', { functions: ['SPI_MOSI'] }), pin.out('IRQ')],
    2.54,
  ).map((p) => ({ ...p, pos: [p.pos![0], p.pos![1] - 9] as [number, number] })),
);

const nrf24 = builtin({
  id: 'comms.radio.nrf24l01',
  name: 'nRF24L01+ 2.4 GHz radio',
  domain: 'electronic',
  category: 'comms',
  subcategory: 'Radio',
  description: '2.4 GHz transceiver on SPI, up to 2 Mbit/s. VCC is 3.3 V ONLY (5 V destroys it); the logic pins are 5 V tolerant. Add a 10 µF capacitor across VCC/GND.',
  tags: ['radio', 'nrf24', 'spi', '2.4ghz'],
  specs: { supply_V: '1.9–3.6', interface: 'SPI', data_rate: '250 k / 1 M / 2 Mbit/s', range_m: 100, board_mm: '29×15.2' },
  mass_g: 2,
  geometry: boardGeometry({ w: 15.2, h: 29, color: COLOR.pcbBlack, pins: nrfPins, extras: [chip(4, 4, 0, 0, 0.9), can(3.2, 2.5, 4, -2, 0.8)] }),
  pins: nrfPins,
  footprint: { width: 15.2, height: 29 },
});

const oled = breakout({
  id: 'display.oled.ssd1306-096',
  name: 'SSD1306 OLED 0.96" 128×64 (I²C)',
  category: 'display',
  subcategory: 'OLED',
  description: 'Monochrome 128×64 OLED on I²C (0x3C). Good for status and debugging output.',
  tags: ['oled', 'display', 'i2c', 'ssd1306'],
  specs: { resolution: '128×64', interface: 'I2C', i2c_address: '0x3C', supply_V: '3.3–5', diagonal_in: 0.96 },
  w: 27.3,
  h: 27.8,
  row: [pin.gnd(), pin.vin('VCC', 3.3, 5), ...i2c()],
  extras: [onBoard([26.7, 19.3, 1.5], 0, 1.5, '#0b0b0f', 'plastic')],
});

export const ELECTRONICS: ModuleDef[] = [
  arduinoUno,
  arduinoNano,
  esp32,
  pico,
  rpi4,
  rpiZero2,
  ...stepSticks,
  l298n,
  tb6612,
  pca9685,
  esc30,
  ...sensors,
  piCamera3,
  hcsr04,
  lipo(2, 2200, [105, 34, 17], 125),
  lipo(3, 2200, [105, 34, 25], 185),
  lipo(2, 5000, [138, 46, 25], 290),
  lipo(3, 5000, [138, 43, 29], 380),
  lm2596,
  ubec6v,
  psu12,
  hc05,
  nrf24,
  oled,
];
