import type { ComputeInterface, ComputeProfile } from '../../compute';
import type { ModuleDef } from '../../types';
import { builtin, COLOR, pins } from '../helpers';
import { header40, holes, kitEnvelope, kitSupply, LINUX, moduleEnvelope, moduleSupply, UNDERSIDE } from './common';

/**
 * NVIDIA Jetson AGX Orin 32GB and 64GB modules, and the AGX Orin developer kit (which carries the 64GB module today). Every
 * figure is read from the documents named in SRC, each by table or page; where NVIDIA's own documents disagree, both are said.
 */

const DS = 'NVIDIA Jetson AGX Orin Series Data Sheet DS-10662-001 v1.5 (2023-05-24), https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/5380/Jetson_AGX_Orin_Series_Data_Sheet_DS-10662-001_v1.5.pdf';
const TB = 'NVIDIA Jetson AGX Orin Series Technical Brief TB_10749-001 v1.2 (2022-07), https://nvidia.com/content/dam/en-zz/Solutions/gtcf21/jetson-orin/nvidia-jetson-agx-orin-technical-brief.pdf';
const SP = 'NVIDIA Jetson AGX Orin Developer Kit Carrier Board Specification SP-10900-001 v1.1 (2023-06-08), https://cdck-file-uploads-global.s3.dualstack.us-west-2.amazonaws.com/nvidia/original/4X/b/0/e/b0ee896c81ad82fc4759d121710e723ecb459ad7.pdf';
const UG = 'NVIDIA Jetson AGX Orin Developer Kit User Guide, Quick Start (2026-08-13), https://docs.nvidia.com/jetson/agx-orin-devkit/user-guide/latest/quick_start.html';
const JP = 'NVIDIA JetPack page, https://developer.nvidia.com/embedded/jetpack';

const OS = { name: 'JetPack 7 (Jetson Linux r39, Ubuntu 24.04 LTS); 7.2.1 is the newest for this kit, some kits ship with JetPack 5', source: `${UG}; ${JP}` };

const MODULE_INTERFACES: ComputeInterface[] = [
  { kind: 'csi', count: 6, lanes: 16, detail: 'MIPI CSI-2 (D-PHY 2.1 / C-PHY 2.0): up to 6 cameras, 16 through virtual channels', source: `${DS}, Table 1-2 and §5.16` },
  { kind: 'can', count: 2, detail: 'CAN (classic and FD) controllers', source: `${DS}, Table 1-2` },
  { kind: 'ethernet', count: 1, Gbps: 1, detail: 'Gigabit Ethernet (RGMII)', source: `${DS}, Table 1-2` },
  { kind: 'ethernet', count: 1, Gbps: 10, detail: 'MGBE (XFI / SFI), up to 10 Gbit/s', source: `${DS}, Table 1-2` },
  { kind: 'usb', count: 3, detail: 'USB 3.2 Gen2', source: `${DS}, Table 1-2` },
  { kind: 'usb', count: 4, detail: 'USB 2.0', source: `${DS}, Table 1-2` },
  { kind: 'pcie', count: 5, lanes: 22, detail: 'PCIe controllers, 22 shared lanes, up to Gen 4', source: `${DS}, Table 1-2` },
  { kind: 'display', count: 1, detail: 'HDMI 2.1 / DP 1.4a / eDP 1.4 (shared)', source: `${DS}, Table 1-2` },
];

const MODULE_SIZE = { connector: '699-pin board-to-board (Molex Mirror Mezz)', size_mm: [87, 100] as [number, number], source: `${DS}, §7.3; ${TB}` };

