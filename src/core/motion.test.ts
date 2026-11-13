import { describe, expect, it } from 'vitest';
import { runChecks } from './checks';
import type { KeyframeInput } from './commands/motions';
import { jointOf } from './joints';
import { motionDuration, motionSamples, motionSpeeds, valuesAt } from './motion';
import { buildArm } from './testing/arm';

const wave: KeyframeInput[] = [
  { at: 0, joints: { shoulder: 0, elbow: 0 } },
  { at: 1, joints: { shoulder: 60 } },
  { at: 2, joints: { shoulder: 0, elbow: 90 } },
];

describe('motions', () => {
  it('stores keyframes by joint id, in order of time', () => {
    const t = buildArm();
    const out = t.run({ type: 'motion.set', name: 'Wave', keyframes: [wave[2], wave[0], wave[1]] });
    expect(out).toMatchObject({ id: 'MO1', name: 'Wave', loop: false, duration_s: 2, keyframes: 3 });
    const [motion] = t.project.motions;
    expect(motion.keyframes.map((k) => k.at)).toEqual([0, 1, 2]);
    expect(Object.keys(motion.keyframes[1].joints)).toEqual([jointOf(t.project, 'shoulder').id]);
  });

  it('moves a joint evenly between the keyframes that mention it', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Wave', keyframes: wave });
    const [motion] = t.project.motions;
    const [shoulder, elbow] = ['shoulder', 'elbow'].map((n) => jointOf(t.project, n).id);
    expect(valuesAt(motion, 0.5)).toEqual({ [shoulder]: 30, [elbow]: 22.5 }); // the elbow is on its way from 0 s to 2 s
    expect(valuesAt(motion, 1)).toEqual({ [shoulder]: 60, [elbow]: 45 });
    expect(valuesAt(motion, 5)).toEqual({ [shoulder]: 0, [elbow]: 90 }); // after the end it stands still
    expect(motionDuration(motion)).toBe(2);
  });

  it('refuses a keyframe outside a joint\'s travel, and says which', () => {
    const t = buildArm();
    expect(() => t.run({ type: 'motion.set', name: 'Too far', keyframes: [{ at: 0, joints: { shoulder: 120 } }] })).toThrow(/shoulder is asked to go to 120°; its travel is -90 … 90°/);
    expect(t.project.motions).toHaveLength(0);
  });

  it('records the pose the robot stands in when a keyframe is given no joints', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Poses' });
    t.run({ type: 'joint.move', values: { shoulder: 45, elbow: -30 } });
    const out = t.run({ type: 'motion.keyframe', motion: 'Poses', at: 0.4 });
    expect(out).toMatchObject({ at: 0.4, recorded: true, keyframes: 1 });
    expect(Object.values(t.project.motions[0].keyframes[0].joints)).toEqual([45, -30]);
    // The same moment again replaces it; removing it empties the motion.
    t.run({ type: 'motion.keyframe', motion: 'Poses', at: 0.4, joints: { elbow: 10 } });
    expect(t.project.motions[0].keyframes).toHaveLength(1);
    t.run({ type: 'motion.keyframe.remove', motion: 'Poses', at: 0.4 });
    expect(t.project.motions[0].keyframes).toHaveLength(0);
  });

  it('renames, repeats and removes a motion', () => {
    const t = buildArm();
    const id = t.run({ type: 'motion.set', name: 'Wave', keyframes: wave }).id as string;
    t.run({ type: 'motion.set', id, name: 'Hello', loop: true });
    expect(t.project.motions[0]).toMatchObject({ name: 'Hello', loop: true });
    expect(t.project.motions[0].keyframes).toHaveLength(3);
    expect(() => t.run({ type: 'motion.set', name: 'Hello' })).toThrow(/already called/);
    t.run({ type: 'motion.remove', id: 'Hello' });
    expect(t.project.motions).toHaveLength(0);
  });

  it('forgets a joint that stops existing', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Wave', keyframes: wave });
    t.run({ type: 'joint.define', mateId: jointOf(t.project, 'shoulder').id, joint: null });
    const [motion] = t.project.motions;
    // The keyframe at 1 s only moved the shoulder, so it is gone with it.
    expect(motion.keyframes.map((k) => k.at)).toEqual([0, 2]);
    expect(Object.keys(valuesAt(motion, 1))).toEqual([jointOf(t.project, 'elbow').id]);
  });

  it('samples a motion finely enough to test what happens between keyframes', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Wave', keyframes: wave });
    const times = motionSamples(t.project.motions[0], 15);
    // 60° in each second: four stretches of 15°.
    expect(times).toEqual([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  });

  it('finds the fastest stretch of each joint', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Wave', keyframes: [...wave, { at: 2.1, joints: { shoulder: 80 } }] });
    const speeds = motionSpeeds(t.project.motions[0]);
    expect(speeds.find((s) => s.joint === jointOf(t.project, 'shoulder').id)).toMatchObject({ from: 2, to: 2.1 });
    expect(speeds.find((s) => s.joint === jointOf(t.project, 'shoulder').id)!.speed).toBeCloseTo(800, 6);
    expect(speeds.find((s) => s.joint === jointOf(t.project, 'elbow').id)!.speed).toBeCloseTo(45, 6);
  });

  it('reports a repeating motion that does not end where it starts, and limits that moved under it', () => {
    const t = buildArm();
    t.run({ type: 'motion.set', name: 'Wave', loop: true, keyframes: wave });
    const codes = () => runChecks(t.project, t.lookup).map((i) => i.code);
    expect(codes()).toContain('motion.loop_jump');
    t.run({ type: 'motion.keyframe', motion: 'Wave', at: 3, joints: { shoulder: 0, elbow: 0 } });
    expect(codes()).not.toContain('motion.loop_jump');
    // Narrowing a joint's travel afterwards leaves a keyframe outside it.
    t.run({ type: 'joint.define', mateId: jointOf(t.project, 'elbow').id, joint: { min: -45, max: 45 } });
    expect(runChecks(t.project, t.lookup).find((i) => i.code === 'motion.limit')?.message).toMatch(/elbow to 90° at 2 s/);
  });
});
