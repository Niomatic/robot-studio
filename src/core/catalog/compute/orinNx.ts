import type { ComputeProfile } from '../../compute';
import type { ModuleDef } from '../../types';
import { builtin } from '../helpers';
import { LINUX, moduleEnvelope, moduleSupply, UNDERSIDE } from './common';

/**
 * NVIDIA Jetson Orin NX 16GB (P3767-0000) and 8GB (P3767-0001) modules, in their standard and Super (MAXN SUPER) modes.
 * Every figure is read from the module data sheet v1.7, checked against v1.5 and v1.0; the camera count and the per-engine
 * split only NVIDIA's product page states, and it is named for them.
 */

const DS = 'NVIDIA Jetson Orin NX Series Modules Data Sheet DS-10712-001 v1.7 (2026-02-20), https://uploadcdn.oneyac.com/upload/document/2026/07/1782981311362_4706.pdf';
const PP = 'NVIDIA Jetson Orin product page, technical specifications, https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-orin/';
const JL = 'NVIDIA Jetson Linux r36.4.4 Developer Guide, Quick Start and Platform Power and Performance, https://docs.nvidia.com/jetson/archives/r36.4.4/DeveloperGuide/';
const JLX = 'NVIDIA Jetson Linux page, https://developer.nvidia.com/embedded/jetson-linux';
const JP62 = 'NVIDIA JetPack 6.2 page, https://developer.nvidia.com/embedded/jetpack-sdk-62';

function nxProfile(gb: 8 | 16): ComputeProfile {
  const big = gb === 16;
  return {
    kind: 'module',
    processor: { name: 'Arm Cortex-A78AE (Armv8.2)', cores: big ? 8 : 6, clock_GHz: 2, source: `${DS}, p.2 and Table 2-4` },
    memory: { size_GB: gb, type: 'LPDDR5', bus_bits: 128, bandwidth_GBps: 102, source: `${DS}, p.2, §2.4–2.5` },
    accelerator: {
      name: `NVIDIA Ampere GPU, 1024 CUDA cores and 32 Tensor Cores, up to 1173 MHz (MAXN SUPER; ${big ? 918 : 765} MHz otherwise); ${big ? '2 × NVDLA' : '1 × NVDLA'} v2`,
      shared: true,
      performance: big
        ? [
            { value: 157, unit: 'TOPS', basis: 'INT8, sparse, MAXN SUPER', source: `${DS}, p.1` },
            { value: 78, unit: 'TOPS', basis: 'INT8, dense, MAXN SUPER', source: `${DS}, p.1` },
            { value: 100, unit: 'TOPS', basis: 'INT8, sparse, without Super', source: `${DS}, p.1` },
            { value: 50, unit: 'TOPS', basis: 'INT8, dense, without Super', source: `${DS}, p.1` },
            { value: 80, unit: 'TOPS', basis: 'INT8, sparse, 2 DLA, MAXN SUPER', source: `${DS}, Table 2-3` },
            { value: 4.8, unit: 'TFLOPS', basis: 'FP16, CUDA cores, MAXN SUPER', source: `${DS}, p.1` },
          ]
        : [
            { value: 117, unit: 'TOPS', basis: 'INT8, sparse, MAXN SUPER', source: `${DS}, p.1` },
            { value: 58, unit: 'TOPS', basis: 'INT8, dense, MAXN SUPER', source: `${DS}, p.1` },
            { value: 70, unit: 'TOPS', basis: 'INT8, sparse, without Super', source: `${DS}, p.1` },
            { value: 35, unit: 'TOPS', basis: 'INT8, dense, without Super', source: `${DS}, p.1` },
            { value: 40, unit: 'TOPS', basis: 'INT8, sparse, 1 DLA, MAXN SUPER', source: `${DS}, Table 2-3` },
            { value: 4.8, unit: 'TFLOPS', basis: 'FP16, CUDA cores, MAXN SUPER', source: `${DS}, p.1` },
          ],
      source: `${DS}, pp.1–2, Tables 2-1 and 2-3`,
    },
    power: {
      modes_W: big ? [10, 15, 25, 40] : [10, 15, 20, 40],
      min_W: 10,
      max_W: 40,
      supply_V: { min: 4.75, max: 20 },
      basis: `The module's modes; 40 W is MAXN SUPER and needs at least 8 V at VDD_IN. VDD_IN takes 4.75–20 V with MODULE_ID pulled high on the carrier.${big ? '' : ' NVIDIA\'s product page gives 25 W for the third mode; the data sheet 20 W.'}`,
      source: `${DS}, p.3 and Table 5-1; ${JL}`,
    },
    os: { name: 'JetPack 7.2.2 (Jetson Linux 39.2.2, Ubuntu 24.04) is the newest; its Super modes came with JetPack 6.2 (Ubuntu 22.04)', source: `${JLX}; ${JP62}` },
    interfaces: [
      { kind: 'csi', count: 4, lanes: 8, detail: 'MIPI CSI-2, D-PHY 2.1: up to 4 cameras (8 through virtual channels — "subject to change", the product page says)', source: `${DS}, p.2, §2.6; ${PP}` },
      { kind: 'can', count: 1, detail: 'CAN (CAN FD), one independent port', source: `${DS}, p.3, §2.11.5` },
      { kind: 'ethernet', count: 1, Gbps: 1, detail: 'Gigabit Ethernet MAC', source: `${DS}, p.2` },
      { kind: 'usb', count: 3, detail: 'USB 3.2 (Gen2 as host)', source: `${DS}, p.3, §2.11.1` },
      { kind: 'usb', count: 3, detail: 'USB 2.0', source: `${DS}, p.3` },
      { kind: 'pcie', count: 4, lanes: 7, detail: 'PCIe up to Gen4: 3 × x1 (or 1 × x2 + 1 × x1) + 1 × x4', source: `${DS}, p.3, §2.11.2` },
      { kind: 'display', count: 1, detail: 'HDMI / DisplayPort 1.4a / eDP 1.4 (shared)', source: `${DS}, p.2, §2.9` },
    ],
    module: { connector: '260-pin SO-DIMM', size_mm: [69.6, 45], source: `${DS}, p.3, §5.5` },
  };
}

