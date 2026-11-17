import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bounds } from '@core/types';
import { clipPlanes, fitBoardCamera, type Pcb3DView } from './boardCameraFit';

const shapes: { name: string; bounds: Bounds }[] = [
  { name: 'H1 with raised modules', bounds: { min: [-80, -50, -0.8], max: [80, 50, 30] } },
  { name: 'wide board', bounds: { min: [-500, -4, -3], max: [500, 4, 3] } },
  { name: 'portrait board', bounds: { min: [-4, -500, -3], max: [4, 500, 60] } },
  { name: 'square and tall components', bounds: { min: [-40, -40, -10], max: [40, 40, 120] } },
  { name: 'degenerate point', bounds: { min: [10, -20, 30], max: [10, -20, 30] } },
  { name: 'degenerate vertical line', bounds: { min: [10, -20, -300], max: [10, -20, 300] } },
  { name: 'degenerate planar line', bounds: { min: [10, -300, 30], max: [10, 300, 30] } },
];
const cases = shapes.flatMap(({ name, bounds }) => (['isometric', 'top', 'bottom'] as Pcb3DView[]).flatMap((view) => [1060 / 540, 0.35, 4].map((aspect) => ({ name, bounds, view, aspect }))));

describe('perspective board camera framing', () => {
  it.each(cases)('keeps all corners inside the frustum: $name / $view / aspect $aspect', ({ bounds, view, aspect }) => {
    const original = structuredClone(bounds), fit = fitBoardCamera(bounds, view, 38, aspect);
    const camera = new PerspectiveCamera(38, aspect, fit.near, fit.far);
    camera.up.set(0, 0, 1); camera.position.copy(fit.position); camera.lookAt(fit.target); camera.updateMatrixWorld();
    expect([...fit.position.toArray(), fit.near, fit.far].every(Number.isFinite)).toBe(true);
    expect(fit.near).toBeGreaterThan(0); expect(fit.far).toBeGreaterThan(fit.near);
    for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
      const ndc = new Vector3(x, y, z).project(camera);
      expect(Math.abs(ndc.x)).toBeLessThanOrEqual(1 / 1.1 + 0.00001);
      expect(Math.abs(ndc.y)).toBeLessThanOrEqual(1 / 1.1 + 0.00001);
      expect(ndc.z).toBeGreaterThan(-1); expect(ndc.z).toBeLessThan(1);
    }
    expect(bounds).toEqual(original);
  });

  it('frames H1 more closely than the old sphere estimate without sacrificing corner margins', () => {
    const bounds = shapes[0].bounds, aspect = 1060 / 540, fit = fitBoardCamera(bounds, 'top', 38, aspect);
    const radius = new Vector3(...bounds.max).sub(new Vector3(...bounds.min)).length() / 2;
    const oldDistance = radius / Math.sin(38 * Math.PI / 360) * 1.15;
    expect(fit.position.distanceTo(fit.target)).toBeLessThan(oldDistance / 1.45);
  });

  it('keeps the whole board between its clipping planes however far it is zoomed out or in', () => {
    const radius = 95;
    for (const distance of [5, 60, 250, 900, 4000, 40000]) {
      const { near, far } = clipPlanes(distance, radius);
      // Nothing of the board is beyond the far plane or in front of the near one, from any direction.
      expect(far, `far at ${distance}`).toBeGreaterThanOrEqual(distance + radius);
      if (distance > radius) expect(near, `near at ${distance}`).toBeLessThanOrEqual(distance - radius);
      expect(near).toBeGreaterThan(0);
      expect(far / near).toBeLessThan(1e5);
    }
  });
});
