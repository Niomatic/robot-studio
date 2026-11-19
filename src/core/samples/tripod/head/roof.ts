import type { Feature } from '../../../solid';
import type { PartInput } from '../../hexapod/parts';
import { block, drill, facePort, roundZ } from '../../hexapod/kit';
import { CAGE_POSTS, COLORS, PANEL_YAWS, ROOF_HEIGHT, polar } from '../dims';
import { HEAD_PART, M3_CLEAR, PRINTED, SOLID, onBed, print, radialBar, ring, screw } from './shared';

export function upperRing(): PartInput {
  const roofHoles = PANEL_YAWS.flatMap((a) => [-20, 20].map((d) => polar(96, a + d)));
  return {
    ...PRINTED, id: HEAD_PART.upperRing, name: 'T2 status ring and roof rail', group: 'cover', color: COLORS.collar,
    description: 'Six-column roof rail with an exposed adhesive seat for the sourced 38-pixel light strip. Its 100.65 mm outside radius leaves a nominal 0.225 mm adhesive bond line behind the PCB inner face, without hiding the LEDs behind opaque plastic. The twelve roof screws have real through holes.',
    print: onBed('-z'),
    steps: print('Flat, the ring and its arms on the bed; nothing needs support, so the light-strip seat stays clean. Fit the strip after finishing and leave its service seam accessible.'), tolerances: [M3_CLEAR],
    note: 'The LED strip neutral radius is 101 mm and its 633.333 mm length leaves approximately 1.27 mm service gap. Use a nominal 0.225 mm radial adhesive bond line; verify the reel dimensions and adhesive system. The 8.4 mm rear service opening lets both flex-strip leads turn inward without crossing plastic. Secure their strain relief separately and keep adhesive off exposed pads. Do not bridge power pads with conductive trim.',
    features: [ring(94, 100.65, 0, 5), ...PANEL_YAWS.map((a) => radialBar(a + 30, 77, 98, 12, [0, 5])), ...CAGE_POSTS.map((p) => drill(3.4, [...p, 6], [0, 0, -1], 7)), ...roofHoles.map((p) => drill(3.4, [...p, 6], [0, 0, -1], 7)), block([-102, -90], [-4.2, 4.2], [-.5, 5.5], 'cut')],
    ports: [
      ...CAGE_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, 0], [0, 0, -1]), screw(`screw_${i + 1}`, [...p, 5], [0, 0, 1])]),
      ...PANEL_YAWS.flatMap((_, i) => [-20, 20].map((_, j) => facePort(`roof_${i + 1}_${j + 1}`, [...roofHoles[i * 2 + j], 5], [0, 0, 1]))),
      facePort('light_strip', [0, 0, 0], [0, 0, 1], 'The ring flex strip uses this same project frame and starts at the service seam.'),
      ...[0, 120, 240].map((yaw, i) => facePort(`diffuser_${i + 1}`, [...polar(99.8, yaw - 25), 5], [0, 0, 1], 'Adhesive datum: the diffuser ear starts 0.1 mm above this rail face.')),
    ],
  };
}

function roofSkin(): Feature {
  const centre = (101 ** 2 - 26 ** 2 - ROOF_HEIGHT ** 2) / (2 * ROOF_HEIGHT);
  const radius = Math.hypot(101, centre);
  return { op: 'body', features: [
    { op: 'sphere', radius, center: [0, 0, -centre] },
    { op: 'sphere', radius: radius - 2, center: [0, 0, -centre], mode: 'cut' },
    { op: 'body', features: [ring(0, radius + 1, 0, ROOF_HEIGHT, 58.8), { op: 'rotate', angle: -29.4 }], mode: 'intersect' },
  ] };
}

export function roofPanel(): PartInput {
  const bolts = [-20, 20].map((a) => polar(96, a));
  return {
    ...PRINTED, fill: 1, id: HEAD_PART.cover, name: 'T2 low-dome roof panel', group: 'cover', color: COLORS.cover,
    description: 'One of six interchangeable low spherical roof petals above the light ring. The exact concentric spherical faces preserve a 2 mm normal wall; two lower screws and one crown screw hold each independently removable panel.',
    print: onBed('-z', 'bed', SOLID),
    steps: print('On its lower rim and screw tabs. The inside of the dome and the crown tongue print on supports from the bed only, which keeps them off the outer spherical face. Trial-fit all six petals before painting.'), tolerances: [M3_CLEAR],
    features: [roofSkin(), ...[-20, 20].map((a) => radialBar(a, 92, 100.5, 9, [0, 3])), ...bolts.map((p) => drill(3.4, [...p, 4], [0, 0, -1], 5)), ...bolts.map((p) => drill(6.3, [...p, 3], [0, 0, 1], 12)), radialBar(0, 18, 27, 9, [ROOF_HEIGHT - 3, ROOF_HEIGHT]), drill(3.4, [21, 0, ROOF_HEIGHT + 1], [0, 0, -1], 6)],
    ports: [
      ...bolts.flatMap((p, i) => [facePort(`seat_${i + 1}`, [...p, 0], [0, 0, -1]), screw(`screw_${i + 1}`, [...p, 3], [0, 0, 1])]),
      facePort('crown', [21, 0, ROOF_HEIGHT], [0, 0, 1]),
    ],
  };
}

export function diffuserRoofPanel(): PartInput {
  const part = roofPanel();
  return {
    ...part, id: HEAD_PART.diffuserRoof, name: 'T2 roof petal with diffuser service notches',
    description: `${part.description} Two small outer-rim notches clear the status diffuser's adhesive ears; neither lower screw seat is altered.`,
    features: [...part.features, ...[-25, 25].map((a): Feature => ({ op: 'body', mode: 'cut', features: [radialBar(a, 98.6, 104.7, 5.6, [0, 1.4])] }))],
  };
}

export function crownCap(): PartInput {
  const bolts = PANEL_YAWS.map((a) => polar(21, a));
  return {
    ...PRINTED, fill: 1, id: HEAD_PART.crown, name: 'T2 bolted crown cap', group: 'cover', color: COLORS.collar,
    description: 'Six-screw crown cap joining the cosmetic roof tongues, with six open vent holes. Its screws and nuts are removable so a single roof petal can be serviced.',
    print: onBed('-z', 'none', SOLID),
    steps: print('Its underside on the bed.'), tolerances: [M3_CLEAR],
    features: [roundZ(29, [0, 0], [0, 3]), ...bolts.map((p) => drill(3.4, [...p, 4], [0, 0, -1], 5)), ...PANEL_YAWS.map((a) => drill(3.5, [...polar(9, a), 4], [0, 0, -1], 5))],
    ports: bolts.flatMap((p, i) => [facePort(`seat_${i + 1}`, [...p, 0], [0, 0, -1]), screw(`screw_${i + 1}`, [...p, 3], [0, 0, 1])]),
  };
}
