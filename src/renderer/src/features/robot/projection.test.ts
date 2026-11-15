import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { isParallel, makeCamera, standAt, standoff } from './projection';

const target = new Vector3(10, -20, 60);
const direction = new Vector3(1, -1.3, 0.9).normalize();
const HEIGHT = 800;

/** How many pixels a millimetre at the target takes on screen, up and down. */
function pixelsPerMm(camera: ReturnType<typeof makeCamera>): number {
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const a = target.clone().project(camera);
  const b = target.clone().add(up).project(camera);
  return ((b.y - a.y) * HEIGHT) / 2;
}

describe('the projections of the 3D view', () => {
  it('draws what is looked at equally large in both, from the same place', () => {
    const perspective = makeCamera('perspective', 1200, HEIGHT);
    const parallel = makeCamera('isometric', 1200, HEIGHT);
    expect(isParallel(perspective)).toBe(false);
    expect(isParallel(parallel)).toBe(true);
    standAt(perspective, target, direction, 640, HEIGHT);
    standAt(parallel, target, direction, 640, HEIGHT);
    expect(pixelsPerMm(parallel)).toBeCloseTo(pixelsPerMm(perspective), 6);
  });

  it('hands a view from one projection to the other and back without moving it', () => {
    const parallel = makeCamera('isometric', 1200, HEIGHT);
    standAt(parallel, target, direction, 640, HEIGHT);
    // Zooming a parallel camera changes its zoom, not where it stands.
    parallel.zoom *= 2;
    expect(standoff(parallel, target, HEIGHT)).toBeCloseTo(320, 6);
    const perspective = makeCamera('perspective', 1200, HEIGHT);
    standAt(perspective, target, direction, standoff(parallel, target, HEIGHT), HEIGHT);
    expect(standoff(perspective, target, HEIGHT)).toBeCloseTo(320, 6);
    expect(perspective.position.clone().sub(target).normalize().distanceTo(direction)).toBeLessThan(1e-9);
  });

  it('keeps a parallel camera far behind what it looks at, however close the view is', () => {
    const parallel = makeCamera('isometric', 1200, HEIGHT);
    standAt(parallel, target, direction, 30, HEIGHT);
    expect(parallel.position.distanceTo(target)).toBeGreaterThan(10000);
  });
});
