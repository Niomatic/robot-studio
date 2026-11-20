import type { ComputeInterface, ComputeProfile } from '../../compute';
import type { ModuleDef } from '../../types';
import { builtin, COLOR, pins } from '../helpers';
import { kitEnvelope, kitSupply, LINUX, moduleEnvelope, UNDERSIDE } from './common';

/**
 * NVIDIA Jetson T5000 and T4000 modules and the Jetson AGX Thor developer kit (which carries the T5000). The full module data
 * sheet (DS-11945-001) could not be read: what is here is NVIDIA's three-page module data sheet, its technical brief, the
 * kit's data sheet and user guide, and the Jetson Linux guide, each named. The module's input voltage, mass and height, and
 * the kit's mass, mounting holes and header pinouts, are stated in none of them and are left out. T3000 and T2000 are only
 * announced (for the first quarter of 2027) and are not here.
 */

const A = 'NVIDIA Jetson Thor Module data sheet, doc 4767587 (2026-01), https://dam-cdn.nvd.orangelogic.com/AssetLink/x20v2h2y15uh0ne54rpb73xh4x7s0m1s.pdf';
const B = 'NVIDIA Jetson Thor Series Technical Brief TB-12572-001 v1.0 (2025-08-29), https://dam-cdn.nvd.orangelogic.com/AssetLink/v686u306w26ftuk863xjeimilimtx55e.pdf';
const C = 'NVIDIA Jetson AGX Thor Developer Kit data sheet, doc 3950075 (2025-06), https://openzeka.com/wp-content/uploads/2025/07/robotics-and-edge-ai-datasheet-jetson-thor-developer-kit.pdf';
const E = 'NVIDIA Jetson AGX Thor Developer Kit User Guide, Hardware Layout, https://docs.nvidia.com/jetson/agx-thor-devkit/user-guide/latest/hardware_layout.html';
const F = 'NVIDIA Jetson AGX Thor Developer Kit User Guide, Quick Start, https://docs.nvidia.com/jetson/agx-thor-devkit/user-guide/latest/quick_start.html';
const G = 'NVIDIA Jetson Linux r39.2.1 Developer Guide, Jetson Thor power modes, https://docs.nvidia.com/jetson/archives/r39.2.1/DeveloperGuide/SD/PlatformPowerAndPerformance/JetsonThor.html';
const JP = 'NVIDIA JetPack page, https://developer.nvidia.com/embedded/jetpack';

const OS = { name: 'JetPack 7.2.1 (Jetson Linux r39.2.1, Ubuntu 24.04 LTS)', source: `${F}; ${JP}` };

function moduleInterfaces(t5000: boolean): ComputeInterface[] {
  return [
    { kind: 'csi', count: 6, lanes: 16, detail: 'MIPI CSI-2 (D-PHY 2.1 / C-PHY 2.1): up to 6 cameras, 32 through virtual channels; up to 20 more over Ethernet through a Holoscan Sensor Bridge', source: `${A}, p.2` },
    ...(t5000 ? [{ kind: 'can' as const, count: 4, detail: 'CAN controllers', source: `${A}, p.3` }] : []),
    { kind: 'ethernet', count: t5000 ? 4 : 3, Gbps: 25, detail: '25GbE', source: `${A}, p.3` },
    { kind: 'usb', count: 3, detail: 'USB 3.2', source: `${A}, p.3` },
    { kind: 'usb', count: 4, detail: 'USB 2.0', source: `${A}, p.3` },
    { kind: 'pcie', count: 5, detail: 'PCIe Gen5 controllers: C1 ×1, C2 ×1, C3 ×2, C4 ×8, C5 ×4 (the module data sheet says up to 8 lanes, the technical brief 12)', source: `${A}, p.3; ${B}, p.24` },
    { kind: 'display', count: 4, detail: 'HDMI 2.1 / DisplayPort 1.4a (shared)', source: `${A}, p.3` },
  ];
}

