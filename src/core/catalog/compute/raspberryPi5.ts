import type { ComputeProfile } from '../../compute';
import type { MechPort, ModuleDef, PinDef } from '../../types';
import { box, boardGeometry, builtin, COLOR, pins } from '../helpers';
import { header40, LINUX } from './common';

/**
 * Raspberry Pi 5 (8 GB) and the AI HAT+ family that goes on it. Every figure is read from Raspberry Pi's product briefs,
 * drawings and documentation, and for the accelerator chips' typical draw from Hailo's product briefs, each named in SRC.
 */

const PB5 = 'Raspberry Pi 5 Product Brief RP-008348-DS-10 (2026-11), https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008348-DS-10-raspberry-pi-5-product-brief.pdf';
const MD5 = 'Drawing: Raspberry Pi 5, RP-008347-DS-1, https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008347-DS-1-raspberry-pi-5-mechanical-drawing.pdf';
const DOC = 'Raspberry Pi documentation, Raspberry Pi hardware (Typical power requirements; 40-pin GPIO header), https://www.raspberrypi.com/documentation/computers/raspberry-pi.html';
const OSDOC = 'Raspberry Pi documentation, Raspberry Pi OS, https://www.raspberrypi.com/documentation/computers/os.html';
const PCIE = 'Raspberry Pi Connector for PCIe RP-008298-DS-1 release 1.1 (2024-01-15), https://pip-assets.raspberrypi.com/categories/892-raspberry-pi-5/documents/RP-008298-DS-1-pcie-connector-standard.pdf';
const AIH = 'Raspberry Pi AI HAT+ product brief RP-008133-DS-1 (2024-10), https://pip-assets.raspberrypi.com/categories/1081-raspberry-pi-ai-hat/documents/RP-008133-DS-1-raspberry-pi-ai-hat-plus-product-brief.pdf';
const AIH2 = 'Raspberry Pi AI HAT+ 2 product brief RP-009655-MM-6 (2026-07), https://pip-assets.raspberrypi.com/categories/1319-raspberry-pi-ai-hat-2/documents/RP-009655-MM-6-raspberry-pi-ai-hat-plus-2-product-brief.pdf';
const AIDOC = 'Raspberry Pi documentation, AI HAT+, https://www.raspberrypi.com/documentation/accessories/ai-hat-plus.html';

/** The standard 40-pin layout (DOC: "for Raspberry Pi B+ and later"), pin 1 … 40; every signal 3.3 V, not 5 V tolerant. */
const HEADER = header40([
  '3V3', '5V', ['GPIO2', ['I2C_SDA']], '5V', ['GPIO3', ['I2C_SCL']], 'GND', ['GPIO4', ['GPCLK0']], ['GPIO14', ['UART_TX']], 'GND', ['GPIO15', ['UART_RX']],
  'GPIO17', ['GPIO18', ['PCM_CLK']], 'GPIO27', 'GND', 'GPIO22', 'GPIO23', '3V3', 'GPIO24', ['GPIO10', ['SPI_MOSI']], 'GND',
  ['GPIO9', ['SPI_MISO']], 'GPIO25', ['GPIO11', ['SPI_SCK']], ['GPIO8', ['SPI_CE0']], 'GND', ['GPIO7', ['SPI_CE1']], 'ID_SD', 'ID_SC', 'GPIO5', 'GND',
  'GPIO6', ['GPIO12', ['PWM']], ['GPIO13', ['PWM']], 'GND', ['GPIO19', ['PCM_FS']], 'GPIO16', 'GPIO26', ['GPIO20', ['PCM_DIN']], 'GND', ['GPIO21', ['PCM_DOUT']],
], {
  fedFrom5V: true,
  // The drawing places the header's middle 32.5 mm from the left edge; its rows lie along the top edge as on every Pi since the B+.
  pos: { pin1: [-42.5 + 8.37, 51.23 - 28], along: [2.54, 0], across: [0, 2.54] },
});
const gpio = (name: string) => (/^GPIO(\d+)$/.exec(name)?.[1] ?? (name === 'ID_SD' ? '0' : name === 'ID_SC' ? '1' : undefined));
const pi5Pins: PinDef[] = pins([{ name: 'USB_C', kind: 'power_in', side: 'left' }], HEADER.map((p) => (gpio(p.name) ? { ...p, gpio: gpio(p.name) } : p)));

/** Ø2.7 mm, 3.5 mm in from the left and top edges, on 58 × 49 mm (MD5). */
const PI_HOLES: MechPort[] = [[-39, -24.5], [19, -24.5], [19, 24.5], [-39, 24.5]].map(([x, y], i) => ({ id: `hole${i + 1}`, kind: 'hole', position: [x, y, 0], axis: [0, 0, -1], diameter: 2.7 }));

