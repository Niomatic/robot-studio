import { Vector3 } from 'three';
import { cyl } from '../../catalog/helpers';
import { poseMatrix, round } from '../../math';
import { isRouted } from '../../routes';
import { laidWire, wireFrame } from '../../wires';
import type { ModuleLookup, Project, RoutePoint, Vec3 } from '../../types';
import type { Run } from '../hexapod/assembler';
import { AXIS_Z, COXA, TOP } from '../hexapod/dims';
import { legFrame, pointIn } from '../hexapod/kit';
import type { Body, Leg } from '../hexapod/mechanics';
import { CAMERA, LEGS, polar } from './dims';
import { t2Channel, type T2Electronics } from './electronics';

const SIGNAL = 'tripod.wire.braided-signal';
const POWER = 'tripod.wire.braided-power-pair';
const CONTROL = 'tripod.wire.control-bundle';
const FFC = 'tripod.wire.camera-ribbon';
type Corner = [partId: string, world: Vec3];
type Look = () => { project: Project; lookup: ModuleLookup };

/** The sleeve is a nominal loom envelope; wire and insulation ratings are chosen when purchased. */
export function t2HarnessModules(): Record<string, unknown>[] {
  return [
    [SIGNAL, 'Black sleeved signal lead', 1, 26, 1.5, 5],
    [POWER, 'Black sleeved servo power pair', 2, 20, 3.6, 8],
    [CONTROL, 'Black four-core control loom', 4, 26, 3.2, 7],
    [FFC, 'Camera standard-to-mini FPC cable', 15, 28, 3.2, 5],
  ].map(([id, name, conductors, awg, diameter, bend]) => ({
    id, name, domain: 'mechanical', category: 'wire', group: 'wiring', refPrefix: 'W',
    description: id === FFC ? 'Official Raspberry Pi standard-to-mini camera FPC cable: 15 contacts at the camera, 22 at the Pi Zero. The 3D line is a round display proxy for a flat ribbon; reserve the full 16 mm width, protect its bend and verify the actual cable routing before assembly.' : 'Flexible black sleeved loom. Conductor count and gauge describe the intended harness; insulation diameter, sleeve fit, bend radius and current-temperature rating need confirmation on the actual wire. Positive servo rails are split from PWM and never pass through the driver power headers.',
    specs: { conductors, gauge_awg: awg, outer_diameter_mm: diameter, min_bend_radius_mm: bend, ...(id === FFC ? { flat_width_mm: 16, source: 'https://www.raspberrypi.com/products/camera-cable/' } : {}) },
    geometry: { primitives: [cyl(Number(diameter) / 2, 40, [0, 0, 0], '#20252d', 'rubber', { rotation: [0, 90, 0] })] },
  }));
}

