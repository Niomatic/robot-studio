import type { Feature } from '../../solid';
import type { Vec2, Vec3 } from '../../types';
import { block, drill, facePort, screwSeat } from '../hexapod/kit';
import { hexapodParts, PART as H1_PART, type PartInput } from '../hexapod/parts';
import { SOLID, onBed } from './head/shared';

export const LEG_DETAIL = { guard: 'tripod-t2.shin-fairing', diffuser: 'tripod-t2.shin-diffuser' } as const;

/** Every coordinate is in the tibia frame; an M3 × 20 screw puts each nut centre 18 mm behind its head. */
export const FAIRING_MOUNTS = [
  { seat: [22, 15, -42], head: [36.5, 15, -42], nut: [18.5, 15, -42], side: 1 },
  { seat: [22, -15, -42], head: [36.5, -15, -42], nut: [18.5, -15, -42], side: -1 },
  { seat: [16, 0, -98], head: [26.5, 0, -98], nut: [8.5, 0, -98], side: 1 },
] satisfies { seat: Vec3; head: Vec3; nut: Vec3; side: number }[];

const CENTRE: Vec3 = [-31, 0, -56];
const LED: Vec3 = [31.5, 0, -65];
const PRINTED = { material: 'PETG', process: '3d-print', tolerance: 'c', finish: 'Deburred; exterior sanded and primed if desired.' } as const;
const CLEARANCE = { feature: 'hole', diameter: 3.4, fit: 'H13', note: 'M3 fairing screw clearance; trial-fit before final finishing.' } as const;

/** A tangent-side loading slot leaves a full front wall to retain an ordinary M3 hex nut. */
function nutPocket(nut: Vec3, side: number): Feature[] {
  const [x, y, z] = nut;
  const radius = 5.8 / 2 / Math.cos(Math.PI / 6);
  return [
    { op: 'extrude', plane: 'YZ', offset: x - 1.4, height: 2.6, mode: 'cut', sketch: {
      type: 'polygon', points: Array.from({ length: 6 }, (_, i): Vec2 => [y + radius * Math.cos(i * Math.PI / 3), z + radius * Math.sin(i * Math.PI / 3)]),
    } },
    block([x - 1.4, x + 1.2], side > 0 ? [y, y + 7] : [y - 7, y], [z - 2.9, z + 2.9], 'cut'),
  ];
}

/** A project-local copy gives the cover real fixings without changing the H1 sample. */
export function tibiaOverride(): PartInput {
  const original = hexapodParts().find((part) => part.id === H1_PART.tibia)!;
  return {
    ...original,
    name: 'T2 structural tibia with fairing mounts',
    description: `${original.description} T2 adds a connected upper crossbar and lower boss for a separate removable shin fairing. Three M3 nuts load through tangent-side pockets; the cover carries no primary leg load. The original servo, opposite bearing and sole interfaces are unchanged.`,
    color: '#444e5a',
    note: 'Insert the three fairing nuts before installing the guard. Use the modelled M3 × 20 screws; full nominal nut engagement leaves 0.8 mm tip protrusion. Do not substitute longer screws toward the servo case. The added nut pockets and guard mounts require an as-built strength/creep check; a collision-free model does not establish a structural rating.',
    steps: [...original.steps!, { op: 'insert', note: 'Load three M3 hex nuts through the tangent-side slots, two in the upper crossbar and one in the lower blade boss. Their front faces seat against the closed pocket walls; check the 5.8 mm across-flats fit on a coupon.' }],
    features: [
      ...original.features,
      block([10.6, 22], [-20, 20], [-47, -37]),
      { op: 'cylinder', radius: 4.5, height: 9, base: [7, 0, -98], axis: [1, 0, 0] },
      ...FAIRING_MOUNTS.flatMap(({ nut, side, head }) => [
        drill(3.4, [45, head[1], head[2]], [-1, 0, 0], 60),
        ...nutPocket(nut, side),
      ]),
    ],
    ports: [
      ...original.ports,
      ...FAIRING_MOUNTS.flatMap(({ seat, nut }, i) => [
        facePort(`fairing_${i + 1}`, seat, [1, 0, 0], 'Guard stand-off contact face'),
        facePort(`fairing_nut_${i + 1}`, [nut[0] + 1.2, nut[1], nut[2]], [-1, 0, 0], 'Closed face of the side-loading nut pocket'),
      ]),
    ],
  };
}