function agxProfile(gb: 32 | 64): ComputeProfile {
  const big = gb === 64;
  return {
    kind: 'module',
    processor: { name: 'Arm Cortex-A78AE (Armv8.2)', cores: big ? 12 : 8, clock_GHz: 2.2, source: `${DS}, Table 1-1 (cores); ${TB}, Table 1 (clock)` },
    memory: { size_GB: gb, type: 'LPDDR5', bus_bits: 256, bandwidth_GBps: 204.8, source: `${DS}, Tables 1-1 and 1-2, §4.10` },
    accelerator: {
      name: big ? 'NVIDIA Ampere GPU, 2048 CUDA cores and 64 Tensor Cores, up to 1.3 GHz; 2 × NVDLA 2.0' : 'NVIDIA Ampere GPU, 1792 CUDA cores and 56 Tensor Cores, up to 930 MHz; 2 × NVDLA 2.0',
      shared: true,
      performance: big
        ? [
            { value: 275, unit: 'TOPS', basis: 'INT8, GPU + DLA (the sum of the data sheet\'s sparse figures)', source: `${TB}, Table 1` },
            { value: 170, unit: 'TOPS', basis: 'INT8, sparse, GPU Tensor Cores', source: `${DS}, Table 1-1` },
            { value: 105, unit: 'TOPS', basis: 'INT8, sparse, 2 DLA', source: `${DS}, Table 1-1` },
            { value: 85, unit: 'TFLOPS', basis: 'FP16, sparse, GPU Tensor Cores', source: `${DS}, Table 1-1` },
            { value: 5.32, unit: 'TFLOPS', basis: 'FP32, GPU CUDA cores', source: `${DS}, Table 1-1` },
          ]
        : [
            { value: 200, unit: 'TOPS', basis: 'INT8, GPU + DLA (the sum of the data sheet\'s sparse figures)', source: `${TB}, Table 1` },
            { value: 108, unit: 'TOPS', basis: 'INT8, sparse, GPU Tensor Cores', source: `${DS}, Table 1-1` },
            { value: 92, unit: 'TOPS', basis: 'INT8, sparse, 2 DLA (Table 1-2 of the same data sheet says 98)', source: `${DS}, Table 1-1` },
            { value: 54, unit: 'TFLOPS', basis: 'FP16, sparse, GPU Tensor Cores', source: `${DS}, Table 1-1` },
            { value: 3.365, unit: 'TFLOPS', basis: 'FP32, GPU CUDA cores', source: `${DS}, Table 1-1` },
          ],
      source: `${DS}, Table 1-1; ${TB}, Table 1`,
    },
    power: {
      modes_W: big ? [15, 30, 50, 60] : [15, 30, 40],
      min_W: 15,
      max_W: big ? 60 : 40,
      supply_V: { min: 7, max: 20 },
      basis: big ? 'The module\'s power modes; 60 W is MAXN. Fed at SYS_VIN_HV, 7–20 V (12 V typical).' : 'The module\'s power modes. Fed at SYS_VIN_HV, 7–20 V (12 V typical).',
      source: `${DS}, Table 1-1 (modes), Table 7-2 (SYS_VIN_HV)`,
    },
    os: OS,
    interfaces: MODULE_INTERFACES,
    module: MODULE_SIZE,
  };
}

function agxModule(gb: 32 | 64, pn: string): ModuleDef {
  return builtin({
    id: `controller.nvidia.jetson-agx-orin-${gb}gb`,
    name: `NVIDIA Jetson AGX Orin ${gb}GB module`,
    domain: 'electronic',
    category: 'controller',
    subcategory: 'AI computer module',
    manufacturer: 'NVIDIA',
    description: `The AGX Orin ${gb}GB system-on-module (${pn}): it needs a carrier board, which it plugs into with its 699-pin connector underneath, and a heat sink on its thermal plate. Its supply input SYS_VIN_HV takes 7–20 V; the module also has a 5 V input (SYS_VIN_MV, 4.75–5.25 V), not modelled here. Drawn as its 87 × 100 × 16 mm envelope with its four Ø3.5 mm holes. The data sheet states no idle power and no CPU clock (the clock is the technical brief's).`,
    tags: ['jetson', 'nvidia', 'ai', 'gpu', 'orin', 'agx', 'module', 'linux', 'robot computer'],
    specs: { mpn: pn, memory_GB: gb, power_W: gb === 64 ? '15–60' : '15–40', supply_V: '7–20', module_mm: '87×100×16' },
    mass_g: 306,
    geometry: { primitives: moduleEnvelope(87, 100, 16) },
    pins: moduleSupply('VIN', 7, 20),
    ports: [UNDERSIDE, ...holes([79, 92], 3.5, 0, 'Ø3.5 mm, 4 mm in from the edges (data sheet §7.3)')],
    programmable: LINUX,
    compute: agxProfile(gb),
  });
}

/** J30 of the kit, pin 1 … 40 (SP-10900-001 §3.3, Table 3-4): every signal at 3.3 V; the 5 V pins give 1 A in all. */
const J30 = header40([
  '3V3', '5V', ['I2C5_DAT', ['I2C_SDA']], '5V', ['I2C5_CLK', ['I2C_SCL']], 'GND', 'MCLK05', ['UART1_TX', ['UART_TX']], 'GND', ['UART1_RX', ['UART_RX']],
  'UART1_RTS', ['I2S2_CLK', ['I2S']], ['PWM01', ['PWM']], 'GND', ['GPIO27', ['PWM']], 'GPIO08', '3V3', ['GPIO35', ['PWM']], ['SPI1_MOSI', ['SPI_MOSI']], 'GND',
  ['SPI1_MISO', ['SPI_MISO']], 'GPIO17', ['SPI1_SCK', ['SPI_SCK']], ['SPI1_CS0', ['SPI_CE0']], 'GND', ['SPI1_CS1', ['SPI_CE1']], ['I2C2_DAT', ['I2C_SDA']], ['I2C2_CLK', ['I2C_SCL']], ['CAN0_DIN', ['CAN0']], 'GND',
  ['CAN0_DOUT', ['CAN0']], 'GPIO09', ['CAN1_DOUT', ['CAN1']], 'GND', ['I2S_FS', ['I2S']], 'UART1_CTS', ['CAN1_DIN', ['CAN1']], ['I2S_SDIN', ['I2S']], 'GND', ['I2S_SDOUT', ['I2S']],
]);

