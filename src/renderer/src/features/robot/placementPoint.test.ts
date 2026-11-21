import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placementPoint } from './placementPoint';

const rect = { left: 20, top: 30, width: 600, height: 400 };

describe('the part placement point', () => {
  it.each([new PerspectiveCamera(45, 1.5, 1, 1000), new OrthographicCamera(-60, 60, 40, -40, 1, 1000)])('keeps the part center under the pointer as the view shifts', (camera) => {
    const target = new Vector3(40, 30, 20);
    const offset = new Vector3(10, -8, 7);
    camera.position.set(250, 138, 150);
    camera.lookAt(target);
    camera.setViewOffset(600, 400, -80, 0, 600, 400);
    const point = placementPoint(camera, target, 285, 191, rect, offset)!;
    const projected = new Vector3(...point).add(offset).project(camera);
    expect((projected.x + 1) * 300 + rect.left).toBeCloseTo(285, 2);
    expect((1 - projected.y) * 200 + rect.top).toBeCloseTo(191, 2);
  });

  it('rejects pointers outside the view', () => {
    expect(placementPoint(new PerspectiveCamera(), new Vector3(), 0, 0, rect, new Vector3())).toBeNull();
  });
});
