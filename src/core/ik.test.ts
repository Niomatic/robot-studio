import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { chainTo, pointAt, reach } from './ik';
import { buildArm } from './testing/arm';

describe('inverse kinematics', () => {
  // The hand: the tip of the lower arm, 200 mm out from the shoulder when the arm is straight.
  const hand = new Vector3(200, 0, 18);

  it('finds the joints a part hangs on, from the body outwards', () => {
    const t = buildArm();
    const chain = chainTo(t.project, t.lookup, t.project.parts[2].id);
    expect(chain.map((l) => l.mate.joint.name)).toEqual(['shoulder', 'elbow']);
    expect(chainTo(t.project, t.lookup, t.project.parts[0].id)).toEqual([]);
  });

  it('agrees with the robot about where a point goes when joints move', () => {
    const t = buildArm();
    const chain = chainTo(t.project, t.lookup, t.project.parts[2].id);
    const predicted = pointAt(chain, hand, [30, 45]);
    t.run({ type: 'joint.move', values: { shoulder: 30, elbow: 45 } });
    // The lower arm's own origin is its elbow end; its tip is 100 mm along its X.
    const lower = t.project.parts[2];
    const yaw = (lower.rotation[2] * Math.PI) / 180;
    expect(predicted.x).toBeCloseTo(lower.position[0] + 100 * Math.cos(yaw), 2);
    expect(predicted.y).toBeCloseTo(lower.position[1] + 100 * Math.sin(yaw), 2);
  });

  it('brings the hand to a target inside its reach', () => {
    const t = buildArm();
    const chain = chainTo(t.project, t.lookup, t.project.parts[2].id);
    for (const target of [new Vector3(100, 100, 18), new Vector3(150, -60, 18), new Vector3(20, 140, 18)]) {
      const found = reach(chain, hand, target);
      expect(found.miss).toBeLessThan(0.05);
      expect(pointAt(chain, hand, found.values).distanceTo(target)).toBeLessThan(0.1);
    }
  });

  it('stays inside the joints\' travel and says how far it fell short', () => {
    const t = buildArm();
    const chain = chainTo(t.project, t.lookup, t.project.parts[2].id);
    // Behind the base: the shoulder only turns ±90°, the elbow ±120°.
    const found = reach(chain, hand, new Vector3(-300, 0, 18));
    expect(found.miss).toBeGreaterThan(50);
    expect(Math.abs(found.values[0])).toBeLessThanOrEqual(90);
    expect(Math.abs(found.values[1])).toBeLessThanOrEqual(120);
  });
});
