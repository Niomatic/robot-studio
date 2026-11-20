import type { ComputeProfile } from '../../compute';
import type { ModuleDef } from '../../types';
import { builtin, COLOR, pin, pins } from '../helpers';
import { header40, kitEnvelope, kitSupply, LINUX, UNDERSIDE } from './common';

/**
 * NVIDIA Jetson Orin Nano Super Developer Kit: the Orin Nano 8GB module (P3767-0005, with an SD card slot) on the P3768
 * carrier, in its "Super" modes (MAXN SUPER, from JetPack 6.2). Every figure is read from the module's data sheet, the carrier
 * specification and the Jetson Linux guide, each named by page or table.
 */

const DS = 'NVIDIA Jetson Orin Nano Series Modules Data Sheet DS-11105-001 v1.5 (2024-12), https://www.esys.ir/images/img_Item/3029/Files/Jetson-Orin-Nano-Series-Modules-Datasheet_DS-11105-001_v1.5.pdf';
const SP = 'NVIDIA Jetson Orin Nano Developer Kit Carrier Board Specification SP-11324-001 v1.3 (2024-12), https://esys.ir/images/img_Item/3029/Files/Jetson-Orin-Nano-DevKit-Carrier-Board-Specification_SP-11324-001_v1.3.pdf';
const JL = 'NVIDIA Jetson Linux r36.4.4 Developer Guide, Supported Modes and Power Efficiency, https://docs.nvidia.com/jetson/archives/r36.4.4/DeveloperGuide/SD/PlatformPowerAndPerformance/JetsonOrinNanoSeriesJetsonOrinNxSeriesAndJetsonAgxOrinSeries.html';
const UG = 'NVIDIA Jetson Orin Nano Developer Kit User Guide, Quick Start, https://docs.nvidia.com/jetson/orin-nano-devkit/user-guide/quick_start.html';
const JP = 'NVIDIA JetPack page, https://developer.nvidia.com/embedded/jetpack';

/** J12, pin 1 … 40 (SP Table 3-3): every signal at 3.3 V; its 3.3 V and 5 V pins give 1 A each. No CAN on it. */
const J12 = header40([
  '3V3', '5V', ['I2C1_SDA', ['I2C_SDA']], '5V', ['I2C1_SCL', ['I2C_SCL']], 'GND', 'GPIO09', ['UART1_TXD', ['UART_TX']], 'GND', ['UART1_RXD', ['UART_RX']],
  'UART1_RTS', ['I2S0_SCLK', ['I2S']], ['SPI1_SCK', ['SPI_SCK']], 'GND', 'GPIO12', ['SPI1_CS1', ['SPI_CE1']], '3V3', ['SPI1_CS0', ['SPI_CE0']], ['SPI0_MOSI', ['SPI_MOSI']], 'GND',
  ['SPI0_MISO', ['SPI_MISO']], ['SPI1_MISO', ['SPI_MISO']], ['SPI0_SCK', ['SPI_SCK']], ['SPI0_CS0', ['SPI_CE0']], 'GND', ['SPI0_CS1', ['SPI_CE1']], ['I2C0_SDA', ['I2C_SDA']], ['I2C0_SCL', ['I2C_SCL']], 'GPIO01', 'GND',
  'GPIO11', ['GPIO07', ['PWM']], ['GPIO13', ['PWM']], 'GND', ['I2S0_FS', ['I2S']], 'UART1_CTS', ['SPI1_MOSI', ['SPI_MOSI']], ['I2S0_DIN', ['I2S']], 'GND', ['I2S0_DOUT', ['I2S']],
]);
/** The footprint J17 for an optional 4-pin CAN header (SP §3): CAN_TX and CAN_RX at 3.3 V, not fitted, and with no transceiver. */
const J17 = [pin.out('CAN_TX', { functions: ['CAN'], side: 'right' }), pin.in('CAN_RX', { functions: ['CAN'], side: 'right' })];