const kitProfile: ComputeProfile = {
  ...agxProfile(64),
  kind: 'developer-kit',
  power: {
    ...agxProfile(64).power,
    basis: 'The module\'s power modes (60 W is MAXN); the carrier and what is plugged into it draw more. The kit takes 7–20 V at its DC jack, or power on either USB-C (a 19 V adapter comes with it); its input VCC_SRC takes 5 A at most.',
    source: `${DS}, Table 1-1 (modes); ${SP}, §1.2 and Table 6-2 (input)`,
  },
  interfaces: [
    { kind: 'csi', count: 6, lanes: 16, detail: '120-pin camera connector J509: 16 lanes, 6 cameras on 2 lanes or 4 on 4', source: `${SP}, §1.2` },
    { kind: 'can', count: 2, detail: 'on the 40-pin header (pins 29/31, 33/37), logic level: a transceiver is needed', source: `${SP}, §3.3, Table 3-4` },
    { kind: 'ethernet', count: 1, Gbps: 10, detail: 'RJ45, up to 10GBASE-T', source: `${SP}, §1.2` },
    { kind: 'usb', count: 2, detail: 'USB-C, USB 3.2 Gen2 (also power in)', source: `${SP}, §1.2` },
    { kind: 'usb', count: 4, detail: 'USB-A: 2 × Gen2, 2 × Gen1', source: `${SP}, §2.1 (the user guide differs on which pair is Gen2)` },
    { kind: 'usb', count: 1, detail: 'micro-B, debug', source: `${SP}, §1.2` },
    { kind: 'm2', count: 1, lanes: 4, detail: 'M.2 Key M 2280, PCIe ×4 Gen4 (NVMe)', source: `${SP}, §1.2` },
    { kind: 'm2', count: 1, lanes: 1, detail: 'M.2 Key E, PCIe ×1, USB 2.0, UART, I2S', source: `${SP}, §1.2` },
    { kind: 'pcie', count: 1, lanes: 8, detail: 'PCIe ×16 slot, the lower ×8 used, Gen4', source: `${SP}, §1.2` },
    { kind: 'display', count: 1, detail: 'DisplayPort 1.4a (MST)', source: `${SP}, §1.2` },
  ],
};

const agxKit = builtin({
  id: 'controller.nvidia.jetson-agx-orin-devkit',
  name: 'NVIDIA Jetson AGX Orin Developer Kit',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'AI computer',
  manufacturer: 'NVIDIA',
  description: 'The AGX Orin developer kit (945-13730-0050-000 and its regional numbers): the 64GB module on the P3737 carrier, with heat sink and fan, ready to power — 7–20 V at its DC jack (5.5 / 2.5 mm, centre positive) or a 19 V USB-C adapter. Its 40-pin header J30 is 3.3 V; its 5 V pins give 1 A in all; CAN0 and CAN1 are on it at logic level and need a transceiver. Drawn as its 110 × 110 × 71.65 mm envelope: where its mounting holes and its header are is not dimensioned in the carrier specification, so neither is placed here.',
  tags: ['jetson', 'nvidia', 'ai', 'gpu', 'orin', 'agx', 'developer kit', 'linux', 'ros', 'robot computer'],
  specs: { mpn: '945-13730-0050-000', module: 'Jetson AGX Orin 64GB', memory_GB: 64, power_W: '15–60 (module)', supply_V: '7–20', size_mm: '110×110×71.65' },
  mass_g: 872.5,
  geometry: { primitives: kitEnvelope({ w: 110, d: 110, h: 71.65, board: [105, 105], sink: [100, 87], color: COLOR.pcbBlack }) },
  pins: pins(kitSupply('DC_IN', 7, 20), J30),
  ports: [UNDERSIDE],
  programmable: LINUX,
  compute: kitProfile,
});

export const AGX_ORIN: ModuleDef[] = [agxModule(32, '900-13701-0040-000'), agxModule(64, '900-13701-0050-000'), agxKit];
