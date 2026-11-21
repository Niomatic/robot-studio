import { expect, it } from 'vitest';
import type { Feature, Sketch } from '@core/solid';
import type { Bounds } from '@core/types';
import { makeProfileFeature } from './profileFeature';

const box: Bounds = { min: [-25, -8, 4], max: [25, 8, 10] };
const body: Feature[] = [{ op: 'box', size: [50, 16, 6], center: [0, 0, 7] }];
const profile: Sketch = { type: 'rect', width: 4, height: 3, at: [1, 2] };

it('applies the drawn profile at the face of the selected plane, cutting toward the body', () => {
  expect(makeProfileFeature('cut', 'XY', profile, body, box, false)).toMatchObject({ sketch: profile, mode: 'cut', plane: 'XY', offset: 10, height: -6 });
  expect(makeProfileFeature('extrude', 'XZ', profile, body, box, false)).toMatchObject({ sketch: profile, plane: 'XZ', offset: 8, height: 8 });
  expect(makeProfileFeature('extrude', 'YZ', profile, [], box, false)).toMatchObject({ plane: 'YZ', offset: 0 });
});

it('uses the drawn cutter at the laser sheet thickness and constrains a lathe sketch to XZ', () => {
  const sheet: Feature[] = [{ op: 'extrude', plane: 'XY', sketch: profile, offset: 5, height: 2 }];
  expect(makeProfileFeature('cut', 'XY', profile, sheet, box, true)).toMatchObject({ sketch: profile, height: 2, offset: 5, mode: 'cut' });
  expect(makeProfileFeature('revolve', 'XZ', profile, [], box, false)).toMatchObject({ op: 'revolve', sketch: profile });
  expect(() => makeProfileFeature('revolve', 'XY', profile, [], box, false)).toThrow('XZ');
});