/** Smooth-looking shield boundary; the two spherical faces themselves are exact B-rep surfaces. */
function shieldOutline(): Vec2[] {
  const segments: [Vec2, Vec2, Vec2, Vec2][] = [
    [[-22, -30], [-17, -28], [-8, -40], [0, -41]],
    [[0, -41], [8, -40], [17, -28], [22, -30]],
    [[22, -30], [27, -33], [26, -55], [22, -73]],
    [[22, -73], [18, -89], [10, -105], [2, -111]],
    [[2, -111], [.6, -112.4], [-.6, -112.4], [-2, -111]],
    [[-2, -111], [-10, -105], [-18, -89], [-22, -73]],
    [[-22, -73], [-26, -55], [-27, -33], [-22, -30]],
  ];
  return segments.flatMap(([a, b, c, d]) => Array.from({ length: 12 }, (_, i): Vec2 => {
    const t = i / 12, u = 1 - t;
    return [0, 1].map((axis) => u ** 3 * a[axis] + 3 * u ** 2 * t * b[axis] + 3 * u * t ** 2 * c[axis] + t ** 3 * d[axis]) as Vec2;
  }));
}

const roundedWindow = (width: number, height: number, radius: number, mode?: 'cut'): Feature => ({
  op: 'extrude', plane: 'YZ', offset: mode ? 32 : 0, height: mode ? 28 : 60,
  sketch: { type: 'rect', width, height, radius, at: [0, LED[2]] }, ...(mode ? { mode } : {}),
});

function curvedLayer(outer: number, inner: number, clip: Feature): Feature {
  return { op: 'body', features: [
    { op: 'sphere', radius: outer, center: CENTRE },
    { op: 'sphere', radius: inner, center: CENTRE, mode: 'cut' },
    { ...clip, mode: 'intersect' } as Feature,
  ] };
}

function ledSupport(): Feature {
  return { op: 'body', features: [
    block([30, LED[0] - .2], [-6.5, 6.5], [-75, -55]),
    ...[-1, 1].map((side) => block([30, 40], side > 0 ? [4.2, 6.5] : [-6.5, -4.2], [-75, -55])),
    { op: 'sphere', radius: 69.8, center: CENTRE, mode: 'intersect' },
    ...[-72, -58].flatMap((z) => [-1, 1].map((side) => block([29, 32], side > 0 ? [2.85, 4.15] : [-4.15, -2.85], [z - 1.5, z + 1.5], 'cut'))),
  ] };
}

const diffuserDatum = (): { point: Vec3; normal: Vec3 } => {
  const x = Math.sqrt(67.5 ** 2 - (LED[2] - CENTRE[2]) ** 2);
  return { point: [CENTRE[0] + x, 0, LED[2]], normal: [x / 67.5, 0, (LED[2] - CENTRE[2]) / 67.5] };
};

