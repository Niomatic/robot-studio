import { Matrix4 } from 'three';
import { BUILTIN_CATALOG } from '../../catalog';
import { box, cyl } from '../../catalog/helpers';
import { RASPBERRY_PI_ZERO_2W } from '../../catalog/pcbModules';
import type { PinDef, PinRef, Vec2 } from '../../types';
import type { Assembler, Run } from '../hexapod/assembler';
import type { Body, Leg } from '../hexapod/mechanics';
import { LIGHTING, connectLights, type T2Lights } from './lighting';

export const T2_CAMERA = 'tripod.sensor.camera-module-3-csi';
export const T2_PI = 'tripod.controller.pi-zero2w-csi';
export const T2_ESP32 = 'tripod.controller.esp32-devkitc-32ue';
export const T2_DRIVER = 'tripod.driver.pca9685-815-revc';
export const T2_IMU = 'tripod.sensor.mpu6050-3886';
export const T2_BUCK = 'tripod.power.pololu-d24v50f5-2851';
export const T2_ANTENNA = 'tripod.comms.taoglas-fxp73-ufl';
export const T2_UBEC = 'tripod.power.hobbywing-30603000-6v';
export const T2_FUSE = 'tripod.power.littelfuse-fha-30a';
export const LED_CAPACITOR = 'tripod.passive.panasonic-eeufr1c102';

/** The printed trays and the assembly use these same mounting coordinates. */
export const T2_ELECTRONIC_SITES = {
  esp32: { module: T2_ESP32, at: [-33, 0] as Vec2, turn: 0 },
  pi: { module: T2_PI, at: [30, 15] as Vec2, turn: 0 },
  driver: { module: T2_DRIVER, at: [5, -42] as Vec2, turn: 0 },
  imu: { module: T2_IMU, at: [-40, 42] as Vec2, turn: 0 },
  lightDriver: { module: LIGHTING.driver, at: [-4, 45] as Vec2, turn: 0 },
  logicBuck: { module: T2_BUCK, at: [40, 47] as Vec2, turn: 0 },
  pullup: { module: 'passive.vishay.mrs25-1k', at: [-45, -43] as Vec2, turn: 0 },
  ledCap: { module: LED_CAPACITOR, at: [25, -13] as Vec2, turn: 0 },
} as const;
export type T2ElectronicSite = keyof typeof T2_ELECTRONIC_SITES;

export const T2_POWER_SITES = {
  ubec1: { module: T2_UBEC, at: [20, 20 * Math.sqrt(3)] as Vec2, turn: 60, gap: 0 },
  ubec2: { module: T2_UBEC, at: [-40, 0] as Vec2, turn: 180, gap: 0 },
  ubec3: { module: T2_UBEC, at: [20, -20 * Math.sqrt(3)] as Vec2, turn: 300, gap: 0 },
  ledBuck: { module: T2_BUCK, at: [0, 0] as Vec2, turn: 0, gap: 12 },
} as const;

const CSI_NAMES = ['GND', 'DN0', 'DP0', 'GND', 'DN1', 'DP1', 'GND', 'CN', 'CP', 'GND', 'IO0', 'IO1', 'SCL', 'SDA', '3V3'] as const;
export const CSI_ADAPTER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 17, 18, 20, 21, 22] as const;
const CSI_SOURCE = 'https://github.com/raspberrypi/documentation/blob/master/documentation/asciidoc/accessories/camera/pinouts.adoc';
const csiPin = (name: string, number: number, camera: boolean): PinDef => ({
  id: `CSI${number}`, name: `CSI ${number} · ${name}`,
  kind: name === 'GND' ? 'ground' : name === '3V3' ? camera ? 'power_in' : 'power_out' : ['SCL', 'SDA', 'IO0', 'IO1'].includes(name) ? 'io' : camera ? 'output' : 'input',
  ...(name === '3V3' ? camera ? { vmin: 3.135, vmax: 3.465 } : { voltage: 3.3 } : {}),
  functions: ['CSI-2'], pos: camera ? [(number - 8), -9.1] : [31, (number - 11.5) * .5],
});

