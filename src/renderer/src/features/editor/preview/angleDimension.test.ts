import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { angleFrame, anglePoint, angularDrag, fittedAngle } from './angleDimension';

describe('direct angular dimensions', () => {
  it('revolves the XZ profile about the actual Z axis, including a profile on the negative X side', () => {
    const frame = angleFrame({ op: 'revolve', sketch: { type: 'rect', at: [-6, 5], width: 2, height: 4 } })!;
    expect(frame.spoke.x).toBeCloseTo(-7 * 1.12);
    expect(frame.center.z).toBeGreaterThanOrEqual(3);
    expect(anglePoint(frame, 90).y).toBeCloseTo(frame.spoke.x);
  });
  it('centres the angle ring on a translated oblique rotation axis', () => {
    const f = angleFrame({ op: 'rotate', axis: [1, 1, 2], about: [3, 4, 5], angle: -55 }, { min: [4, 7, 8], max: [9, 12, 11] })!;
    expect(f.spoke.dot(f.axis)).toBeCloseTo(0);
    expect(f.center.clone().sub(new Vector3(3, 4, 5)).cross(f.axis).length()).toBeLessThan(1e-8);
    expect(f.axis.length()).toBeCloseTo(1);
  });
  it('accumulates successive angular deltas through 180° and 360° in perspective', () => {
    const frame = angleFrame({ op: 'revolve', sketch: { type: 'circle', at: [8, 0], radius: 2 } })!;
    const camera = new PerspectiveCamera(35, 1.5, .1, 1000);
    camera.position.set(15, -35, 25); camera.lookAt(frame.center); camera.updateMatrixWorld();
    const rect = { left: 15, top: 45, width: 600, height: 400 };
    function point(degrees: number) {
      const p = anglePoint(frame, degrees).project(camera);
      return [rect.left + (1 + p.x) * 300, rect.top + (1 - p.y) * 200] as const;
    }
    const delta = angularDrag(camera, rect, frame, 174, ...point(174), .2);
    expect(delta(...point(-177))).toBeCloseTo(9);
    expect(delta(...point(-174))).toBeCloseTo(3);
    expect(delta(...point(-80))).toBeCloseTo(94);
    expect(delta(...point(5))).toBeCloseTo(85);
  });
  it('limits revolutions to one positive turn, allows arbitrary signed rotation and keeps angles independent of length units', () => {
    expect(fittedAngle('revolve', 400, 15)).toBe(360);
    expect(fittedAngle('revolve', -20, 1)).toBe(1);
    expect(fittedAngle('revolve', .002, 0)).toBe(.01);
    expect(fittedAngle('rotate', -22.6, 5)).toBe(-25);
    expect(fittedAngle('rotate', 720.25, 0)).toBe(720.25);
  });
});