function thorProfile(t5000: boolean): ComputeProfile {
  return {
    kind: 'module',
    processor: { name: 'Arm Neoverse-V3AE', cores: t5000 ? 14 : 12, clock_GHz: 2.6, source: `${A}, p.2` },
    memory: { size_GB: t5000 ? 128 : 64, type: 'LPDDR5X', bus_bits: 256, bandwidth_GBps: 273, source: `${A}, p.2` },
    accelerator: {
      name: t5000 ? 'NVIDIA Blackwell GPU, 2560 cores, 96 fifth-generation Tensor Cores, up to 1.57 GHz' : 'NVIDIA Blackwell GPU, 1536 cores, 64 fifth-generation Tensor Cores, up to 1.53 GHz',
      shared: true,
      performance: t5000
        ? [
            { value: 2070, unit: 'TFLOPS', basis: 'FP4, sparse', source: `${B}, p.15, Table 2` },
            { value: 1035, unit: 'TFLOPS', basis: 'FP4, dense', source: `${B}, p.15, Table 2` },
            { value: 1035, unit: 'TFLOPS', basis: 'FP8, sparse', source: `${B}, p.15, Table 2` },
            { value: 517, unit: 'TFLOPS', basis: 'FP8, dense', source: `${B}, p.15, Table 2` },
            { value: 517, unit: 'TOPS', basis: 'INT8, dense', source: `${B}, p.15, Table 2` },
            { value: 258, unit: 'TFLOPS', basis: 'FP16, dense', source: `${B}, p.15, Table 2` },
          ]
        : [{ value: 1200, unit: 'TFLOPS', basis: 'FP4, sparse', source: `${A}, p.2` }],
      source: `${A}, p.2; ${B}, Table 1`,
    },
    power: t5000
      ? { modes_W: [70, 90, 120, 130], min_W: 40, max_W: 130, basis: 'The module\'s power range; its modes are 70 W, 90 W, 120 W (the default) and MAXN. Its input voltage is in the full data sheet, which could not be read: not stated here.', source: `${A}, p.3; ${G}` }
      : { modes_W: [70], min_W: 40, max_W: 70, basis: 'The module\'s power range; its modes are 70 W (the default) and MAXN. Its input voltage is in the full data sheet, which could not be read: not stated here.', source: `${A}, p.3; ${G}` },
    os: OS,
    interfaces: moduleInterfaces(t5000),
    module: { connector: '699-pin board-to-board', size_mm: [87, 100], source: `${A}, p.3` },
  };
}

function thorModule(t5000: boolean): ModuleDef {
  const name = t5000 ? 'T5000' : 'T4000';
  return builtin({
    id: `controller.nvidia.jetson-${name.toLowerCase()}`,
    name: `NVIDIA Jetson ${name} module`,
    domain: 'electronic',
    category: 'controller',
    subcategory: 'AI computer module',
    manufacturer: 'NVIDIA',
    description: `The Jetson ${name} system-on-module (${t5000 ? '900-13834-0080-001' : '900-13834-0000-001'}), Thor generation: it needs a carrier board, which it plugs into with its 699-pin connector, and a heat sink on its thermal plate with heat pipe. Its supply input is SYS_VIN_HV (it also has SYS_VIN_MV and SYS_VIN_SV); the voltage it takes is in the full data sheet DS-11945-001, which could not be read, so its supply pin states no range. Its mass and height are not stated in what could be read: it is drawn as 87 × 100 mm, 16 mm high, an envelope only.${t5000 ? '' : ' Its data sheet lists no CAN, and calls its low-speed I/O preliminary.'}`,
    tags: ['jetson', 'nvidia', 'ai', 'gpu', 'thor', 'blackwell', 'module', 'linux', 'humanoid', 'robot computer'],
    specs: { mpn: t5000 ? '900-13834-0080-001' : '900-13834-0000-001', memory_GB: t5000 ? 128 : 64, power_W: t5000 ? '40–130' : '40–70', module_mm: '87×100' },
    geometry: { primitives: moduleEnvelope(87, 100, 16) },
    pins: pins([{ name: 'VIN', kind: 'power_in', side: 'left' }, { name: 'GND', kind: 'ground', side: 'left' }]),
    ports: [UNDERSIDE],
    programmable: LINUX,
    compute: thorProfile(t5000),
  });
}

