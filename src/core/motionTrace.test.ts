import { describe, expect, it } from 'vitest';
import { pathAt, tracePaths, traceTips, traceWindow } from './motionTrace';
import { buildArm } from './testing/arm';

/** The two-link arm (base, upper arm on "shoulder", lower arm on "elbow"), with one motion. */
function arm(joints: Record<string, [number, number]>) {
  const t = buildArm();
  t.run({ type: 'motion.set', name: 'Reach', loop: true, keyframes: [{ at: 0, joints: Object.fromEntries(Object.entries(joints).map(([j, [a]]) => [j, a])) }, { at: 1, joints: Object.fromEntries(Object.entries(joints).map(([j, [, b]]) => [j, b])) }] });
  return { ...t, motion: t.project.motions[0] };
}

describe('the trace of a motion (brief 199)', () => {
  it('follows the end of every limb the motion moves: the far end of the last part, on the last joint it moves', () => {
    const t = arm({ shoulder: [0, 90], elbow: [0, 45] });
    const [elbow, lower] = [t.project.mates[1].id, t.project.parts[2].id];
    expect(traceTips(t.project, t.lookup, t.motion)).toEqual([{ part: lower, local: [100, 0, 2], joint: elbow }]);
    // A motion of the shoulder alone: the same tip, the limb ends at the shoulder's joint.
    const only = arm({ shoulder: [0, 90] });
    expect(traceTips(only.project, only.lookup, only.motion)).toEqual([{ part: lower, local: [100, 0, 2], joint: only.project.mates[0].id }]);
  });

  it('says where the tip is over the motion, and between its samples', () => {
    const t = arm({ shoulder: [0, 90] });
    const tips = traceTips(t.project, t.lookup, t.motion);
    const [path] = tracePaths(t.project, t.lookup, t.motion, tips, 4);
    const near = (p: number[], q: number[]) => p.forEach((v, i) => expect(v).toBeCloseTo(q[i], 1));
    expect(path).toHaveLength(5);
    near(path[0], [200, 0, 16]);
    near(path[4], [0, 200, 16]);
    // Half way it has swung 45° round the shoulder, 200 mm out.
    expect(Math.hypot(path[2][0], path[2][1])).toBeCloseTo(200, 1);
    near(pathAt(path, 1, 0.5, true), path[2]);
    // A repeating motion goes round; one that plays once stays at its ends.
    near(pathAt(path, 1, 1.5, true), path[2]);
    near(pathAt(path, 1, 1.5, false), path[4]);
    near(pathAt(path, 1, -1, false), path[0]);
  });

  it('reaches back most of a cycle when the motion repeats, all it has played when it does not', () => {
    expect(traceWindow(0.8, true, 0.1)).toBeCloseTo(0.736);
    expect(traceWindow(0.8, false, 0.3)).toBe(0.3);
    expect(traceWindow(0.8, false, 2)).toBe(0.8);
  });
});
