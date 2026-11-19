import { BUILTIN_CATALOG } from '../../catalog';
import type { Feature } from '../../solid';
import type { ModuleDef, ModuleLookup, Project, Vec2, Vec3 } from '../../types';
import type { Assembler, Run } from '../hexapod/assembler';
import type { Body } from '../hexapod/mechanics';
import type { PartInput } from '../hexapod/parts';
import { at, block, drill, facePort, roundZ, screwSeat } from '../hexapod/kit';
import { DECK_POSTS, LEGS } from './dims';
import { onBed } from './head/shared';
import { T2_ELECTRONIC_SITES, T2_POWER_SITES, t2ElectronicsModules } from './electronics';
import { t2LightingModules } from './lighting';

export const DECK = { upper: 'tripod-t2.electronics-deck', lower: 'tripod-t2.power-deck', spacer: 'tripod-t2.spacer-pom-m2x12', spacerNeck: 'tripod-t2.spacer-pom-m2x12-neck', stud: 'tripod-t2.stud-m3x12', fuse: 'tripod-t2.fuse-cradle' } as const;
export const DECK_HEIGHT = { lower: 158, upper: 194 } as const;
type Site = { module: string; at: Vec2; turn: number };
type Fixing = { id: string; at: Vec2; thickness: number };

const xy = (site: Site, p: Vec2): Vec2 => {
  const a = site.turn * Math.PI / 180;
  return [site.at[0] + p[0] * Math.cos(a) - p[1] * Math.sin(a), site.at[1] + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
};
const onSite = (site: Site, features: Feature[]): Extract<Feature, { op: 'body' }> => ({ op: 'body', features: [...features, { op: 'rotate', angle: site.turn }, { op: 'translate', by: [...site.at, 0] }] });

/** The same purchased definitions supply both the mounting drills and the placed hardware. */
function fixings(upper: boolean): Fixing[] {
  const definitions = [...BUILTIN_CATALOG, ...t2ElectronicsModules(), ...t2LightingModules()] as ModuleDef[];
  const sites = upper ? T2_ELECTRONIC_SITES : { ledBuck: T2_POWER_SITES.ledBuck };
  return Object.entries(sites).flatMap(([key, site]) => {
    const def = definitions.find((module) => module.id === site.module);
    if (!def) throw new Error(`Missing T2 mounting definition ${site.module}.`);
    const ports = (def.ports ?? []).filter((port) => port.kind === 'hole' && /^mount\d+$/.test(port.id));
    if (!ports.length) return [];
    const substrate = def.geometry?.primitives.find((p) => p.material === 'pcb' && p.shape.type === 'extrude');
    if (!substrate || substrate.shape.type !== 'extrude') throw new Error(`Missing PCB thickness for ${site.module}.`);
    const thickness = substrate.shape.height;
    return ports.map((port, i) => ({ id: `${key}_${i + 1}`, at: xy(site, [port.position[0], port.position[1]]), thickness }));
  });
}

function ear(p: Vec2, radius = 4): Feature {
  const angle = Math.atan2(p[1], p[0]) * 180 / Math.PI, distance = Math.hypot(...p);
  return { op: 'body', features: [block([distance - 10, distance], [-radius, radius], [-6, 0]), { op: 'cylinder', radius, height: 6, base: [distance, 0, -6] }, { op: 'rotate', angle }] };
}

const mountingCuts = (list: Fixing[], thickness: number, counterbore: number): Feature[] => list.flatMap(({ at: p }) => [
  drill(2.2, [...p, 1], [0, 0, -1], thickness + 2),
  drill(4.2, [...p, -thickness - .1], [0, 0, 1], counterbore + .1),
]);
const mountingPorts = (list: Fixing[], floor: number) => list.flatMap(({ id, at: p, thickness }) => [
  facePort(`support_${id}`, [...p, 0], [0, 0, 1]),
  screwSeat(`module_screw_${id}`, [...p, 12 + thickness], [0, 0, 1]),
  screwSeat(`base_screw_${id}`, [...p, floor], [0, 0, -1]),
]);

const PRINTED = { material: 'PETG', process: '3d-print', tolerance: 'c', fill: .6, finish: 'Deburred; electrical contact and tie edges smooth.' } as const;
const holes = [{ feature: 'hole', diameter: 3.4, fit: 'H13', note: 'M3 deck clearance.' }, { feature: 'hole', diameter: 2.2, fit: 'H12', note: 'M2 support screw clearance.' }] as const;
const print = (note: string): PartInput['steps'] => [{ op: 'print', note }, { op: 'deburr', note: 'Clean drilled holes and counterbores; remove sharp wire-contact edges. Trial-fit the exact purchased variants.' }];

function powerGuides(): Feature[] {
  return Object.values(T2_POWER_SITES).filter((site) => site.module !== T2_POWER_SITES.ledBuck.module).map((site) => onSite(site, [
    ...[-1, 1].map((side) => block([-23.5, 23.5], side > 0 ? [16.65, 18.65] : [-18.65, -16.65], [-.1, 4])),
    ...[-1, 1].flatMap((end) => [-1, 1].map((side) => block(end > 0 ? [22.05, 24.05] : [-24.05, -22.05], side > 0 ? [12, 18.65] : [-18.65, -12], [-.1, 4]))),
  ]));
}

function powerDeck(): PartInput {
  const list = fixings(false);
  return {
    ...PRINTED, id: DECK.lower, name: 'T2 ventilated power tray', color: '#3d4755',
    description: 'Lower power tray supports three separate UBEC cases in open guides and a 5 V light regulator on sourced mounting holes. Two actual 2.5 mm cable ties retain each UBEC; no case screw or heat rating is invented. Three M3 studs join its lower 10 mm supports to the upper deck posts.',
    print: onBed('-z'), steps: print('Flat; nothing needs support, which keeps the six UBEC tie paths and the regulator counterbores clean.'), tolerances: [...holes],
    note: 'The servo case windows are mandatory: their shafts and cases occupy this height. Fit two real ties per UBEC with its labels and DIP switches accessible. Source case envelopes do not certify lead bend space or thermal performance. The regulator has 12 mm insulating supports; the 1 mm underside counterbores leave 3 mm tray floor under each support screw.',
    features: [
      roundZ(68, [0, 0], [-4, 0]), ...powerGuides(),
      ...LEGS.map((leg): Feature => ({ ...onSite({ module: '', at: [0, 0], turn: leg.dir }, [block([44, 86], [-11, 11], [-5, 5])]), mode: 'cut' })),
      ...DECK_POSTS.map((p) => drill(3.4, [...p, 1], [0, 0, -1], 6)),
      ...Object.values(T2_POWER_SITES).filter((site) => site.module !== T2_POWER_SITES.ledBuck.module).flatMap((site) => [-12, 12].flatMap((x) => [-1, 1].map((side) => ({ ...onSite(site, [block([x - 1.4, x + 1.4], side > 0 ? [16.65, 19.5] : [-19.5, -16.65], [-5, 5])]), mode: 'cut' } as Feature)))),
      ...mountingCuts(list, 4, 1),
    ],
    ports: [
      ...DECK_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, -4], [0, 0, -1]), facePort(`upper_${i + 1}`, [...p, 0], [0, 0, 1])]),
      ...Object.entries(T2_POWER_SITES).map(([key, site]) => facePort(`site_${key}`, [...site.at, 0], [0, 0, 1])),
      ...mountingPorts(list, -3),
    ],
  };
}