const profile: ComputeProfile = {
  kind: 'developer-kit',
  processor: { name: 'Arm Cortex-A78AE', cores: 6, clock_GHz: 1.7, source: `${DS}, Table 2-2 (1.7 GHz in MAXN SUPER, 1.5 GHz otherwise)` },
  memory: { size_GB: 8, type: 'LPDDR5', bus_bits: 128, bandwidth_GBps: 102, source: `${DS}, p.2 (102 GB/s in MAXN SUPER, 68 GB/s otherwise)` },
  accelerator: {
    name: 'NVIDIA Ampere GPU, 1024 CUDA cores and 32 Tensor Cores, up to 1020 MHz (MAXN SUPER); no DLA',
    shared: true,
    performance: [
      { value: 67, unit: 'TOPS', basis: 'INT8, sparse, MAXN SUPER', source: `${DS}, p.1` },
      { value: 33, unit: 'TOPS', basis: 'INT8, dense, MAXN SUPER', source: `${DS}, p.1` },
      { value: 40, unit: 'TOPS', basis: 'INT8, sparse, without Super', source: `${DS}, p.1` },
      { value: 20, unit: 'TOPS', basis: 'INT8, dense, without Super', source: `${DS}, p.1` },
      { value: 4.16, unit: 'TFLOPS', basis: 'FP16, CUDA cores, MAXN SUPER', source: `${DS}, p.1` },
      { value: 2.08, unit: 'TFLOPS', basis: 'FP32, CUDA cores, MAXN SUPER', source: `${DS}, p.1` },
    ],
    source: `${DS}, p.1 and Table 2-1; ${JL} (no DLA in any Orin Nano mode)`,
  },
  power: {
    modes_W: [7, 15, 25],
    min_W: 7,
    max_W: 25,
    supply_V: { min: 9, max: 20 },
    basis: 'The module\'s modes, 7, 15 and 25 W; the data sheet counts MAXN SUPER as the 25 W mode, Jetson Linux lists it apart with no power budget. The carrier and USB devices draw more. Its DC jack takes 9–20 V (a 19 V supply comes with it) and 3.5 A at most.',
    source: `${DS}, p.3; ${JL}; ${SP}, pp.3, 26–27`,
  },
  os: { name: 'JetPack 7.2.1 (Jetson Linux r39.2.1, Ubuntu 24.04 LTS) is the newest for it; its Super modes came with JetPack 6.2', source: `${UG}; ${JP}` },
  interfaces: [
    { kind: 'csi', count: 2, detail: '22-pin 0.5 mm camera connector: CAM0 2 lanes, CAM1 2 or 4 lanes', source: `${SP}, p.3; NVIDIA Jetson Orin Nano Developer Kit User Guide, Hardware Layout, https://developer.nvidia.com/embedded/learn/jetson-orin-nano-devkit-user-guide/hardware_spec.html` },
    { kind: 'can', count: 1, detail: 'footprint J17 for an optional 4-pin header, CAN_TX / CAN_RX at 3.3 V: not fitted, a transceiver is needed', source: `${SP}, §3` },
    { kind: 'ethernet', count: 1, Gbps: 1, detail: 'RJ45, Gigabit', source: `${SP}, p.3` },
    { kind: 'usb', count: 4, detail: 'USB-A, USB 3.2 Gen2, host', source: `${SP}, p.3` },
    { kind: 'usb', count: 1, detail: 'USB-C: host, device, recovery', source: `${SP}, p.3` },
    { kind: 'm2', count: 1, lanes: 4, detail: 'M.2 Key M 2280, PCIe 3.0 ×4', source: `${SP}, p.3` },
    { kind: 'm2', count: 1, lanes: 2, detail: 'M.2 Key M 2230, PCIe 3.0 ×2', source: `${SP}, p.3` },
    { kind: 'm2', count: 1, lanes: 1, detail: 'M.2 Key E 2230, PCIe ×1, a wireless module fitted', source: `${SP}, p.3` },
    { kind: 'display', count: 1, detail: 'DisplayPort 1.2 (+MST)', source: `${SP}, p.3` },
  ],
  module: { connector: '260-pin SO-DIMM (Orin Nano 8GB, P3767-0005)', size_mm: [69.6, 45], source: `${DS}, p.3` },
};

const orinNanoSuper = builtin({
  id: 'controller.nvidia.jetson-orin-nano-super-devkit',
  name: 'NVIDIA Jetson Orin Nano Super Developer Kit',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'AI computer',
  manufacturer: 'NVIDIA',
  description: 'The Orin Nano developer kit (P3766: the Orin Nano 8GB module P3767-0005 on the P3768 carrier, with heat sink and fan) in its Super modes: 67 TOPS (INT8, sparse) in MAXN SUPER. Ready to power — 9–20 V at its DC jack (5.5 / 2.5 mm, centre positive, 3.5 A at most; a 19 V supply comes with it). Two 22-pin camera connectors, the 40-pin header J12 at 3.3 V (no CAN on it), and a footprint J17 for a CAN header that is not fitted. Distributors list it as 945-13766-0000-000; no NVIDIA document read names that number. The carrier specification does not dimension its mounting holes or where its header is: none is placed here. Drawn as its 103 × 90.5 × 34.77 mm envelope.',
  tags: ['jetson', 'nvidia', 'ai', 'gpu', 'orin', 'orin nano', 'super', 'developer kit', 'linux', 'ros', 'camera', 'robot computer'],
  specs: { board: 'P3766 (P3767-0005 on P3768)', memory_GB: 8, power_W: '7–25', supply_V: '9–20', size_mm: '103×90.5×34.77' },
  mass_g: 175,
  geometry: { primitives: kitEnvelope({ w: 103, d: 90.5, h: 34.77, board: [100, 79], sink: [69.6, 45], color: COLOR.pcbBlack }) },
  pins: pins(kitSupply('DC_IN', 9, 20), J12, J17),
  ports: [UNDERSIDE],
  programmable: LINUX,
  compute: profile,
});

export const ORIN_NANO: ModuleDef[] = [orinNanoSuper];
