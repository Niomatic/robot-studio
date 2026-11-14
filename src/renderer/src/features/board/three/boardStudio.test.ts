import { expect, it } from 'vitest';
import { OrthographicCamera, Vector3 } from 'three';
import { boardStudio } from './studioRig';

it('keeps the review stage below underside parts and bounds its shadow rig for tiny or tall boards', () => {
  const rig = boardStudio({ min: [-80, -50, -16], max: [80, 50, 32] });
  expect(rig.center).toEqual([0, 0, 8]);
  expect(rig.floor).toBeLessThan(-16);
  expect(rig.extent).toBeGreaterThan(80);
  expect(rig.near).toBeGreaterThan(0);
  expect(rig.far).toBeGreaterThan(rig.span * 3);
  const tiny = boardStudio({ min: [0, 0, -.1], max: [1, 1, .1] });
  expect(tiny.span).toBe(20);
  const tall = boardStudio({ min: [0, 0, -5], max: [4, 4, 200] });
  expect(tall.span).toBe(205);
  expect(tall.center).toEqual([2, 2, 97.5]);
});

it('keeps outlying components inside the shadow view by aiming at the assembly center', () => {
  const bounds = { min: [-80, -50, -1], max: [1500, 50, 30] } as const;
  const rig = boardStudio({ min: [...bounds.min], max: [...bounds.max] });
  const camera = new OrthographicCamera(-rig.extent, rig.extent, rig.extent, -rig.extent, rig.near, rig.far);
  camera.position.set(...rig.keyPosition); camera.lookAt(new Vector3(...rig.center)); camera.updateMatrixWorld(true);
  for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
    const point = new Vector3(x, y, z).project(camera);
    expect(Math.abs(point.x)).toBeLessThan(1); expect(Math.abs(point.y)).toBeLessThan(1); expect(Math.abs(point.z)).toBeLessThan(1);
  }
});