function esp32Cradle(): Feature[] {
  const site = T2_ELECTRONIC_SITES.esp32;
  return [onSite(site, [
    ...[-1, 1].flatMap((side) => [
      block(side > 0 ? [13.35, 16] : [-16, -13.35], [-24.5, 24.5], [-.1, 9.46]),
      block(side > 0 ? [14.4, 16] : [-16, -14.4], [-24.5, 24.5], [9.3, 14.4]),
      ...[-21.59, 21.59].map((y) => block(side > 0 ? [12.7, 16] : [-16, -12.7], [y - .4, y + .4], [13.8, 14.4])),
    ]),
    block([-8, 8], [24.43, 26.43], [-.1, 13.2]),
  ])];
}

function espStops(): Fixing[] {
  return [-9, 9].map((x, i) => ({ id: `esp_stop_${i + 1}`, at: xy(T2_ELECTRONIC_SITES.esp32, [x, -27]), thickness: 0 }));
}

function componentSupports(): Feature[] {
  const cap = T2_ELECTRONIC_SITES.ledCap.at, pullup = T2_ELECTRONIC_SITES.pullup.at;
  return [
    roundZ(6.75, cap, [-.1, 7]), { op: 'cylinder', radius: 5.25, height: 8, base: [...cap, 0], mode: 'cut' },
    block([cap[0], cap[0] + 8], [cap[1] - 1, cap[1] + 1], [0, 8], 'cut'),
    ...[-2.5, 2.5].map((x) => roundZ(1.8, [cap[0] + x, cap[1]], [-.1, 3])),
    ...[-2.5, 2.5].map((x) => drill(1, [cap[0] + x, cap[1], 4], [0, 0, -1], 12)),
    ...[-7.8, 7.8].map((x) => block([cap[0] + x - .8, cap[0] + x + .8], [cap[1] - 1.5, cap[1] + 1.5], [-7, 1], 'cut')),
    ...[-5.08, 5.08].flatMap((x) => [roundZ(1.8, [pullup[0] + x, pullup[1]], [-.1, 3]), drill(1, [pullup[0] + x, pullup[1], 4], [0, 0, -1], 12)]),
  ];
}

