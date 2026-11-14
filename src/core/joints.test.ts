import { describe, expect, it } from 'vitest';
import { joints, poseAt, posedBetween, travelSamples } from './joints';
import { buildArm as build } from './testing/arm';
import type { Project } from './types';

const partOf = (p: Project, n: number) => p.parts[n];

describe('joints', () => {
  it('turns the part beyond a joint, and everything hanging on it', () => {
    const t = build();
    expect(partOf(t.project, 2).position).toEqual([100, 0, 14]); // the lower arm starts at the tip of the upper one
    const out = t.run({ type: 'joint.move', values: { shoulder: 90 } });
    expect(out.moved).toEqual([partOf(t.project, 1).id, partOf(t.project, 2).id]);
    expect(partOf(t.project, 1).rotation).toEqual([0, 0, 90]);
    expect(partOf(t.project, 2).position).toEqual([0, 100, 14]);
    expect(joints(t.project).find((m) => m.joint.name === 'shoulder')!.joint.value).toBe(90);

    // the elbow now turns about an axis that has moved with the upper arm
    t.run({ type: 'joint.move', values: { elbow: 90 } });
    expect(partOf(t.project, 2).position).toEqual([0, 100, 14]);
    expect(partOf(t.project, 2).rotation).toEqual([0, 0, 180]);
    expect(partOf(t.project, 0).position).toEqual([0, 0, 0]); // the base never moves
  });

  it('gives the same pose whatever order the joints are moved in, and comes back to where it started', () => {
    const a = build();
    a.run({ type: 'joint.move', values: { shoulder: 40, elbow: -70 } });
    const b = build();
    b.run({ type: 'joint.move', values: { elbow: -70 } });
    b.run({ type: 'joint.move', values: { shoulder: 40 } });
    for (const n of [1, 2]) {
      partOf(a.project, n).position.forEach((v, i) => expect(v).toBeCloseTo(partOf(b.project, n).position[i], 2));
      partOf(a.project, n).rotation.forEach((v, i) => expect(v).toBeCloseTo(partOf(b.project, n).rotation[i], 2));
    }
    a.run({ type: 'joint.move', values: { shoulder: 0, elbow: 0 } });
    partOf(a.project, 2).position.forEach((v, i) => expect(v).toBeCloseTo([100, 0, 14][i], 2));
  });

  it('previews a pose without changing the project', () => {
    const t = build();
    const elbow = joints(t.project).find((m) => m.joint.name === 'elbow')!;
    const poses = poseAt(t.project, t.lookup, { [elbow.id]: -90 });
    expect(poses.get(partOf(t.project, 2).id)!.rotation).toEqual([0, 0, -90]);
    expect(partOf(t.project, 2).rotation).toEqual([0, 0, 0]);
  });

  it('refuses values outside the travel and limits that exclude where the joint stands', () => {
    const t = build();
    expect(() => t.run({ type: 'joint.move', values: { shoulder: 120 } })).toThrow(/travel is -90 … 90°/);
    expect(() => t.run({ type: 'joint.move', values: { wrist: 10 } })).toThrow(/does not exist/);
    t.run({ type: 'joint.move', values: { shoulder: 60 } });
    const shoulder = joints(t.project).find((m) => m.joint.name === 'shoulder')!;
    expect(() => t.run({ type: 'joint.define', mateId: shoulder.id, joint: { min: -30, max: 30 } })).toThrow(/outside -30 … 30/);
    t.run({ type: 'joint.define', mateId: shoulder.id, joint: null });
    expect(joints(t.project).map((m) => m.joint.name)).toEqual(['elbow']);
  });

  it('names the joints away from rest that move one of two parts, and not one that moves both', () => {
    const t = build();
    const [base, upper, lower] = [0, 1, 2].map((n) => partOf(t.project, n).id);
    const id = (name: string) => joints(t.project).find((m) => m.joint.name === name)!.id;
    expect(posedBetween(t.project, id('elbow'), lower, base)).toEqual([]); // the built pose
    t.run({ type: 'joint.move', values: { shoulder: 40 } });
    expect(posedBetween(t.project, id('elbow'), lower, base)).toEqual([{ joint: id('shoulder'), name: 'shoulder', value: 40, rest: 0, unit: '°', part: lower }]);
    // the shoulder carries the upper and the lower arm alike: it changes nothing between them
    expect(posedBetween(t.project, id('elbow'), lower, upper)).toEqual([]);
    // the joint being tested is never its own cause
    expect(posedBetween(t.project, id('shoulder'), upper, base)).toEqual([]);
  });

  it('samples a travel at both ends, where it stands, and in between', () => {
    expect(travelSamples({ type: 'revolute', name: 'j', min: -45, max: 45, value: 10 }, 15)).toEqual([-45, -30, -15, 0, 10, 15, 30, 45]);
    expect(travelSamples({ type: 'revolute', name: 'j', min: 0, max: 0, value: 0 }, 15)).toEqual([0]);
  });
});