/** Project-local mass budgets retain the sourced interfaces without changing the H1 catalogue. */
const massVariant = (sourceId: string, id: string, mass_g: number, mass_note: string, mass_source: string, published?: number) => {
  const def = structuredClone(BUILTIN_CATALOG.find((item) => item.id === sourceId)!);
  return { ...def, id, source: 'project', mass_g,
    specs: { ...def.specs, mass_note, mass_source, ...(published === undefined ? {} : { mass_published_g: published }) } };
};

/** Purchased project-local variants add CSI contacts and explicit, auditable mass budgets. */
export function t2ElectronicsModules(): Record<string, unknown>[] {
  const camera = structuredClone(BUILTIN_CATALOG.find((def) => def.id === 'sensor.camera.rpi-camera-3')!);
  const pi = structuredClone(RASPBERRY_PI_ZERO_2W);
  return [
    massVariant('controller.espressif.esp32-devkitc-32ue', T2_ESP32, 12,
      'Unmeasured 12 g T2 assembly allowance for the populated board and fitted GPIO headers; not a manufacturer mass. Weigh the purchased assembly before hardware inertia validation.',
      'https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html'),
    massVariant('driver.adafruit.pca9685-815-revc', T2_DRIVER, 10,
      'Adafruit publishes 9 g with servo headers and terminal block. T2 adds an unmeasured 1 g allowance for the fitted bus header; 10 g is an estimated assembly total, not a weighed result.',
      'https://www.adafruit.com/product/815', 9),
    massVariant('sensor.adafruit.mpu6050-3886', T2_IMU, 3,
      'Adafruit publishes 1.8 g product weight. T2 adds an unmeasured 1.2 g allowance for the two fitted GPIO headers; 3 g is an estimated assembly total, not a weighed result.',
      'https://www.adafruit.com/product/3886', 1.8),
    massVariant('power.pololu.d24v50f5-2851', T2_BUCK, 4,
      'Unmeasured 4 g T2 assembly allowance for the populated regulator and fitted five-pin header; not a manufacturer mass. Weigh both purchased regulators before hardware inertia validation.',
      'https://www.pololu.com/product/2851'),
    massVariant('comms.antenna.taoglas-fxp73-ufl', T2_ANTENNA, 1.2,
      'Manufacturer datasheet SPE-11-8-048-I specifies 1.2 g for FXP73.07.0100A including its supplied 100 mm cable and connector. The displayed flex envelope omits the cable geometry.',
      'https://www.taoglas.com/datasheets/FXP73.07.0100A.pdf', 1.2),
    {
      id: LED_CAPACITOR, name: 'Panasonic EEU-FR1C102 · 1000 µF 16 V', domain: 'electronic', category: 'passive', group: 'electronics', manufacturer: 'Panasonic', refPrefix: 'C',
      description: 'Purchased polarized FR-series aluminium electrolytic: 1000 µF ±20%, 16 V, Ø10×16 mm body, 5 mm lead pitch and Ø0.6 leads. Place across the 5 V light rail near its first lead. Insulate exposed leads and retain the can; verify polarity and ripple/temperature requirements in the actual enclosure.',
      specs: { mpn: 'EEUFR1C102', capacitance_uF: 1000, rated_voltage_V: 16, tolerance_pct: 20, mass_note: '2 g preliminary mass allowance; weigh the purchased part.', source: 'https://mediap.industry.panasonic.eu/assets/imported/industrial.panasonic.com/cdbs/www-data/pdf/RDF0000/RDF0000C1266.pdf' }, mass_g: 2,
      geometry: { primitives: [cyl(5, 16, [0, 0, 8], '#293641', 'plastic'), cyl(4.7, .1, [0, 0, 16.05], '#bbc1c7', 'metal'), ...[-2.5, 2.5].map((x) => cyl(.3, 3, [x, 0, -1.5], '#b6bec6', 'metal'))] },
      schematicSymbol: { kind: 'capacitor-polarized', value: '1000 µF · 16 V' },
      pins: [{ id: '1', name: '+', kind: 'passive', pos: [-2.5, 0] }, { id: '2', name: '−', kind: 'ground', pos: [2.5, 0] }],
      ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
    },
    { ...camera, id: T2_CAMERA, name: 'Raspberry Pi Camera Module 3 · CSI pins', source: 'project',
      description: `${camera.description} The fifteen CSI contacts are exposed for the T2 harness; use the official standard-to-mini cable to the Pi Zero. No camera internals are invented.`,
      specs: { ...camera.specs, csi_pinout_source: CSI_SOURCE }, pins: CSI_NAMES.map((name, i) => csiPin(name, i + 1, true)) },
    { ...pi, id: T2_PI, source: 'project', mass_g: 15,
      specs: { ...pi.specs, csi_pinout_source: CSI_SOURCE, mass_note: 'Unmeasured 15 g T2 assembly allowance for the populated Pi Zero 2 W, microSD and fitted underside GPIO header; not a manufacturer mass. Weigh the assembled board before hardware inertia validation.', mass_source: 'https://pip.raspberrypi.com/documents/RP-008358-DS' },
      pins: [...pi.pins!, ...CSI_NAMES.map((name, i) => csiPin(name, CSI_ADAPTER[i], false))],
      footprint: { ...pi.footprint, offboardPins: [...(pi.footprint?.offboardPins ?? []), ...CSI_ADAPTER.map((number) => `CSI${number}`)] } },
    {
      id: T2_UBEC, name: 'Hobbywing UBEC 30603000 · set to 6 V', domain: 'electronic', category: 'power', group: 'electronics', manufacturer: 'Hobbywing', refPrefix: 'PS',
      description: 'Purchased 30603000 UBEC 10A (2–6S), 43.1×32.3×12.5 mm and 36 g. Set DIP switches OFF/OFF/ON for 6 V and measure before connecting servos. One isolated positive output feeds one three-servo leg; outputs are never paralleled. Case geometry is its published envelope; connectors, strap compression, thermal clearance and actual sustained current need bench verification.',
      specs: { mpn: '30603000', input_V: '6–25.2', output_V: 6, continuous_A: 10, peak_A: 20, size_mm: '43.1×32.3×12.5', source: 'https://www.hobbywing.com/en/products/ubec-10a-2-6s152', manual: 'https://support.hobbywingdirect.com/hc/article_attachments/20213639830803', setup: 'DIP1 OFF / DIP2 OFF / DIP3 ON. Do not substitute the differently sized 30603003 car variant.' }, mass_g: 36,
      geometry: { primitives: [box([43.1, 32.3, 12.5], [0, 0, 6.25], '#232932', 'plastic')] },
      pins: [{ id: 'IN+', name: 'IN+', kind: 'power_in', vmin: 6, vmax: 25.2, pos: [-21.55, -3] }, { id: 'IN-', name: 'IN−', kind: 'ground', pos: [-21.55, 3] }, { id: 'OUT+', name: '6V', kind: 'power_out', voltage: 6, pos: [21.55, -3] }, { id: 'OUT-', name: 'OUT−', kind: 'ground', pos: [21.55, 3] }],
      ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1], note: 'Case retained in a ventilated printed cradle with a removable strap.' }],
    },
    {
      id: T2_FUSE, name: 'Littelfuse FHA holder with 30 A ATO fuse', domain: 'electronic', category: 'power', group: 'electronics', manufacturer: 'Littelfuse', refPrefix: 'FU',
      description: 'Purchased 0FHA0030XP heavy-duty in-line holder/fuse kit, 12 AWG GXL leads and 30 A ATO fuse. The 28×26×10.4 mm body is a mounting envelope; confirm the complete supplied fuse/holder and lead bend space. A main branch fuse does not prove coordination with all smaller wires or electronic fault protection. Disconnect the battery connector physically before service; this fuse is not a switch or a low-voltage cutoff.',
      specs: { mpn: '0FHA0030XP', fuse_A: 30, max_V: 32, wire_awg: 12, lead_mm: 102, body_envelope_mm: '28×26×10.4', mass_note: '15 g preliminary mass allowance; weigh the complete purchased kit and retained leads.', source: 'https://www.mouser.com/datasheet/2/240/Littelfuse_Fuse_Holders_ATO_FHA_Datasheet-3311461.pdf', protection_gate: 'Verify time-current coordination, branch protection and physical battery isolation. Automatic 6.8 V undervoltage cutoff remains required before unattended hardware use.' }, mass_g: 15,
      geometry: { primitives: [box([28, 26, 10.4], [0, 0, 5.2], '#d97128', 'rubber'), box([19.1, 5.2, 3], [0, 0, 11.9], '#55a761', 'plastic')] },
      pins: [{ id: 'IN', name: 'Battery +', kind: 'power_in', vmin: 6, vmax: 8.4, pos: [-14, 0] }, { id: 'OUT', name: 'Fused battery +', kind: 'power_out', voltage: 7.4, pos: [14, 0] }],
      ports: [{ id: 'seat', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }],
    },
  ];
}