function upperDeck(): PartInput {
  const list = fixings(true), stops = espStops();
  return {
    ...PRINTED, id: DECK.upper, name: 'T2 electronics mounting tray', color: '#45505e',
    description: 'Upper insulating tray uses the actual purchased PCB mounting patterns. All holed modules stand on 12 mm POM supports; the ESP32 slides under insulating edge clips onto rails supporting its header housings, then removable stop-screw heads close the insertion end. The capacitor and resistor have real lead guides. A separate raised adhesive seat holds the Wi-Fi antenna clear of the PCB plane.',
    print: onBed('-z', 'bed'), steps: print('Its underside on the bed. The antenna seat and the ESP32 clip lips print on removable supports from the bed. Keep counterbores and the slide-in path clean.'), tolerances: [...holes],
    note: 'All PCB undersides are 12 mm above the tray. At each sourced hole, M2 × 10 from PCB top and M2 × 6 from a 3 mm-deep underside counterbore engage opposite ends of the through-threaded spacer, leaving at least 0.57 mm nominal tip separation. M2 screws in the Pi Ø2.75 holes are intentional; check head bearing and use a suitable insulating washer if the actual board needs one. The ESP32 clip path avoids pin columns; trial-fit factory headers and components, and remove the two stop screws before sliding it out for USB programming. The capacitor needs an actual retaining tie; the lead holes are not an electrical terminal block. Verify RF performance of the adhesive antenna in the completed enclosure.',
    features: [
      roundZ(68, [0, 0], [-6, 0]), ...list.filter(({ at: p }) => Math.hypot(...p) > 64).map(({ at: p }) => ear(p)),
      ...esp32Cradle(), ...componentSupports(),
      roundZ(3, [-10, 8], [-.1, 30.1]), block([-35, 15], [10, 20], [30, 32]),
      ...DECK_POSTS.map((p) => drill(3.4, [...p, 1], [0, 0, -1], 8)),
      ...DECK_POSTS.map((p) => drill(6.4, [...p, 0], [0, 0, 1], 3.2)),
      ...mountingCuts([...list, ...stops], 6, 3),
    ],
    ports: [
      ...DECK_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, -6], [0, 0, -1]), screwSeat(`post_screw_${i + 1}`, [...p, 0], [0, 0, 1])]),
      ...Object.entries(T2_ELECTRONIC_SITES).map(([key, site]) => facePort(`site_${key}`, [...site.at, 0], [0, 0, 1])),
      ...mountingPorts(list, -3),
      ...stops.flatMap(({ id, at: p }) => [facePort(`support_${id}`, [...p, 0], [0, 0, 1]), screwSeat(`base_screw_${id}`, [...p, -3], [0, 0, -1]), screwSeat(`stop_screw_${id}`, [...p, 12], [0, 0, 1])]),
      facePort('antenna', [-10, 15, 30], [0, 0, -1], 'Adhesive face under the raised nonmetallic antenna seat'),
    ],
  };
}