const pi5Profile: ComputeProfile = {
  kind: 'board',
  processor: { name: 'Arm Cortex-A76 (Broadcom BCM2712)', cores: 4, clock_GHz: 2.4, source: `${PB5}, p.2` },
  memory: { size_GB: 8, type: 'LPDDR4X-4267', source: `${PB5}, p.2` },
  power: {
    max_W: 25,
    typical_W: 4,
    basis: 'Its USB-C input takes 5 V, 5 A with Power Delivery; 1.6 A of it may go to USB devices. A bare board typically draws 800 mA at 5 V while running; Raspberry Pi states no idle or peak draw of the board itself.',
    source: `${PB5}, p.2; ${DOC}, Typical power requirements`,
  },
  os: { name: 'Raspberry Pi OS (64-bit), based on Debian Trixie', source: OSDOC },
  interfaces: [
    { kind: 'csi', count: 2, lanes: 8, detail: '22-pin MIPI connector, 4 lanes: a camera or a display each', source: `${PB5}, pp.1–2` },
    { kind: 'pcie', count: 1, lanes: 1, detail: 'PCIe 2.0 ×1 on a 16-pin 0.5 mm FFC connector (Gen 3 works, not officially supported)', source: `${PB5}, p.2; ${PCIE}, pp.5–6` },
    { kind: 'usb', count: 2, detail: 'USB 3.0, 5 Gbit/s at once', source: `${PB5}, p.2` },
    { kind: 'usb', count: 2, detail: 'USB 2.0', source: `${PB5}, p.2` },
    { kind: 'ethernet', count: 1, Gbps: 1, detail: 'Gigabit Ethernet (PoE+ with a PoE+ HAT)', source: `${PB5}, p.2` },
  ],
};

const pi5 = builtin({
  id: 'controller.raspberry-pi-5-8gb',
  name: 'Raspberry Pi 5 (8 GB)',
  domain: 'electronic',
  category: 'controller',
  subcategory: 'Single-board computer',
  manufacturer: 'Raspberry Pi',
  description: 'Quad-core Cortex-A76 Linux computer, 2.4 GHz, 8 GB (it is also made with 1, 2, 4 and 16 GB), with two 22-pin MIPI connectors for cameras or displays, a PCIe ×1 connector, Wi-Fi and Bluetooth, and the standard 40-pin header: 3.3 V, not 5 V tolerant. Powered with 5 V, 5 A through USB-C (the 27 W supply is the one Raspberry Pi recommends; with a 3 A supply USB devices get 600 mA), or through the header\'s 5 V pins. An AI HAT+ goes on it. No CAN. Corner radius, board thickness and mass are not stated in its brief or drawing; it is drawn as its 85 × 56 mm board with its header, holes and pins — its USB and Ethernet stacks are left out.',
  tags: ['raspberry pi', 'pi 5', 'sbc', 'linux', 'ros', 'camera', 'vision', 'robot computer'],
  specs: { soc: 'BCM2712', cores: 4, clock_GHz: 2.4, ram_GB: 8, logic_V: 3.3, supply: '5 V 5 A USB-C (PD)', board_mm: '85×56', mount: '4× M2.5 on 58×49 mm (Ø2.7)' },
  // shortcut: its board and header only; its USB and Ethernet stacks are not drawn — their heights are not labelled on the drawing.
  geometry: boardGeometry({ w: 85, h: 56, color: COLOR.pcbGreen, pins: pi5Pins, headers: 'up' }),
  pins: pi5Pins,
  ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Underside' }, ...PI_HOLES],
  programmable: LINUX,
  footprint: { width: 85, height: 56 },
  compute: pi5Profile,
});

