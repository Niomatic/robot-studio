import type { Feature } from '../../../solid';
import type { Vec2 } from '../../../types';
import type { PartInput } from '../../hexapod/parts';
import { block, drill, facePort } from '../../hexapod/kit';
import { COLORS, polar } from '../dims';
import { LIGHTING } from '../lighting';
import { HEAD_PART, M3_CLEAR, PRINTED, SOLID, onBed, print, radialBar, sector, screw } from './shared';

const INNER_OFFSET = 2.4 * Math.sqrt(1 + .175 ** 2);
export const BAR_ROWS = [17, 25];
export const BAR_ANGLES = [-20.5, 20.5];
export const barRadius = (z: number) => 108 - .175 * z;
const panelProfile: Vec2[] = [[108, 0], [101, 40], [101 - INNER_OFFSET, 40], [108 - INNER_OFFSET, 0]];

export function bandPanel(): PartInput {
  const holes = [-20, 20].map((a) => polar(100, a));
  return {
    ...PRINTED, fill: 1, id: HEAD_PART.band, name: 'T2 lower body armour panel', group: 'cover', color: COLORS.cover,
    description: 'A tapered 60 degree body panel, one of five interchangeable plain panels plus the camera panel. Real 2.4 mm wall, 1.2 degree service seams and two lower M3 fasteners; the upper locating lip sits below the removable status ring.',
    print: onBed('-z', 'none', SOLID),
    steps: print('Upright on its lower rim; the two mounting tabs lie on the bed with it, and the 10 degree taper needs no support. Trial-fit the panel on the lower collar before painting.'), tolerances: [M3_CLEAR],
    features: [sector(panelProfile), ...[-20, 20].map((a) => radialBar(a, 96, 107.7, 10, [0, 3])), ...holes.map((p) => drill(3.4, [...p, 4], [0, 0, -1], 5))],
    ports: holes.flatMap((p, i) => [facePort(`seat_${i + 1}`, [...p, 0], [0, 0, -1]), screw(`screw_${i + 1}`, [...p, 3], [0, 0, 1])]),
  };
}

export function cameraBandPanel(): PartInput {
  const base = bandPanel();
  const lightCuts: Feature[] = BAR_ROWS.flatMap((z) => BAR_ANGLES.map((a): Feature => {
    const r = barRadius(z), angle = 27 / r * 180 / Math.PI;
    return { op: 'body', mode: 'cut', features: [sector([[r - 2.275, z - 2.5], [112, z - 2.5], [112, z + 2.5], [r - 2.275, z + 2.5]], angle), { op: 'rotate', angle: a }] };
  }));
  const backStops: Feature[] = BAR_ROWS.flatMap((z) => BAR_ANGLES.map((a): Feature => {
    const r = barRadius(z), angle = 31 / r * 180 / Math.PI;
    return { op: 'body', features: [sector([[r - 3.775, z - 3.5], [r - 2.275, z - 3.5], [r - 2.275, z + 3.5], [r - 3.775, z + 3.5]], angle), { op: 'rotate', angle: a }] };
  }));
  return {
    ...base, id: HEAD_PART.frontCover, name: 'T2 camera and front light panel',
    print: onBed('-z', 'bed', SOLID),
    steps: print('Upright on its lower rim, as the plain panels. The inside bridge behind the bezel and the tops of the camera and light windows print on supports from the bed. Trial-fit the panel on the lower collar before painting.'),
    description: 'Front frustum panel with a real camera cassette opening and four curved light windows. Each light has an internal adhesive seat for one short NeoPixel segment; the cassette remains bolted to the frame when this panel is removed.',
    features: [
      ...base.features, block([90, 112], [-13.2, 13.2], [5, 30.5], 'cut'),
      { op: 'cylinder', radius: 22.3, height: 14, base: [98, 0, 20], axis: [1, 0, 0], mode: 'cut' },
      ...lightCuts, ...backStops,
      ...BAR_ROWS.flatMap((z) => BAR_ANGLES.flatMap((a) => [-1, 1].map((side) => {
        const normal = polar(1, a), tangent = polar(1, a + 90), radius = barRadius(z) - 2.275;
        return drill(4.8, [(radius + .3) * normal[0] + side * LIGHTING.pitch_mm / 2 * tangent[0], (radius + .3) * normal[1] + side * LIGHTING.pitch_mm / 2 * tangent[1], z], [-normal[0], -normal[1], 0], 7);
      }))),
      // The inside bridge joins both sides behind the bezel without crossing the lens or camera board.
      block([94, 98], [-25, 25], [38, 40]),
    ],
    ports: [
      ...base.ports,
      ...BAR_ROWS.flatMap((z, i) => BAR_ANGLES.map((a, j) => facePort(`light_${i * 2 + j + 1}`, [...polar(barRadius(z) - 2.275, a), z], [...polar(1, a), 0], 'Adhesive seat for a single-pixel flex strip, long axis tangential, width vertical.'))),
      ...BAR_ROWS.flatMap((z, i) => BAR_ANGLES.map((a, j) => facePort(`diffuser_${i * 2 + j + 1}`, [...polar(barRadius(z) + .1, a), z], [...polar(1, a), 0]))),
    ],
  };
}

export function lightDiffuser(row: number): PartInput {
  const z = BAR_ROWS[row], r = barRadius(z), angle = 26.8 / r * 180 / Math.PI;
  return {
    ...PRINTED, fill: 1, id: row === 0 ? HEAD_PART.diffuserLower : HEAD_PART.diffuserUpper, name: `T2 front light diffuser, row ${row + 1}`, group: 'cover', color: '#e5f0ed',
    description: 'A curved translucent-PETG lens over one real pixel segment, following the body frustum. The lens has a service clearance in the light window and is retained with removable clear silicone. Optical uniformity is a prototype test, not a claimed rating.',
    print: onBed('-z', 'none', SOLID),
    steps: [{ op: 'print', note: 'Translucent natural PETG, on its lower long edge. Polish only the outer surface. Test light diffusion on a coupon first.' }],
    note: 'Apply removable clear silicone at the perimeter clearance only, leaving the LED and its solder joints free. The rendering colour does not prove light transmission or an IP rating.',
    features: [sector([[r + .1 + .175 * 2.4, z - 2.4], [r + .9 + .175 * 2.4, z - 2.4], [r + .9 - .175 * 2.4, z + 2.4], [r + .1 - .175 * 2.4, z + 2.4]], angle)],
    ports: [facePort('seat', [r + .1, 0, z], [-1, 0, 0])],
  };
}
