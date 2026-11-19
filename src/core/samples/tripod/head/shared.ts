import type { Feature } from '../../../solid';
import type { MechPort, PrintDown, PrintSettings, PrintSupports, Vec2, Vec3 } from '../../../types';
import type { PartInput } from '../../hexapod/parts';
import { block } from '../../hexapod/kit';

export const HEAD_PART = {
  collar: 'tripod-t2.collar',
  band: 'tripod-t2.body-panel',
  frontCover: 'tripod-t2.dome-sector-camera',
  upperRing: 'tripod-t2.upper-ring',
  cover: 'tripod-t2.dome-sector',
  diffuserRoof: 'tripod-t2.dome-sector-diffuser',
  statusDiffuser: 'tripod-t2.status-ring-diffuser',
  crown: 'tripod-t2.crown',
  cameraMount: 'tripod-t2.camera-cassette',
  bezelInsert: 'tripod-t2.lens-bezel-insert',
  diffuserLower: 'tripod-t2.front-diffuser-1',
  diffuserUpper: 'tripod-t2.front-diffuser-2',
  hub: 'tripod-t2.power-data-hub',
} as const;

export const PRINTED = { material: 'PETG', process: '3d-print', tolerance: 'c', finish: 'as printed', fill: 0.6 } as const;
export const M3_CLEAR = { feature: 'hole', diameter: 3.4, fit: 'H13', note: 'M3 clearance; verify the printed coupon before assembly.' } as const;
/** How T2's structural prints are made; each part adds the face on its bed, chosen from its solid, and whether it needs supports. */
const PRINT: PrintSettings = { layer_mm: 0.2, walls: 5, infill: 0.4, pattern: 'gyroid' };
export const onBed = (down: PrintDown, supports: PrintSupports = 'none', more: PrintSettings = {}): PrintSettings => ({ down, ...PRINT, supports, ...more });
/** A thin skin or a lens is printed solid. */
export const SOLID: PrintSettings = { infill: 1 };
/** The print — what its numbers do not say — and the clean-up after it. */
export const print = (note: string): PartInput['steps'] => [{ op: 'print', note }, { op: 'deburr', note: 'Remove support and clean the clearance holes; retain the locating surfaces.' }];
export const ring = (r0: number, r1: number, z0: number, z1: number, angle = 360): Extract<Feature, { op: 'revolve' }> => ({
  op: 'revolve', sketch: { type: 'polygon', points: [[r0, z0], [r1, z0], [r1, z1], [r0, z1]] }, angle,
});
export const radialBar = (angle: number, r0: number, r1: number, width: number, z: readonly [number, number]): Feature => ({
  op: 'body', features: [block([r0, r1], [-width / 2, width / 2], z), { op: 'rotate', angle }],
});
export const sector = (profile: Vec2[], angle = 58.8): Feature => ({
  op: 'body', features: [{ op: 'revolve', sketch: { type: 'polygon', points: profile }, angle }, { op: 'rotate', angle: -angle / 2 }],
});
export const screw = (id: string, position: Vec3, axis: Vec3, diameter = 3): MechPort => ({ id, kind: 'hole', position, axis, diameter });