export interface T2Electronics {
  esp32: string; pi: string; driver: string; imu: string; lightDriver: string; logicBuck: string; ledBuck: string;
  ubecs: string[]; pullup: string; ledCap: string; antenna: string; fuse: string; lights: T2Lights; camera: string; range?: string;
}
export interface T2ElectronicsMounts { deck: string; powerDeck: string; upperZ: number; lowerZ: number; camera: string; lights: T2Lights; fuseSeat: string; antennaSeat: string; range?: string }

export const t2Channel = (legIndex: number, segment: 'coxa' | 'femur' | 'tibia'): number => legIndex * 3 + ['coxa', 'femur', 'tibia'].indexOf(segment);

export function buildElectronics(asm: Assembler, run: Run, body: Body, legs: Leg[], mounts: T2ElectronicsMounts): T2Electronics {
  const upper = {} as Record<T2ElectronicSite, string>;
  for (const key of Object.keys(T2_ELECTRONIC_SITES) as T2ElectronicSite[]) {
    const site = T2_ELECTRONIC_SITES[key];
    const gap = key === 'pullup' || key === 'ledCap' ? 3 : 12;
    const pose = new Matrix4().makeRotationZ(site.turn * Math.PI / 180).setPosition(...site.at, mounts.upperZ + gap);
    upper[key] = asm.fixed(site.module, body.electronics, key === 'driver' ? 'Nine-joint driver · PCA9685 0x40' : key, pose, `${mounts.deck}.site_${key}`, 'seat', gap);
  }
  const power: Record<string, string> = {};
  for (const [key, site] of Object.entries(T2_POWER_SITES)) {
    const pose = new Matrix4().makeRotationZ(site.turn * Math.PI / 180).setPosition(...site.at, mounts.lowerZ + site.gap);
    power[key] = asm.fixed(site.module, body.electronics, key, pose, `${mounts.powerDeck}.site_${key}`, 'seat', site.gap);
  }
  const fuse = asm.add(T2_FUSE, body.electronics, 'Main 30 A fuse · verify branch coordination');
  asm.mate(mounts.fuseSeat, `${fuse}.seat`);
  const antenna = asm.add(T2_ANTENNA, body.electronics, 'External Wi-Fi antenna');
  asm.mate(mounts.antennaSeat, `${antenna}.adhesive`);
  const pin = (text: string): PinRef => ({ partId: text.slice(0, text.indexOf('.')), pinId: text.slice(text.indexOf('.') + 1) });
  const connect = (name: string, ...pins: string[]) => { run({ type: 'net.connect', name, pins: pins.map(pin) }); };
  const ubecs = [power.ubec1, power.ubec2, power.ubec3];
  connect('BATTERY_RAW', `${body.battery}.+`, `${fuse}.IN`);
  connect('VBAT', `${fuse}.OUT`, ...ubecs.map((id) => `${id}.IN+`), `${upper.logicBuck}.IN+`, `${power.ledBuck}.IN+`);
  for (let i = 0; i < legs.length; i++) connect(`SERVO_6V_T${i + 1}`, `${ubecs[i]}.OUT+`, ...Object.values(legs[i].servos).map((id) => `${id}.V+`));
  connect('LOGIC_5V', `${upper.logicBuck}.OUT+`, `${upper.esp32}.VIN`, `${upper.pi}.5V`);
  const lights = [mounts.lights.ring, ...mounts.lights.front, ...mounts.lights.shins];
  connect('LIGHT_5V', `${power.ledBuck}.OUT+`, `${upper.lightDriver}.5VIN`, `${upper.lightDriver}.5VO`, `${upper.ledCap}.1`, ...lights.map((id) => `${id}.5V`));
  connect('CONTROL_3V3', `${upper.esp32}.3V3`, `${upper.driver}.VCC`, `${upper.imu}.VCC`, `${upper.lightDriver}.VIN`, `${upper.pullup}.1`);
  connect('GND', `${body.battery}.-`, `${upper.ledCap}.2`, ...ubecs.flatMap((id) => [`${id}.IN-`, `${id}.OUT-`]), ...[upper.esp32, upper.pi, upper.driver, upper.imu, upper.lightDriver, upper.logicBuck, power.ledBuck, antenna, ...lights].map((id) => `${id}.GND`), ...legs.flatMap((leg) => Object.values(leg.servos).map((id) => `${id}.GND`)));
  connect('I2C_SDA', `${upper.esp32}.D21`, ...[upper.driver, upper.imu, upper.lightDriver].map((id) => `${id}.SDA`));
  connect('I2C_SCL', `${upper.esp32}.D22`, ...[upper.driver, upper.imu, upper.lightDriver].map((id) => `${id}.SCL`));
  if (mounts.range) {
    connect('CONTROL_3V3', `${upper.esp32}.3V3`, `${mounts.range}.VIN`);
    connect('GND', `${upper.esp32}.GND`, `${mounts.range}.GND`);
    connect('I2C_SDA', `${upper.esp32}.D21`, `${mounts.range}.SDA`);
    connect('I2C_SCL', `${upper.esp32}.D22`, `${mounts.range}.SCL`);
  }
  connect('SERVO_EN', `${upper.esp32}.D25`, `${upper.driver}.OE`, `${upper.pullup}.2`);
  connect('IMU_INT', `${upper.esp32}.D34`, `${upper.imu}.INT`);
  connect('ESP_TO_PI', `${upper.esp32}.TX2`, `${upper.pi}.GPIO15`);
  connect('PI_TO_ESP', `${upper.pi}.GPIO14`, `${upper.esp32}.RX2`);
  connect('WIFI_RF', `${upper.esp32}.ANT`, `${antenna}.RF`);
  legs.forEach((leg, i) => { for (const segment of ['coxa', 'femur', 'tibia'] as const) connect(`${leg.id}_${segment.toUpperCase()}`, `${upper.driver}.PWM${t2Channel(i, segment)}`, `${leg.servos[segment]}.SIG`); });
  CSI_NAMES.forEach((name, i) => {
    const ends = [`${upper.pi}.CSI${CSI_ADAPTER[i]}`, `${mounts.camera}.CSI${i + 1}`];
    connect(name === 'GND' ? 'GND' : `CAMERA_${i + 1}_${name}`, ...(name === 'GND' ? [`${upper.pi}.GND`, ...ends] : ends));
  });
  connectLights(connect, upper.lightDriver, mounts.lights);
  return { ...upper, ledBuck: power.ledBuck, ubecs, antenna, fuse, lights: mounts.lights, camera: mounts.camera, ...(mounts.range ? { range: mounts.range } : {}) };
}
