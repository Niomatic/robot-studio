import { expect, it } from 'vitest';
import { fitText, padBox, READABLE_PX, segmentLabel } from './netLabelModel';

it('fits a net name inside its pad or via and along its track, only where it can be read (brief 165)', () => {
  // A long name is held by the width, a short one by the height.
  expect(fitText('GND', 2, 2)).toBeCloseTo(.84, 2);
  expect(fitText('I2C_SDA', 2, 2)).toBeLessThan(.42);
  expect(padBox({ size: [2, 1], rotation: 90, shape: 'rect' }).map((v) => +v.toFixed(6))).toEqual([1, 2]);
  expect(padBox({ size: [1.7, 1.7], rotation: 30, shape: 'circle' })).toEqual([1.7, 1.7]);
  // A 1 mm track at 12 px/mm: written along it, upright.
  const along = segmentLabel([0, 0], [20, 0], 1, 'VBAT', 12)!;
  expect(along).toMatchObject({ at: [10, 0], angle: 0, size: .62 });
  expect(segmentLabel([20, 20], [0, 0], 1, 'VBAT', 12)!.angle).toBe(45);
  // Straight up the screen reads bottom to top.
  expect(segmentLabel([0, 0], [0, -20], 1, 'VBAT', 12)!.angle).toBe(-90);
  expect(segmentLabel([0, -20], [0, 0], 1, 'VBAT', 12)!.angle).toBe(-90);
  // Too far out to read, or too short to hold the name: nothing.
  expect(segmentLabel([0, 0], [20, 0], 1, 'VBAT', READABLE_PX / .62 - .1)).toBeNull();
  expect(segmentLabel([0, 0], [2, 0], 1, 'VBAT', 40)).toBeNull();
});
