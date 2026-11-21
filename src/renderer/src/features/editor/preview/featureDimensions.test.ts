import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { dimensionStep, snapDimension } from './dimensionSnap';
import { axisDrag } from './dimensionProjection';
import { featureDimensions } from './featureDimensions';

describe('dimensional editing in model space', () => {
  it('moves either face of the box and holds its opposite face fixed', () => {
    const dims = featureDimensions({ op: 'box', size: [10, 12, 18], center: [5, 10, 20], mode: 'cut' });
    expect(dims.map((d) => d.label)).toEqual(['+X face', '-X face', '+Y face', '-Y face', '+Z face', '-Z face']);
    expect(dims[0].change(16)).toEqual({ op: 'box', size: [16, 12, 18], center: [8, 10, 20], mode: 'cut' });
    expect(dims[1].change(16)).toMatchObject({ size: [16, 12, 18], center: [2, 10, 20] });
    expect(dims[5].change(12)).toMatchObject({ size: [10, 12, 12], center: [5, 10, 23] });
    expect(featureDimensions({ op: 'box', size: [44, 32, 18] })[0].change(46.4)).toMatchObject({ center: [1.2, 0, 0] });
  });
  it('sizes a cylinder on its own oblique axis and from its actual fixed base', () => {
    const cylinder = { op: 'cylinder' as const, radius: 4, height: 10, axis: [0, 3, 4] as [number, number, number], base: [1, 2, 3] as [number, number, number] };
    const [h, r] = featureDimensions(cylinder);
    expect(h.origin).toEqual(cylinder.base);
    expect(new Vector3(...h.axis).length()).toBeCloseTo(1);
    expect(new Vector3(...h.axis).dot(new Vector3(...r.axis))).toBeCloseTo(0);
    expect(new Vector3(...r.origin).distanceTo(new Vector3(1, 8, 11))).toBeLessThan(1e-8);
    expect(h.change(12.1)).toEqual({ ...cylinder, height: 12.1 });
    expect(r.change(3.3)).toEqual({ ...cylinder, radius: 3.3 });
  });
  it('changes signed depth relative to the selected sketch plane while keeping the sketch', () => {
    const extrude = { op: 'extrude' as const, plane: 'YZ' as const, offset: 8, height: 4, sketch: { type: 'circle' as const, radius: 3 } };
    const [d] = featureDimensions(extrude, { min: [8, 12, 14], max: [12, 18, 20] });
    expect(d.origin).toEqual([8, 15, 17]);
    expect(d.axis).toEqual([1, 0, 0]);
    expect(d.change(-2.3)).toEqual({ ...extrude, height: -2.3 });
  });
  it('can return a moved body exactly to zero along one axis with the other axes preserved', () => {
    const [x] = featureDimensions({ op: 'translate', by: [-2, 5, 7] }, undefined, { min: [0, 0, 0], max: [10, 12, 20] });
    expect(x.origin).toEqual([10, 11, 17]);
    expect(x.zeroAllowed).toBe(true);
    expect(x.change(0)).toEqual({ op: 'translate', by: [0, 5, 7] });
  });
  it('measures shell thickness into the retained stock face and skips the removed opening', () => {
    const shell = { op: 'shell' as const, open: 'XY' as const, at: 8, thickness: 1 };
    const [wall] = featureDimensions(shell, undefined, undefined, [
      { kind: 'plane', area_mm2: 80, center: [0, 1, 8], axis: [0, 0, 1] },
      { kind: 'plane', area_mm2: 40, center: [0, 1, 0], axis: [0, 0, -1] },
    ]);
    expect(wall.origin).toEqual([0, 1, 0]);
    expect(new Vector3(...wall.axis).dot(new Vector3(0, 0, 1))).toBe(1);
    expect(wall.change(1.7)).toEqual({ ...shell, thickness: 1.7 });
  });
  it('snaps positive and negative dimensions symmetrically with selectable pitch or free motion', () => {
    expect(dimensionStep('auto', .07)).toBe(.1);
    expect(dimensionStep('auto', 1.2)).toBe(1);
    expect(dimensionStep('auto', .004)).toBe(.01);
    expect(dimensionStep(.1, 10)).toBe(.1);
    expect(dimensionStep(0, .4)).toBe(0);
    expect(snapDimension(1.1561, 0)).toBe(1.1561);
    expect(snapDimension(-5.05, .1)).toBe(-5.1);
    expect(snapDimension(4.85, .1)).toBe(4.9);
  });
  it('projects true millimetres in perspective, and permits end-on axis movement', () => {
    const camera = new PerspectiveCamera(38, 2, .1, 10000);
    camera.position.set(60, -90, 50); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const rect = { left: 32, top: 20, width: 800, height: 400 };
    const tip = new Vector3(6, 3, 2), axis = new Vector3(1, 0, 0);
    const screen = (p: Vector3) => {
      const q = p.clone().project(camera);
      return [rect.left + (1 + q.x) * 400, rect.top + (1 - q.y) * 200] as const;
    };
    const [x, y] = screen(tip), offset = axisDrag(camera, rect, tip, axis, x, y, .4);
    expect(offset(...screen(tip.clone().addScaledVector(axis, 17.2)))).toBeCloseTo(17.2);
    const aligned = camera.position.clone().sub(tip).normalize();
    expect(axisDrag(camera, rect, tip, aligned, x, y, .4)(x, y - 5)).toBe(2);
  });
});
