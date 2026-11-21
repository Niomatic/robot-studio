import { expect, it } from 'vitest';
import type { FaceInfo } from '@core/solid';
import { drillPosition } from './drillPosition';

it('uses the actual machining plane normal for a hole on an angled face', () => {
  const face: FaceInfo = { kind: 'plane', axis: [0, .6, .8], center: [0, 3, 4], area_mm2: 12 };
  expect(drillPosition(face, [2, 3, 4], [.001, .59, .81])).toEqual({ at: [2, 3, 4], axis: [0, -.6, -.8] });
});

it('takes cylindrical entry from its true surface and drills toward the material on either side', () => {
  const shaft: FaceInfo = { kind: 'cylinder', axis: [1, 0, 0], center: [2, 0, 0], radius: 5, area_mm2: 15 };
  expect(drillPosition(shaft, [4, 2.94, 3.92], [0, .61, .79])).toEqual({ at: [4, 3, 4], axis: [0, -.6, -.8] });
  expect(drillPosition({ ...shaft, hole: true }, [4, 2.94, 3.92], [0, -.61, -.79]).axis).toEqual([0, .6, .8]);
});