function fuseCradle(): PartInput {
  return {
    ...PRINTED, id: DECK.fuse, name: 'T2 serviceable fuse cradle', color: '#3d4754',
    description: 'A bolted bracket on the battery tray wall holds the physical in-line fuse at a low, accessible seat. Two ordinary M3 nuts in the battery tray retain its screws; two real cable ties retain the purchased holder while leaving both heavy leads free to bend.',
    print: onBed('-z'), steps: print('The shelf down; the two mounting ears stand on the bed with it, and nothing needs support.'), tolerances: [holes[0]],
    note: 'Attach with two M3 × 8 screws into the battery tray captive M3 nuts. Nut centre is 6.4 mm behind the screw head, giving full 2.4 mm nut engagement and 0.4 mm tip protrusion. Fit two ties around the fuse holder and keep its cap accessible. This bracket does not certify fuse/wire coordination or battery isolation.',
    features: [
      block([-49, 49], [0, 7.5], [-14, -10]), block([-18.5, 18.5], [5, 37], [-14, -10]),
      ...[-45, 45].map((x) => block([x - 4, x + 4], [0, 4], [-14, 4])),
      ...[5, 34.5].map((y) => block([-18.5, 18.5], [y, y + 2.5], [-10.1, -4])),
      ...[-45, 45].map((x) => drill(3.4, [x, 5, 0], [0, -1, 0], 7)),
      ...[-8, 8].flatMap((x) => [6, 34].map((y) => block([x - 1.4, x + 1.4], [y, y + 2], [-15, -3], 'cut'))),
    ],
    ports: [facePort('mount', [-45, 0, 0], [0, -1, 0]), facePort('fuse', [0, 21, -10], [0, 0, 1]), ...[-45, 45].map((x, i) => screwSeat(`screw_${i + 1}`, [x, 4, 0], [0, 1, 0]))],
  };
}

export const deckParts = (): PartInput[] => [powerDeck(), upperDeck(), fuseCradle()];

export const deckModules = (): Record<string, unknown>[] => [...[4, 3.2].map((neck) => ({
  id: neck === 4 ? DECK.spacer : DECK.spacerNeck, name: `T2 insulating support · M2 × 12${neck < 4 ? ' · header clearance neck' : ''}`, domain: 'mechanical', category: 'fastener', group: 'electronics', refPrefix: 'F',
  description: `Custom machined POM support, Ø4 × 12 with an M2 × 0.4 through thread${neck < 4 ? ' and a Ø3.2 upper neck over the last 3 mm, clearing the PCA9685 JP3 housing' : ''}. Opposed top and bottom screws share one thread; check their measured tip separation before assembly.`,
  mass_g: neck === 4 ? .16 : .14, specs: { material: 'POM', outer_mm: 4, top_diameter_mm: neck, length_mm: 12, thread: 'M2×0.4' },
  manufacturing: { process: 'cnc', material: 'POM (acetal)', stock: { form: 'rod', size: [5] }, tolerance: 'm', revision: 'A', finish: 'Deburred, insulating surfaces clean', steps: [{ op: 'turn', note: `Turn Ø4 × 12 mm, faces square; finish the upper 3 mm at Ø${neck}. Drill and tap M2 × 0.4 through; measure full length and trial-fit the actual screws.` }, { op: 'deburr', note: 'Clean all swarf from the thread. Do not substitute a conductive spacer beside signal headers. Check actual header clearance and thread retention without overtightening the thin neck.' }] },
  solid: { color: '#ecebe4', features: [roundZ(2, [0, 0], [0, 9]), roundZ(neck / 2, [0, 0], [8.9, 12]), drill(2, [0, 0, -1], [0, 0, 1], 14)] },
  ports: [facePort('bottom', [0, 0, 0], [0, 0, -1]), facePort('top', [0, 0, 12], [0, 0, 1])],
})), {
  id: DECK.stud, name: 'T2 deck joining stud · M3 × 12', domain: 'mechanical', category: 'fastener', group: 'electronics', refPrefix: 'F',
  description: 'A 12 mm all-thread M3 stud spans the 4 mm power tray and engages each opposing deck post by 4 mm. Its centre is 2 mm above the lower post top.', mass_g: .67,
  specs: { material: 'Steel', length_mm: 12, thread: 'M3×0.5', engagement_each_mm: 4 },
  manufacturing: { process: 'cnc', material: 'Steel', stock: { form: 'rod', size: [3] }, tolerance: 'm', revision: 'A', finish: 'Ends deburred; threads gauged', steps: [{ op: 'saw', note: 'Cut M3 × 0.5 threaded steel stock to a finished 12 mm length; support the threads while cutting.' }, { op: 'thread', on: [{ feature: 'shaft', diameter: 3 }], note: 'Restore and gauge both lead threads after deburring the cut ends; leave 4 mm engagement in each deck post.' }] },
  solid: { color: '#8f99a5', features: [roundZ(1.5, [0, 0], [-6, 6])] },
  ports: [{ id: 'lower_ref', kind: 'axis', position: [0, 0, -2], axis: [0, 0, 1] }],
}];

