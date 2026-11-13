import { Ray, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { continued, grabTravel } from '@/features/robot/bodyTravel';

/** A cursor ray from an eye through a point of the scene. */
const through = (eye: Vector3, point: Vector3) => new Ray(eye, point.clone().sub(eye).normalize());

describe('dragging a part by its body', () => {
  // A hexapod knee: the axis points along −Y, the foot hangs 125 mm below it.
  const axis = new Vector3(0, -1, 0);
  const anchor = new Vector3(120, -22, 125);
  const foot = new Vector3(120, -22, 0);
  const turned = (degrees: number) => foot.clone().sub(anchor).applyAxisAngle(axis, (degrees * Math.PI) / 180).add(anchor);

  it('turns the joint so the grabbed point follows the cursor around the axis', () => {
    const eye = new Vector3(150, -600, 80);
    for (const angle of [0, 20, -35, 90, -120]) expect(grabTravel('revolute', anchor, axis, foot, through(eye, turned(angle)))).toBeCloseTo(angle, 4);
  });

  it('ignores how far the cursor is from the axis: only the direction counts', () => {
    const eye = new Vector3(150, -600, 80);
    const further = turned(40).sub(anchor).multiplyScalar(1.8).add(anchor);
    expect(grabTravel('revolute', anchor, axis, foot, through(eye, further))).toBeCloseTo(40, 4);
  });

  it('still turns the joint when its circle is seen edge-on, by pulling along the tangent', () => {
    // Looking along X: the knee's circle (in the XZ plane) is a line on the screen.
    const eye = new Vector3(900, -22, 60);
    const tangent = axis.clone().cross(foot.clone().sub(anchor)).normalize();
    // The tangent points at the eye here, so nothing can be read …
    expect(grabTravel('revolute', anchor, axis, foot, through(eye, foot))).toBeNull();
    // … but from above, edge-on to the same circle, a pull along the tangent is an angle.
    const above = new Vector3(120, -22, 900);
    const pulled = grabTravel('revolute', anchor, axis, foot, through(above, foot.clone().addScaledVector(tangent, 25)));
    expect(pulled).toBeCloseTo((25 / 125) * (180 / Math.PI), 4);
  });

  it('has nothing to turn by when the part is grabbed on the axis', () => {
    expect(grabTravel('revolute', anchor, axis, anchor.clone().addScaledVector(axis, 10), through(new Vector3(0, -500, 0), anchor))).toBeNull();
  });

  it('slides a prismatic joint by the cursor movement along its axis', () => {
    const rail = new Vector3(1, 0, 0);
    const start = new Vector3(0, 0, 50);
    const eye = new Vector3(0, -400, 300);
    expect(grabTravel('prismatic', start, rail, start, through(eye, new Vector3(37, 0, 50)))).toBeCloseTo(37, 4);
    // Moving the cursor across the rail does not slide it.
    expect(grabTravel('prismatic', start, rail, start, through(eye, new Vector3(0, 0, 90)))).toBeCloseTo(0, 4);
  });

  it('keeps counting through half a turn instead of jumping to the other side', () => {
    expect(continued(-170, 175)).toBe(190);
    expect(continued(170, -175)).toBe(-190);
    expect(continued(30, 20)).toBe(30);
  });
});
