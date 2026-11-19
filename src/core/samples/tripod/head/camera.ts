import type { Feature } from '../../../solid';
import type { PartInput } from '../../hexapod/parts';
import { block, drill, facePort } from '../../hexapod/kit';
import { BAND_Z, CAMERA, COLORS } from '../dims';
import { HEAD_PART, M3_CLEAR, PRINTED, SOLID, onBed, print, screw } from './shared';

const lensZ = CAMERA.opticalZ - BAND_Z;
const boardZ = CAMERA.z - BAND_Z;
const cameraHoles = [[-10.5, -9.93], [10.5, -9.93], [-10.5, 2.57], [10.5, 2.57]];
const axialRing = (inside: number, outside: number, from: number, to: number, z = lensZ): Extract<Feature, { op: 'body' }> => ({
  op: 'body', features: [
    { op: 'cylinder', radius: outside, height: to - from, base: [from, 0, z], axis: [1, 0, 0] },
    { op: 'cylinder', radius: inside, height: to - from + 2, base: [from - 1, 0, z], axis: [1, 0, 0], mode: 'cut' },
  ],
});

export function cameraCassette(): PartInput {
  return {
    ...PRINTED, id: HEAD_PART.cameraMount, name: 'T2 camera cassette and stepped bezel', group: 'structure', color: COLORS.collar,
    description: 'A bolted camera tower with a real Camera Module 3 hole pattern and a prominent stepped black lens bezel. Two base feet fasten to the underbody frame, holding the camera independently of the white cover. A 16 mm rear bore clears the sensor housing, and a 10 mm front optical stop masks the PCB around the actual lens; the back remains open for its CSI ribbon.',
    print: onBed('+x', 'everywhere'),
    steps: print('Face down: the lens bezel on the bed, so its stepped rings print flat and concentric and the camera M2 holes print round. The tower front behind the bezel prints on supports in the gap between them. Deburr the optical bore, M2 holes and ribbon path. Fit the camera before the body panel.'),
    tolerances: [M3_CLEAR, { feature: 'hole', diameter: 2.2, fit: 'H12', note: 'Camera M2 clearance' }],
    note: 'This is a printed polymer bezel with a machined visual language; it is not claimed to be metal. Check focus, the actual camera cable bend and field of view with the selected camera variant before sealing the head.',
    features: [
      ...[-15, 15].map((y) => block([94, 102.5], [y - 3, y + 3], [0, 3])),
      ...[-1, 1].map((s) => block([96, 98], s > 0 ? [12, 18] : [-18, -12], [0, 29.5])),
      block([94, 98], [-18, 18], [6, 29.5]),
      block([93, 99], [-9, 9], [5, boardZ - 5.8], 'cut'),
      ...cameraHoles.map(([u, v]): Feature => ({ op: 'cylinder', radius: 2, height: 3.5, base: [97.5, u, boardZ + v], axis: [1, 0, 0] })),
      ...[-1, 1].map((s) => block([97, 106], s > 0 ? [16, 20] : [-20, -16], [lensZ - 2, lensZ + 2])),
      axialRing(8, 21, 104.8, 108), axialRing(8, 22, 108, 110), axialRing(5, 8, 107.5, 110),
      { ...axialRing(15, 17, 109, 111), mode: 'cut' },
      ...cameraHoles.map(([u, v]) => drill(2.2, [102, u, boardZ + v], [-1, 0, 0], 9)),
      ...[-15, 15].map((y) => drill(3.4, [100, y, 4], [0, 0, -1], 5)),
      ...[-15, 15].map((y) => drill(6.3, [100, y, 3], [0, 0, 1], 10)),
    ],
    ports: [
      ...[-15, 15].flatMap((y, i) => [facePort(`seat_${i + 1}`, [100, y, 0], [0, 0, -1]), screw(`screw_${i + 1}`, [100, y, 3], [0, 0, 1])]),
      facePort('camera', [CAMERA.radius, 0, boardZ], [1, 0, 0]),
      facePort('bezel_trim', [109.1, 16, lensZ], [1, 0, 0]),
    ],
  };
}

export function bezelInsert(): PartInput {
  return {
    ...PRINTED, fill: 1, id: HEAD_PART.bezelInsert, name: 'T2 lens bezel trim ring', group: 'cover', color: '#9ba6b0',
    description: 'A thin metallic-colour polymer ring located in the bezel face groove, framing the real optical opening. It has no optical or structural function.',
    print: onBed('+x', 'none', SOLID),
    steps: [{ op: 'print', note: 'Metallic-colour PETG, flat with its visible face on the bed. Retain in the bezel groove with removable adhesive.' }],
    features: [axialRing(15.1, 16.9, 109.1, 110)],
    ports: [facePort('seat', [109.1, 16, lensZ], [-1, 0, 0])],
  };
}