const thorKitProfile: ComputeProfile = {
  ...thorProfile(true),
  kind: 'developer-kit',
  power: {
    modes_W: [70, 90, 120, 130],
    min_W: 40,
    max_W: 168,
    supply_V: { min: 9, max: 28 },
    basis: 'The kit enforces a 168 W limit; its T5000 module draws 40–130 W. It takes 9–28 V at its Micro-Fit input (up to 8 A), or 140 W through either USB-C (PD sink); the adapter that comes with it gives 140 W (28 V × 5 A).',
    source: `${E}; ${G}`,
  },
  interfaces: [
    { kind: 'can', count: 2, detail: '13-pin CAN header', source: `${C}, p.3` },
    { kind: 'ethernet', count: 1, Gbps: 5, detail: 'RJ45, 5GbE', source: E },
    { kind: 'ethernet', count: 4, Gbps: 25, detail: 'QSFP28: 4 × 25GbE (cameras through a Holoscan Sensor Bridge)', source: `${C}, p.3; ${E}` },
    { kind: 'usb', count: 2, detail: 'USB-A, USB 3.2 Gen 2', source: E },
    { kind: 'usb', count: 2, detail: 'USB-C, USB 3.2 Gen 1 (also power in)', source: E },
    { kind: 'usb', count: 1, detail: 'USB-C, debug, behind the lid', source: E },
    { kind: 'm2', count: 1, lanes: 4, detail: 'M.2 Key M, PCIe ×4 Gen5, a 1 TB NVMe fitted', source: `${C}, p.3` },
    { kind: 'm2', count: 1, lanes: 1, detail: 'M.2 Key E, PCIe ×1 Gen5, a Wi-Fi / Bluetooth module fitted', source: `${C}, p.1` },
    { kind: 'display', count: 2, detail: 'HDMI 2.0b and DisplayPort 1.4a', source: `${C}, p.3` },
  ],
};

const thorKit = builtin({
  id: 'controller.nvidia.jetson-agx-thor-devkit',
  name: 'NVIDIA Jetson AGX Thor Developer Kit',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'AI computer',
  manufacturer: 'NVIDIA',
  description: 'The AGX Thor developer kit (945-14070-0080-000 and its regional numbers): the Jetson T5000 module on NVIDIA\'s reference carrier, with heat sink and fan, ready to power — 9–28 V at its Micro-Fit input, or 140 W through USB-C with the adapter that comes with it. It has no CSI camera connector: cameras come over Ethernet through a Holoscan Sensor Bridge on its QSFP28 port, or over USB. It has two CAN headers and no 40-pin header. Its mass, mounting holes and the pinouts of its headers are not stated in what NVIDIA publishes openly: none is placed here. Drawn as its 243.19 × 112.40 × 56.88 mm envelope.',
  tags: ['jetson', 'nvidia', 'ai', 'gpu', 'thor', 'blackwell', 'developer kit', 'linux', 'ros', 'humanoid', 'robot computer'],
  specs: { mpn: '945-14070-0080-000', module: 'Jetson T5000', memory_GB: 128, power_W: '40–130 (module), 168 (kit limit)', supply_V: '9–28', size_mm: '243.19×112.40×56.88' },
  geometry: { primitives: kitEnvelope({ w: 243.19, d: 112.4, h: 56.88, board: [238, 107], sink: [140, 100], color: COLOR.pcbBlack }) },
  pins: pins(kitSupply('DC_IN', 9, 28)),
  ports: [UNDERSIDE],
  programmable: LINUX,
  compute: thorKitProfile,
});

export const THOR: ModuleDef[] = [thorModule(false), thorModule(true), thorKit];
