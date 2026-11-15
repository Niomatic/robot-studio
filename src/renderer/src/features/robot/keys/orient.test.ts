import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { faceOn, nearestSquare, panned, screenAxes, turned, viewDirection } from './orient';

const close = (a: Vector3, b: [number, number, number], digits = 3) => {
  expect(a.x).toBeCloseTo(b[0], digits);
  expect(a.y).toBeCloseTo(b[1], digits);
  expect(a.z).toBeCloseTo(b[2], digits);
};

describe('where the keys put the 3D view (brief 144)', () => {
  it('looks at the robot from SolidWorks\' standard views, in the studio\'s Z-up world', () => {
    close(viewDirection('front'), [0, -1, 0]);
    close(viewDirection('right'), [1, 0, 0]);
    close(viewDirection('back'), [0, 1, 0]);
    const iso = viewDirection('isometric');
    close(iso, [1 / Math.sqrt(3), -1 / Math.sqrt(3), 1 / Math.sqrt(3)]);
  });

  it('keeps X to the right in front, and +Y up on screen from the top, −Y from the bottom, as SolidWorks does', () => {
    const front = screenAxes(viewDirection('front'));
    close(front.right, [1, 0, 0]);
    close(front.up, [0, 0, 1]);
    const top = screenAxes(viewDirection('top'));
    close(top.right, [1, 0, 0]);
    close(top.up, [0, 1, 0]);
    const bottom = screenAxes(viewDirection('bottom'));
    close(bottom.right, [1, 0, 0]);
    close(bottom.up, [0, -1, 0]);
    close(screenAxes(viewDirection('right')).right, [0, 1, 0]);
  });

  it('turns the model the way the arrow points: Left brings its right side into view, Up its underside', () => {
    // From the front, the model turned left 90° shows its right side: the camera is on +X.
    close(turned(viewDirection('front'), 90, 0), [1, 0, 0]);
    close(turned(viewDirection('front'), -90, 0), [-1, 0, 0]);
    // Its front tipped up shows what is under it; from the front, Shift+↓ ends at the top view.
    expect(turned(viewDirection('front'), 0, 15).z).toBeLessThan(0);
    close(turned(viewDirection('front'), 0, -90), [0, 0, 1]);
    // Never over the pole: it stops there, as the mouse does.
    expect(turned(viewDirection('top'), 0, -45).z).toBeLessThanOrEqual(1);
  });

  it('moves the model the way the arrow points by a tenth of the view', () => {
    const target = new Vector3(0, 0, 0);
    // Ctrl+← moves the model left: the point looked at moves right.
    close(panned(target, viewDirection('front'), -0.1, 0, 200), [20, 0, 0]);
    close(panned(target, viewDirection('front'), 0, 0.1, 200), [0, 0, -20]);
  });

  it('finds the nearest square view, and looks straight at a face from outside it', () => {
    expect(nearestSquare(new Vector3(0.9, -0.3, 0.2).normalize())).toBe('right');
    expect(nearestSquare(new Vector3(0.2, -0.3, 0.9).normalize())).toBe('top');
    close(faceOn(new Vector3(0, 0, 2), false, viewDirection('front')), [0, 0, 1], 2);
    // A round face is looked along from the side the view is on.
    close(faceOn(new Vector3(1, 0, 0), true, viewDirection('left')), [-1, 0, 0]);
    close(faceOn(new Vector3(1, 0, 0), true, viewDirection('right')), [1, 0, 0]);
  });
});
