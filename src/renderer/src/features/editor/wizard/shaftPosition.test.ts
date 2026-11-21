import { expect, it, vi } from 'vitest';
import type { Topology } from '@core/solid';
import { shaftPosition } from './shaftPosition';

vi.mock('@/state/api', () => ({ client: { onStatus: () => () => undefined, isOpen: false } }));

const topology: Topology = {
  faces: [
    { kind: 'cylinder', center: [3, 0, 0], axis: [1, 0, 0], area_mm2: 150, hole: false, radius: 3, rims: [[-1, 0, 0], [7, 0, 0]] },
    { kind: 'plane', center: [7, 0, 0], axis: [1, 0, 0], area_mm2: 28 },
    { kind: 'cylinder', center: [3, 0, 0], axis: [1, 0, 0], area_mm2: 80, hole: true, radius: 1 },
  ],
  faceRanges: [[0, 3], [3, 3], [6, 3]], indices: 9, edges: [], edgeRanges: [],
};

it('selects the near end of a shaft and points down its usable length', () => {
  expect(shaftPosition(topology, 0, [0, 3, 0])).toMatchObject({ at: [-1, 0, 0], axis: [1, 0, 0], available: 8, diameter: 6 });
  expect(shaftPosition(topology, 1, [7, 1, 0])).toMatchObject({ at: [7, 0, 0], axis: [-1, 0, 0] });
  expect(shaftPosition(topology, 1, [7, 8, 0])).toBeNull();
  expect(shaftPosition(topology, 2, [7, 1, 0])).toBeNull();
});