/** A HAT+ on a Pi 5: 65 × 56.5 mm, its holes over the Pi's — 3.5 mm in from its left and top edges, on 58 × 49 mm. */
function hat(o: { id: string; name: string; chip: string; perf: ComputeProfile['accelerator']; typical?: { W: number; source: string }; source: string; description: string; tags: string[] }): ModuleDef {
  const ports: MechPort[] = [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Underside: it sits on the Pi\'s stacking header and spacers' },
    ...[[-29, 24.75], [29, 24.75], [29, -24.25], [-29, -24.25]].map(([x, y], i): MechPort => ({ id: `hole${i + 1}`, kind: 'hole', position: [x, y, 0], axis: [0, 0, -1], note: 'Over the Pi\'s mounting hole; its diameter is not stated' }))];
  return builtin({
    id: o.id,
    name: o.name,
    domain: 'electronic',
    category: 'controller',
    subcategory: 'AI accelerator',
    manufacturer: 'Raspberry Pi',
    description: o.description,
    tags: ['raspberry pi', 'pi 5', 'hat', 'ai', 'accelerator', 'hailo', 'vision', ...o.tags],
    specs: { chip: o.chip, interface: 'PCIe (Raspberry Pi 5)', board_mm: '65×56.5', mount: '4 holes on 58×49 mm' },
    // shortcut: the plate and the header it stacks on, not the chip or the cut-out its drawing shows; place them when one is needed.
    geometry: { primitives: [box([65, 56.5, 1.6], [0, 0, 0.8], COLOR.pcbGreen, 'pcb'), box([51, 5, 8.5], [0, 24.75, -4.25], COLOR.black, 'plastic')] },
    ports,
    compute: {
      kind: 'accelerator',
      host: 'a Raspberry Pi 5: its PCIe connector, through a ribbon, and its 40-pin header',
      accelerator: o.perf,
      ...(o.typical ? { power: { typical_W: o.typical.W, basis: `The ${o.chip} chip's typical draw, as Hailo states it; Raspberry Pi states none for the HAT.`, source: o.typical.source } } : {}),
      interfaces: [],
    },
  });
}

const aiHat26 = hat({
  id: 'controller.raspberry-pi.ai-hat-plus-26tops',
  name: 'Raspberry Pi AI HAT+ (26 TOPS)',
  chip: 'Hailo-8',
  perf: { name: 'Hailo-8', shared: true, performance: [{ value: 26, unit: 'TOPS', basis: 'INT8', source: `${AIH}, p.3; ${AIDOC}` }], source: `${AIH}, p.3` },
  typical: { W: 2.5, source: 'Hailo-8 AI Accelerator product brief (Hailo, 2025-07), hailo.ai' },
  source: AIH,
  description: 'An AI accelerator board for the Raspberry Pi 5 with a Hailo-8: 26 TOPS (INT8). It talks to the Pi over its PCIe connector (Gen 3) and sits on the Pi\'s 40-pin header with the 16 mm stacking header, spacers and screws that come with it — also over the Active Cooler. It has no memory of its own: models run in the Pi\'s. A cut-out in its edge leaves the Pi\'s camera connectors free. Raspberry Pi states no power draw for it; the Hailo-8 chip draws 2.5 W typically, by Hailo\'s brief. Drawn as its 65 × 56.5 mm plate.',
  tags: ['26 tops', 'hailo-8'],
});

const aiHat13 = hat({
  id: 'controller.raspberry-pi.ai-hat-plus-13tops',
  name: 'Raspberry Pi AI HAT+ (13 TOPS)',
  chip: 'Hailo-8L',
  perf: { name: 'Hailo-8L', shared: true, performance: [{ value: 13, unit: 'TOPS', basis: 'INT8', source: `${AIH}, p.3; ${AIDOC}` }], source: `${AIH}, p.3` },
  typical: { W: 1.5, source: 'Hailo-8L AI Accelerator product brief (Hailo, 2025-03), hailo.ai' },
  source: AIH,
  description: 'An AI accelerator board for the Raspberry Pi 5 with a Hailo-8L: 13 TOPS (INT8). It talks to the Pi over its PCIe connector (Gen 3) and sits on the Pi\'s 40-pin header with the 16 mm stacking header, spacers and screws that come with it. It has no memory of its own: models run in the Pi\'s. Raspberry Pi states no power draw for it; the Hailo-8L chip draws 1.5 W typically, by Hailo\'s brief. Drawn as its 65 × 56.5 mm plate.',
  tags: ['13 tops', 'hailo-8l'],
});

const aiHat2 = hat({
  id: 'controller.raspberry-pi.ai-hat-plus-2',
  name: 'Raspberry Pi AI HAT+ 2 (40 TOPS INT4, 8 GB)',
  chip: 'Hailo-10H',
  perf: { name: 'Hailo-10H', memory_GB: 8, performance: [{ value: 40, unit: 'TOPS', basis: 'INT4', source: `${AIH2}, p.2` }], source: `${AIH2}, p.2` },
  source: AIH2,
  description: 'An AI accelerator board for the Raspberry Pi 5 with a Hailo-10H and 8 GB of memory of its own: 40 TOPS (INT4) — Raspberry Pi says its computer-vision performance is comparable to the AI HAT+ 26 TOPS — and language and vision-language models up to about 6 billion parameters. It connects to a Raspberry Pi 5 only, through its PCIe interface and the GPIO header, with the 16 mm stacking header, spacers and screws that come with it, under its own heat sink. Raspberry Pi states no power draw for it. Drawn as its 65 × 56.5 mm plate.',
  tags: ['40 tops', 'hailo-10h', 'llm'],
});

export const RASPBERRY_PI_5: ModuleDef[] = [pi5, aiHat26, aiHat13, aiHat2];
