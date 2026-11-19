import type { Feature } from '../../../solid';
import type { PartInput } from '../../hexapod/parts';
import { block, drill, facePort } from '../../hexapod/kit';
import { CAGE_POSTS, COLORS, COVER_ANGLES, COVER_POSTS, PANEL_YAWS, polar } from '../dims';
import { HEAD_PART, M3_CLEAR, PRINTED, onBed, print, radialBar, ring, screw } from './shared';

export function lowerCollar(): PartInput {
  const bandHoles = PANEL_YAWS.flatMap((a) => [-20, 20].map((d) => polar(100, a + d)));
  return {
    ...PRINTED, id: HEAD_PART.collar, name: 'T2 ventilated underbody frame', group: 'cover', color: COLORS.collar,
    description: 'A bolted lower frame with a vented black skirt, twelve independent body-panel seats and six internal cage columns. The camera cassette has its own two bolted feet. Its skirt is a real hollow part, not a picture of vents.',
    print: onBed('+z', 'bed'),
    steps: print('Upside down: the flat top of the ring and its twelve arms on the bed, so the arms need no support and the skirt rises from the ring. Only the short ledge beside the camera opening prints on a support from the bed. Clean the vent slots and all M3 passages. Minimum clear bed diameter 218 mm.'),
    tolerances: [M3_CLEAR],
    features: [
      ring(104, 108, -6, 0), ring(98, 108, 0, 6),
      ...COVER_ANGLES.map((a) => radialBar(a, 77, 104, 12, [0, 6])),
      ...PANEL_YAWS.map((a) => radialBar(a + 30, 77, 104, 12, [0, 6])),
      ...[-15, 15].map((y) => block([94, 103], [y - 4, y + 4], [0, 6])),
      ...COVER_POSTS.map((p) => drill(3.4, [...p, 7], [0, 0, -1], 8)),
      ...CAGE_POSTS.map((p) => drill(3.4, [...p, 7], [0, 0, -1], 8)),
      ...bandHoles.map((p) => drill(3.4, [...p, 7], [0, 0, -1], 8)),
      ...[-15, 15].map((y) => drill(3.4, [100, y, 7], [0, 0, -1], 8)),
      ...Array.from({ length: 48 }, (_, i): Feature => ({ op: 'body', mode: 'cut', features: [block([103, 110], [-1.1, 1.1], [-4, -0.8]), { op: 'rotate', angle: i * 7.5 }] })),
      { op: 'cylinder', radius: 22.3, height: 10, base: [103, 0, 26], axis: [1, 0, 0], mode: 'cut' },
      ...[-20, 20].flatMap((y) => [
        block([105, 110], [y - 4, y + 4], [.5, 4.5], 'cut'),
        block([94, 97], [y - 4, y + 4], [-.5, 6.5], 'cut'),
        drill(3.4, [109, y, 2.5], [-1, 0, 0], 15),
      ]),
      ...[-6.35, 6.35].map((y) => drill(5.2, [109, y, .302], [-1, 0, 0], 5)),
    ],
    ports: [
      ...COVER_POSTS.flatMap((p, i) => [facePort(`post_${i + 1}`, [...p, 0], [0, 0, -1]), screw(`support_screw_${i + 1}`, [...p, 6], [0, 0, 1])]),
      ...CAGE_POSTS.flatMap((p, i) => [facePort(`column_${i + 1}`, [...p, 6], [0, 0, 1]), screw(`column_screw_${i + 1}`, [...p, 0], [0, 0, -1])]),
      ...PANEL_YAWS.flatMap((_, i) => [-20, 20].map((_, j) => facePort(`band_${i + 1}_${j + 1}`, [...bandHoles[i * 2 + j], 6], [0, 0, 1]))),
      ...[-15, 15].map((y, i) => facePort(`camera_${i + 1}`, [100, y, 6], [0, 0, 1])),
      ...[-20, 20].map((y, i) => facePort(`range_${i + 1}`, [105, y, 2.5], [1, 0, 0])),
    ],
  };
}

export function fixedHub(): PartInput {
  const bolts = [0, 120, 240].map((a) => polar(20, a));
  return {
    ...PRINTED, id: HEAD_PART.hub, name: 'T2 fixed power and data conduit hub', group: 'structure', color: COLORS.collar,
    description: 'Nonrotating hollow conduit below the upper chassis. Its bolted flange and two outside ribs support a 12 mm cable passage; it is not a slip ring or an electrical connector. Cables, grommet and strain relief are selected separately.',
    print: onBed('+z'),
    steps: print('Upside down, on its flange with the tube pointing upward. Deburr the cable bore and fit a soft edge grommet before routing conductors.'), tolerances: [M3_CLEAR],
    features: [ring(6, 16, -27, -3), ring(6, 23, -3, 0), ring(6, 17.5, -24, -21), ring(6, 17.5, -13, -10), ...bolts.map((p) => drill(3.4, [...p, 1], [0, 0, -1], 5))],
    ports: [facePort('top', [0, 0, 0], [0, 0, 1]), ...bolts.map((p, i) => screw(`screw_${i + 1}`, [...p, 0], [0, 0, 1]))],
  };
}