export function buildDecks(asm: Assembler, _run: Run, body: Body, look: () => { project: Project; lookup: ModuleLookup }) {
  const group = body.electronics;
  const lowerPosts = DECK_POSTS.map(([x, y], i) => {
    const post = asm.fixed('fastener.standoff.m3x10', group, `Power deck post ${i + 1}`, at([x, y, 144]), `${body.topPlate}.deck_${i + 1}`, 'bottom');
    asm.screw('m3x8', `${body.topPlate}.deck_screw_${i + 1}`, group);
    return post;
  });
  const powerDeck = asm.fixed(DECK.lower, group, 'Power tray', at([0, 0, DECK_HEIGHT.lower]), `${lowerPosts[0]}.top`, 'post_1');
  const upperPosts = DECK_POSTS.map(([x, y], i) => {
    asm.fixed(DECK.stud, group, `Deck joining stud ${i + 1}`, at([x, y, 156]), `${lowerPosts[i]}.top`, 'lower_ref');
    return asm.fixed('fastener.standoff.m3x30', group, `Electronics deck post ${i + 1}`, at([x, y, 158]), `${powerDeck}.upper_${i + 1}`, 'bottom');
  });
  const deck = asm.fixed(DECK.upper, group, 'Electronics tray', at([0, 0, DECK_HEIGHT.upper]), `${upperPosts[0]}.top`, 'post_1');
  DECK_POSTS.forEach((_, i) => asm.screw('m3x10', `${deck}.post_screw_${i + 1}`, group));
  for (const [tray, z, list] of [[powerDeck, DECK_HEIGHT.lower, fixings(false)], [deck, DECK_HEIGHT.upper, fixings(true)]] as const) for (const fixing of list) {
    asm.fixed(fixing.id === 'driver_4' ? DECK.spacerNeck : DECK.spacer, group, `Insulating support ${fixing.id}`, at([...fixing.at, z]), `${tray}.support_${fixing.id}`, 'bottom');
    asm.screw('m2x6', `${tray}.base_screw_${fixing.id}`, group);
    asm.screw('m2x10', `${tray}.module_screw_${fixing.id}`, group);
  }
  for (const fixing of espStops()) {
    asm.fixed(DECK.spacer, group, `ESP32 removable stop ${fixing.id}`, at([...fixing.at, DECK_HEIGHT.upper]), `${deck}.support_${fixing.id}`, 'bottom');
    asm.screw('m2x6', `${deck}.base_screw_${fixing.id}`, group);
    asm.screw('m2x6', `${deck}.stop_screw_${fixing.id}`, group);
  }
  const cradle = look().project.parts.find((part) => part.moduleId === 'tripod.battery-cradle');
  if (!cradle) throw new Error('T2 fuse cradle requires its mounted battery tray.');
  const fuse = asm.fixed(DECK.fuse, group, 'Main fuse retaining cradle', at([0, 22, 96]), `${cradle.id}.fuse_mount`, 'mount');
  for (const i of [1, 2]) asm.nut(asm.screw('m3x8', `${fuse}.screw_${i}`, group), 6.4, group);
  return { deck, powerDeck, upperZ: DECK_HEIGHT.upper, lowerZ: DECK_HEIGHT.lower, fuseSeat: `${fuse}.fuse`, antennaSeat: `${deck}.antenna` };
}