/** Moving sections follow their supporting parts; off-surface corners are initial routing guides. */
export function buildT2Harness(run: Run, look: Look, body: Body, legs: Leg[], electronics: T2Electronics, deck: string): string[] {
  const added: string[] = [];
  const serviceSpines = new Map<string, Corner[]>();
  const part = (id: string) => look().project.parts.find((item) => item.id === id)!;
  const matrix = (id: string) => poseMatrix(part(id).position, part(id).rotation);
  const world = (id: string, at: Vec3): Vec3 => pointIn(matrix(id), at);
  const tie = ([partId, at]: Corner): RoutePoint => {
    const local = new Vector3(...at).applyMatrix4(matrix(partId).invert());
    return { partId, at: [round(local.x, 3), round(local.y, 3), round(local.z, 3)] };
  };
  const pinAt = (id: string, pin: string): Vec3 => {
    const def = look().lookup(part(id).moduleId)!;
    const port = def.ports?.find((item) => item.id === `pin_${pin}`);
    if (port) return world(id, port.position);
    const at = def.pins?.find((item) => item.id === pin)?.pos;
    if (!at) throw new Error(`T2 harness needs the physical terminal ${id}.${pin}.`);
    return world(id, [...at, 8]);
  };
  const endpoint = (id: string, pin: string): RoutePoint => look().lookup(part(id).moduleId)?.ports?.some((port) => port.id === `pin_${pin}`) ? { partId: id, port: `pin_${pin}` } : { partId: id, pin };
  const lay = (moduleId: string, name: string, route: RoutePoint[], extra = 0): string => {
    const id = String(run({ type: 'part.add', moduleId, name, route }).id);
    added.push(id);
    if (extra) {
      const current = look(), wire = current.project.parts.find((item) => item.id === id)!;
      if (!isRouted(wire)) throw new Error('A T2 harness wire must retain its route.');
      const laid = laidWire(current.project, current.lookup, wire, current.lookup(moduleId)!, wireFrame(current.project, current.lookup));
      run({ type: 'wire.set', id, length: laid.length_mm + extra });
    }
    return id;
  };
  const fixedLead = (module: string, name: string, from: [string, string], to: [string, string], height = 222, via: Corner[] = []) => {
    const fromSpine = serviceSpines.get(from.join('.')) ?? serviceSpines.get(from[0]) ?? [];
    const toSpine = serviceSpines.get(to.join('.')) ?? serviceSpines.get(to[0]) ?? [];
    const a = fromSpine.length ? fromSpine[fromSpine.length - 1][1] : pinAt(...from);
    const b = toSpine.length ? toSpine[toSpine.length - 1][1] : pinAt(...to);
    const route = [endpoint(...from), ...fromSpine.map(tie), tie([deck, [a[0], a[1], height]]), ...via.map(tie), tie([deck, [b[0], b[1], height]]), ...[...toSpine].reverse().map(tie), endpoint(...to)];
    return lay(module, name, route, electronics.lights.shins.includes(from[0]) || electronics.lights.shins.includes(to[0]) ? 16 : 8);
  };

  legs.forEach((leg, i) => {
    const L = legFrame(LEGS[i]);
    const local = (id: string, at: Vec3): Corner => [id, pointIn(L, at)];
    const routes: Record<'coxa' | 'femur' | 'tibia', Corner[]> = {
      // The riser stands 72 mm out between the leg lobe and the 45 degree cover ear: outside the upper chassis and the
      // power tray, and behind the coxa axis, where its bracket never swings.
      coxa: [local(body.topPlate, [17.5, 0, TOP - 23.5]), local(body.topPlate, [17.5, 15, TOP - 22.5]), local(body.topPlate, [-10, 16.5, TOP - 19.5]), local(body.topPlate, [-10, 31, TOP - 16]), local(body.topPlate, [-10, 31, TOP + 14])],
      femur: [
        local(leg.bracket, [40, 18.5, TOP - 40]), local(leg.bracket, [58, 18.5, TOP - 40]),
        local(leg.bracket, [58, 40, TOP - 40]), local(leg.bracket, [58, 40, TOP + 18]),
        local(leg.bracket, [58, 50, TOP + 22]),
      ],
      tibia: [local(leg.femur, [COXA + 50, 50, AXIS_Z + 30]), local(leg.femur, [COXA + 36, 50, AXIS_Z + 40]), local(leg.bracket, [58, 50, TOP + 22])],
    };
    const shin = electronics.lights.shins[i];
    const tibia = look().project.parts.find((item) => item.name === `${leg.id} tibia`)!;
    for (const pin of ['DIN', 'DOUT']) {
      const terminal = new Vector3(...pinAt(shin, pin)).applyMatrix4(matrix(tibia.id).invert());
      serviceSpines.set(`${shin}.${pin}`, [
        [tibia.id, world(tibia.id, [27, 0, terminal.z])],
        [tibia.id, world(tibia.id, [27, 32, -50])],
        [tibia.id, world(tibia.id, [20, 42, -28])], ...routes.tibia,
        [body.topPlate, pointIn(L, [-4.52, 59.14, 166])],
        [deck, pointIn(L, [-4.52, 59.14, 177])],
      ]);
    }
    for (const [lane, segment] of (['coxa', 'femur', 'tibia'] as const).entries()) {
      const servo = leg.servos[segment];
      const lead: Corner[] = [[servo, world(servo, [20, 0, -36])], ...(segment === 'tibia' ? [[servo, world(servo, [38, 0, -36])] as Corner] : []), ...routes[segment]];
      const angle = (LEGS[i].dir + 40) * Math.PI / 180, radius = segment === 'coxa' ? 74 : 88 + lane * 2;
      const entry: Vec3 = [radius * Math.cos(angle), radius * Math.sin(angle), segment === 'coxa' ? 182 : 166];
      const plug = pinAt(electronics.driver, `PWM${t2Channel(i, segment)}`);
      const signal: Corner[] = [...lead, [body.topPlate, entry], [deck, [entry[0], entry[1], 222]], [deck, [plug[0], entry[1], 222]], [deck, [plug[0], plug[1], 222]]];
      lay(SIGNAL, `${leg.id} ${segment} PWM · sleeved service loop`, [...signal.map(tie), { partId: electronics.driver, pin: `PWM${t2Channel(i, segment)}` }], segment === 'tibia' ? 45 : 20);
      const supply = electronics.ubecs[i];
      const unshiftedEnds = segment === 'tibia' ? 2 : segment === 'femur' ? 1 : 0;
      const powerLead: Corner[] = lead.map(([id, at], n) => [id, n < unshiftedEnds ? at : [at[0], at[1], at[2] - 3]]);
      const outlet = pinAt(supply, 'OUT+');
      lay(POWER, `${leg.id} ${segment} 6 V / ground · external star pair`, [...powerLead.map(tie), ...(segment === 'coxa' ? [] : [tie([body.topPlate, [entry[0], entry[1], 166]])]), tie([body.topPlate, [entry[0], entry[1], 177]]), tie([body.topPlate, [outlet[0] + 14 * Math.cos(LEGS[i].dir * Math.PI / 180), outlet[1] + 14 * Math.sin(LEGS[i].dir * Math.PI / 180), 177]]), { partId: supply, pin: 'OUT+' }], segment === 'tibia' ? 55 : 25);
    }
  });

  const { esp32, pi, driver, imu, lightDriver, logicBuck, ledBuck, ubecs, fuse, lights } = electronics;
  // The rise is outside both trays, between the 45°/75° collar arms; no cable pierces a plate.
  const powerRise: Vec3 = [44, 76.21, 176];
  serviceSpines.set(`${fuse}.OUT`, [[fuse, world(fuse, [26, 0, 8])], [body.bottomPlate, [44, 76.21, 96]], [body.topPlate, powerRise]]);
  const lightOutlet = pinAt(ledBuck, 'OUT+');
  const lightRoute: Corner[] = [[deck, [lightOutlet[0], lightOutlet[1], 180]], [deck, [85, -23, 180]]];
  serviceSpines.set(`${ledBuck}.OUT+`, lightRoute);
  const lightInput = pinAt(ledBuck, 'IN+');
  serviceSpines.set(`${ledBuck}.IN+`, [[deck, [lightInput[0], lightInput[1], 180]], [deck, [85, -23, 180]]]);
  const logicInput = pinAt(logicBuck, 'IN+');
  serviceSpines.set(`${logicBuck}.IN+`, [[deck, [logicInput[0], logicInput[1], 222]], [deck, [powerRise[0], powerRise[1], 222]]]);
  for (const light of lights.front) for (const pin of ['DIN', 'DOUT']) {
    const terminal = new Vector3(...pinAt(light, pin));
    const normal = new Vector3(0, 0, 1).transformDirection(matrix(light));
    const inside = terminal.addScaledVector(normal, -8);
    serviceSpines.set(`${light}.${pin}`, [[deck, [inside.x, inside.y, inside.z]]]);
  }
  for (const pin of ['DIN', 'DOUT']) {
    const terminal = pinAt(lights.ring, pin), y = terminal[1] < 0 ? -2.5 : 2.5;
    serviceSpines.set(`${lights.ring}.${pin}`, [[deck, [-90, y, terminal[2]]], [deck, [-86, y, 222]]]);
  }
  if (electronics.range) serviceSpines.set(`${electronics.range}.SDA`, [
    [deck, [134, 0, 171]], [deck, [134, 36, 171]], [deck, [84, 36, 176]], [deck, [84, 36, 222]],
  ]);
  const batteryEnd: RoutePoint = { partId: body.battery, at: [55, 0, 8.5] };
  lay('wire.pair.12awg', 'Battery to 30 A main fuse · disconnect battery for service', [batteryEnd, tie([body.bottomPlate, [60, 42, 92]]), { partId: fuse, pin: 'IN' }], 20);
  for (const supply of [...ubecs, logicBuck, ledBuck]) fixedLead('wire.pair.16awg', `Fused battery branch to ${part(supply).name}`, [fuse, 'OUT'], [supply, 'IN+'], 176);
  fixedLead('wire.pair.18awg', 'Logic 5 V to ESP32', [logicBuck, 'OUT+'], [esp32, 'VIN']);
  fixedLead('wire.pair.18awg', 'Logic 5 V to Pi Zero', [logicBuck, 'OUT+'], [pi, '5V']);
  fixedLead('wire.pair.18awg', 'Dedicated light 5 V input', [ledBuck, 'OUT+'], [lightDriver, '5VIN']);
  for (const target of [driver, imu, lightDriver]) {
    fixedLead(CONTROL, `3.3 V / GND / I²C to ${part(target).name}`, [esp32, 'D21'], [target, 'SDA']);
  }
  if (electronics.range) fixedLead(CONTROL, 'Front ToF · 3.3 V / GND / I²C', [esp32, 'D21'], [electronics.range, 'SDA']);
  fixedLead(SIGNAL, 'PCA9685 output enable · pulled high during reset', [esp32, 'D25'], [driver, 'OE']);
  fixedLead(CONTROL, 'Pi / ESP32 UART link and common ground', [esp32, 'TX2'], [pi, 'GPIO15']);
  fixedLead(SIGNAL, 'IMU interrupt', [imu, 'INT'], [esp32, 'D34']);
  const lightChain = [lights.ring, ...lights.front, ...lights.shins];
  // From the last front light to the first shin, the loom passes inside the inner end of the 30 degree collar arm.
  const underArm: Corner[] = [22, 36].map((yaw) => [deck, [...polar(70, yaw), 176]]);
  lightChain.forEach((id, i) => {
    fixedLead(CONTROL, `Light loom ${i + 1} · 5 V, ground and serial data`, i ? [lightChain[i - 1], 'DOUT'] : [lightDriver, 'NEO'], [id, 'DIN'], i < 5 ? 220 : 177, i === 5 ? underArm : []);
  });
  // CSI has fifteen actual mapped electrical nets; this route is their single purchased ribbon.
  // It drops behind the cassette and enters its rear window level with the camera's connector, straight in.
  lay(FFC, 'Camera CSI ribbon · 15-pin standard to 22-pin mini', [{ partId: pi, at: [31, 0, 2] }, tie([deck, [75, 14, 220]]), tie([deck, [88, 0, 212]]), tie([deck, [90, 0, CAMERA.z - 9.1]]), { partId: electronics.camera, at: [0, -9.1, -2.6] }], 25);
  return added;
}