function shinFairing(): PartInput {
  const datum = diffuserDatum();
  return {
    ...PRINTED, id: LEG_DETAIL.guard, name: 'T2 curved removable shin fairing', group: 'cover', fill: 1,
    description: 'Broad pale shin guard with a double-curved 2.4 mm spherical skin and a tapered claw silhouette. Three integral stand-offs bolt to the structural tibia; removing three screws releases the guard without disturbing the knee joint. The central rounded window accepts its separate frosted diffuser, with a real rear platform and tie slots for one purchased light pixel.',
    color: '#e3e7ed', tolerances: [CLEARANCE],
    print: onBed('-x', 'bed', { ...SOLID, layer_mm: 0.16, brim_mm: 5 }),
    steps: [{ op: 'print', note: 'Its concave inside toward the bed, the tapered tip touching it: the visible skin prints on top, free of supports. The three stand-offs, the light platform and the inside of the skin print on supports from the bed; the brim holds the tip.' },
      { op: 'finish', note: 'Clear the three Ø3.4 bores and Ø6.3 head reliefs, remove supports and round every edge touching wiring. Trial-fit before sanding/priming the outer skin. Leave the stand-off contact faces and nut seats unpainted.' }],
    note: 'Use three M3 × 20 screws and the structural tibia side-loaded M3 nuts. Each nominal stack gives 2.4 mm full nut engagement and 0.8 mm tip protrusion. The outline uses sampled cubic curves; the main spherical skin has exact 2.4 mm normal thickness. The LED pocket takes a bare 5 mm × 16.67 mm strip pixel with a nominal 0.2 mm compatible adhesive bond line, plus two 2.5 mm mini ties through the real slots. A sleeved 4 mm-deep strip does not fit. Check the purchased pixel and lead insulation; no light output or engineering rating is inferred from this cover.',
    features: [
      curvedLayer(70, 67.6, { op: 'extrude', plane: 'YZ', offset: 0, height: 60, sketch: { type: 'polygon', points: shieldOutline() } }),
      ...FAIRING_MOUNTS.map(({ seat, head }): Feature => ({ op: 'cylinder', radius: 4.5, height: head[0] - seat[0], base: seat, axis: [1, 0, 0] })),
      ledSupport(),
      // Lead exits behind both real strip pads; keep the wiring inside the guard.
      ...[-56.667, -73.333].map((z) => drill(4.6, [34, 0, z], [-1, 0, 0], 6)),
      roundedWindow(5, 28, 2.4, 'cut'),
      ...FAIRING_MOUNTS.flatMap(({ head }) => [drill(3.4, [55, head[1], head[2]], [-1, 0, 0], 60), drill(6.3, head, [1, 0, 0], 20)]),
    ],
    ports: [
      ...FAIRING_MOUNTS.flatMap(({ seat, head }, i) => [facePort(`seat_${i + 1}`, seat, [-1, 0, 0]), screwSeat(`screw_${i + 1}`, head, [1, 0, 0])]),
      facePort('diffuser', datum.point, datum.normal.map((n) => -n) as Vec3, 'Nominal curved rear-flange datum; retain with removable adhesive'),
      facePort('led', LED, [1, 0, 0], 'Bare strip backing 0.2 mm above its printed adhesive seat; long direction −Z, width +Y'),
    ],
  };
}

function shinDiffuser(): PartInput {
  const datum = diffuserDatum();
  return {
    ...PRINTED, id: LEG_DETAIL.diffuser, name: 'T2 curved shin light diffuser', group: 'cover', fill: 1,
    description: 'Natural translucent PETG insert matching the guard curvature. A recessed 4.8 × 27.8 mm capsule fills the window; its wider curved rear flange locates it behind the skin. It diffuses the separately defined light pixel and remains a passive optical part.',
    color: '#eaf3fa',
    print: onBed('-y', 'bed', { ...SOLID, layer_mm: 0.12 }),
    steps: [{ op: 'print', note: 'Natural translucent PETG, on its side with the flange edge on the bed, so the visible face prints as a smooth wall; the window insert stands 1.6 mm proud of the flange edge on a small support. Verify translucency and fit with the actual printer and material. Avoid opaque primer on the light path.' },
      { op: 'finish', note: 'Remove the brim and burrs without thinning the retaining flange. Fit from inside the guard and retain the flange with small dots of removable neutral-cure silicone compatible with both printed materials.' }],
    note: 'Nominal side clearance is 0.1 mm and the front is recessed 0.2 mm radially. The rear flange is 8 mm wide and has a 0.1 mm radial clearance behind the guard. Test retention, heat and light distribution with the actual strip; this is not a waterproof or impact-rated light assembly.',
    features: [curvedLayer(69.8, 67.4, roundedWindow(4.8, 27.8, 2.3)), curvedLayer(67.5, 66.3, roundedWindow(8, 31, 3.9))],
    ports: [facePort('seat', datum.point, datum.normal, 'Rear flange locating datum in the matching guard')],
  };
}

export const legDetailParts = (): PartInput[] => [shinFairing(), shinDiffuser()];
