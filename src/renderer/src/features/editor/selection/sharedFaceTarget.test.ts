import { describe, expect, it } from 'vitest';
import { hexapodParts, PART } from '@core/samples/hexapod/parts';
import type { Feature } from '@core/solid';
import { sharedFaceTarget } from './sharedFaceTarget';

describe('choosing a contributor under a shared-face click', () => {
  const boxes: Feature[] = [{ op: 'box', size: [12, 10, 4] }, { op: 'box', size: [12, 10, 4], center: [10, 0, 0] }];

  it('selects the box actually under the hit and preserves the primary across overlap', () => {
    expect(sharedFaceTarget(boxes, [[0], [1]], [-5, 0, 2])).toEqual([0]);
    expect(sharedFaceTarget(boxes, [[0], [1]], [15, 0, 2])).toEqual([1]);
    expect(sharedFaceTarget(boxes, [[0], [1]], [5, 0, 2])).toEqual([0]);
    expect(sharedFaceTarget(boxes, [[0], [1]], [50, 0, 2])).toEqual([0]);
  });

  it('reads the selected coordinates back through both local and enclosing placements', () => {
    const list: Feature[] = [
      { op: 'body', features: [...boxes, { op: 'rotate', angle: 90, about: [1, 0, 0] }] },
      { op: 'translate', by: [6, 2, 3] },
    ];
    expect(sharedFaceTarget(list, [[0, 0], [0, 2], [1], [0, 1]], [7, 16, 5])).toEqual([0, 1]);
  });

  it('picks the Tibia blade on the lower part of its merged side and the flange above', () => {
    const tibia = hexapodParts().find((part) => part.id === PART.tibia)!.features;
    const owners = [[0], [2], [3], [11]];
    expect(sharedFaceTarget(tibia, owners, [5, -5, -88])).toEqual([11]);
    expect(sharedFaceTarget(tibia, owners, [0, -5, 10])).toEqual([0]);
  });

  it('uses the actual rounded corner, axial extents, and concavity of source profiles', () => {
    const list: Feature[] = [
      { op: 'cylinder', base: [0, 1, 0], axis: [0, 2, 0], radius: 3, height: 2 },
      { op: 'extrude', plane: 'XZ', offset: 2, height: -3, sketch: { type: 'rect', width: 10, height: 10, radius: 2 } },
      { op: 'extrude', plane: 'YZ', offset: 1, height: 5, sketch: { type: 'polygon', points: [[0, 0], [10, 0], [10, 1], [2, 1], [2, 8], [0, 8]] } },
      { op: 'box', size: [30, 30, 30] },
    ];
    const owners = [[0], [1], [2], [3]];
    expect(sharedFaceTarget(list, owners, [0, 3, 0])).toEqual([0]);
    expect(sharedFaceTarget(list, owners, [0, -1, 3])).toEqual([1]);
    expect(sharedFaceTarget(list, owners, [5, 2, 4.9])).toEqual([2]);
    expect(sharedFaceTarget(list, owners, [5, 5, 5])).toEqual([3]);
  });

  it('preserves the primary when a STEP source could occupy the same region', () => {
    expect(sharedFaceTarget([{ op: 'step', asset: 'demo.step' }, boxes[0]], [[0], [1]], [0, 0, 2])).toEqual([0]);
  });

  it('picks the bulging spline extrude beyond the polygon of its fit points', () => {
    const list: Feature[] = [
      { op: 'extrude', height: 4, sketch: { type: 'spline', points: [[-5,-5],[5,-5],[5,5],[-5,5]] } },
      { op: 'box', center: [0, 0, 2], size: [14, 14, 4] },
    ];
    expect(sharedFaceTarget(list, [[0],[1]], [0, 6, 4])).toEqual([0]);
    expect(sharedFaceTarget(list, [[0],[1]], [0, 6.5, 4])).toEqual([1]);
  });

  it('normalizes an oblique cylinder axis and rejects coplanar hits outside its circular end', () => {
    const list: Feature[] = [{ op: 'cylinder', axis: [2, 2, 0], radius: 2, height: 10 }, { op: 'box', size: [30, 30, 30] }];
    const end = Math.SQRT1_2 * 10;
    expect(sharedFaceTarget(list, [[0], [1]], [end, end, 1])).toEqual([0]);
    expect(sharedFaceTarget(list, [[0], [1]], [end, end, 3])).toEqual([1]);
  });
});
