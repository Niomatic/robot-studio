import { expect, it } from 'vitest';
import type { Topology } from '@core/solid';
import { finishDimension } from './finishDimension';

it('measures a selected edge perpendicular to its tangent along the adjacent face', () => {
  const topology: Topology = {
    faces: [{ kind: 'plane', area_mm2: 20, center: [4, 2, 8], axis: [0, 0, 1] }],
    edges: [{ kind: 'line', start: [0, 0, 8], end: [8, 0, 8], length_mm: 8, pickPoint: [4, 0, 8] }],
    faceEdges: [[0]], faceRanges: [], edgeRanges: [], indices: 0,
  };
  const grip = finishDimension(topology, 0)!;
  expect(grip.origin).toEqual([4, 0, 8]);
  expect(grip.axis[1]).toBe(1);
  expect(finishDimension(topology, -1)).toBeNull();
});
