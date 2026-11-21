import { expect, it } from 'vitest';
import type { Feature } from '../solid';
import { featureThreads } from './featureThreads';

it('takes thread callouts with the body when it is rotated and translated', () => {
  const tap: Feature = { op: 'hole', diameter: 3, at: [2, 0, 4], profile: { type: 'tapped', thread: 'M3', depth: 5 } };
  const features: Feature[] = [
    { op: 'body', features: [tap, { op: 'translate', by: [2, 0, 0] }] },
    { op: 'body', mode: 'cut', features: [tap] },
    { op: 'rotate', angle: 90 },
    { op: 'translate', by: [1, 2, 3] },
  ];
  expect(featureThreads(features)).toEqual([{ feature: 'hole', diameter: 3, near: [1, 6, 7], thread: 'M3', thread_depth: 5 }]);
  expect(tap.at).toEqual([2, 0, 4]);
});