function nx(gb: 8 | 16): ModuleDef {
  return builtin({
    id: `controller.nvidia.jetson-orin-nx-${gb}gb`,
    name: `NVIDIA Jetson Orin NX ${gb}GB module`,
    domain: 'electronic',
    category: 'controller',
    subcategory: 'AI computer module',
    manufacturer: 'NVIDIA',
    description: `The Orin NX ${gb}GB system-on-module (${gb === 16 ? 'P3767-0000' : 'P3767-0001'}; distributors list it as ${gb === 16 ? '900-13767-0000-000' : '900-13767-0010-000'}, no NVIDIA document read names that number). It needs a carrier board, which it plugs into with its 260-pin SO-DIMM edge, and a heat sink: VDD_IN takes 4.75–20 V when the carrier pulls MODULE_ID high, and its 40 W MAXN SUPER mode needs at least 8 V. The data sheet states no idle power. Its holes are in Figure 5-1 of the data sheet, which labels none of them: none is placed here. Drawn as its 69.6 × 45 mm envelope, 5.3 mm thick with its components.`,
    tags: ['jetson', 'nvidia', 'ai', 'gpu', 'orin', 'orin nx', 'super', 'module', 'linux', 'robot computer'],
    specs: { board: gb === 16 ? 'P3767-0000' : 'P3767-0001', memory_GB: gb, power_W: '10–40', supply_V: '4.75–20', module_mm: '69.6×45' },
    mass_g: 28,
    // 1.2 mm board, components up to 4.08 mm on top and 1.4 mm underneath (data sheet §5.5).
    geometry: { primitives: moduleEnvelope(69.6, 45, 5.28) },
    pins: moduleSupply('VDD_IN', 4.75, 20),
    ports: [UNDERSIDE],
    programmable: LINUX,
    compute: nxProfile(gb),
  });
}

export const ORIN_NX: ModuleDef[] = [nx(8), nx(16)];
