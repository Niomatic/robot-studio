import { describe, expect, it } from 'vitest';
import { jointOf, joints, kinematics, movingParts, poseAt, posedBetween, posedParts, travelSamples } from './joints';
import { normalizeProject } from './project';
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

  it('knows what each joint carries, and which joints carry a part', () => {
    const t = build();
    const [base, upper, lower] = [0, 1, 2].map((n) => partOf(t.project, n).id);
    const kin = kinematics(t.project);
    expect(kin.joints.map((m) => m.joint.name)).toEqual(['shoulder', 'elbow']);
    kin.joints.forEach((mate, n) => expect(kin.carried(n)).toEqual(movingParts(t.project, mate)));
    expect(kin.carried(0)).toEqual([upper, lower]);
    expect([kin.carriers(base), kin.carriers(upper), kin.carriers(lower)]).toEqual([[], [0], [0, 1]]);
    expect(kin.ordered).toBe(true);
  });

  it('says where the parts stand that a pose moves, and only those', () => {
    const t = build();
    const [, upper, lower] = [0, 1, 2].map((n) => partOf(t.project, n).id);
    const id = (name: string) => joints(t.project).find((m) => m.joint.name === name)!.id;
    const elbow = posedParts(t.project, t.lookup, { [id('elbow')]: -90 });
    expect([...elbow.keys()]).toEqual([lower]);
    expect(elbow.get(lower)).toEqual(poseAt(t.project, t.lookup, { [id('elbow')]: -90 }).get(lower));
    const both = posedParts(t.project, t.lookup, { [id('shoulder')]: 30, [id('elbow')]: -90 });
    expect([...both.keys()].sort()).toEqual([upper, lower].sort());
    // A joint asked to stand where it stands moves nothing.
    expect(posedParts(t.project, t.lookup, { [id('shoulder')]: 0 }).size).toBe(0);
  });

  it('works a pose out from the one before: what the joints that changed carry, and nothing else', () => {
    const t = build();
    const [, upper, lower] = [0, 1, 2].map((n) => partOf(t.project, n).id);
    const id = (name: string) => joints(t.project).find((m) => m.joint.name === name)!.id;
    const kin = kinematics(t.project);
    const first = { [id('shoulder')]: 30, [id('elbow')]: -90 };
    const before = { values: first, poses: posedParts(t.project, t.lookup, first, kin) };
    // The elbow alone goes on: the upper arm keeps the very object it had, the lower arm is worked out again.
    const next = { [id('shoulder')]: 30, [id('elbow')]: 45 };
    const after = posedParts(t.project, t.lookup, next, kin, before);
    expect(after.get(upper)).toBe(before.poses.get(upper));
    expect(after.get(lower)).not.toBe(before.poses.get(lower));
    expect(after).toEqual(posedParts(t.project, t.lookup, next, kin));
    // The pose before is left as it was.
    expect(before.poses.get(lower)).toEqual(posedParts(t.project, t.lookup, first).get(lower));
    // The same values again, or values that say the same: the same answer, nothing worked out.
    expect(posedParts(t.project, t.lookup, next, kin, { values: next, poses: after })).toBe(after);
    expect(posedParts(t.project, t.lookup, { ...next }, kin, { values: next, poses: after })).toBe(after);
    // A joint that goes back to where the project has it lets go of what only it moved.
    const back = posedParts(t.project, t.lookup, { [id('elbow')]: 45 }, kin, { values: next, poses: after });
    expect(back).toEqual(posedParts(t.project, t.lookup, { [id('elbow')]: 45 }, kin));
    expect(posedParts(t.project, t.lookup, {}, kin, { values: { [id('elbow')]: 45 }, poses: back }).size).toBe(0);
  });

  it('gives the same poses when a limb was mated from its tip inwards, working each pose out whole', () => {
    const t = build();
    const [, upper, lower] = [0, 1, 2].map((n) => partOf(t.project, n).id);
    // The same robot with its mates the other way round: the elbow comes before the shoulder that carries it.
    const turned = { ...t.project, mates: [...t.project.mates].reverse() };
    const kin = kinematics(turned);
    expect(kin.joints.map((m) => m.joint.name)).toEqual(['elbow', 'shoulder']);
    expect(kin.ordered).toBe(false);
    const id = (name: string) => kin.joints.find((m) => m.joint.name === name)!.id;
    const first = { [id('shoulder')]: 30, [id('elbow')]: -90 };
    const next = { [id('shoulder')]: 30, [id('elbow')]: 45 };
    const before = { values: first, poses: posedParts(turned, t.lookup, first, kin) };
    const after = posedParts(turned, t.lookup, next, kin, before);
    const straight = posedParts(t.project, t.lookup, next);
    for (const part of [upper, lower]) {
      after.get(part)!.position.forEach((n, k) => expect(n).toBeCloseTo(straight.get(part)!.position[k], 6));
      after.get(part)!.rotation.forEach((n, k) => expect(n).toBeCloseTo(straight.get(part)!.rotation[k], 6));
    }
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

  it('keeps an unlimited angle through a full turn and round-trips it without limits', () => {
    const t = build();
    const mateId = jointOf(t.project, 'shoulder').id;
    expect(() => t.run({ type: 'joint.define', mateId, joint: { type: 'continuous', min: -180, max: 180 } })).toThrow(/no min or max/);
    expect(() => t.run({ type: 'joint.define', mateId, requireRigid: true, joint: { type: 'continuous' } })).toThrow(/already has a joint/);
    t.run({ type: 'joint.define', mateId, joint: { type: 'continuous' } });
    t.run({ type: 'joint.move', values: { shoulder: 810 } });
    const saved = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    const joint = jointOf(saved, 'shoulder').joint;
    expect(joint).toEqual({ name: 'shoulder', type: 'continuous', value: 810 });
    expect(jointOf(saved, 'elbow').joint).toMatchObject({ type: 'revolute', min: -120, max: 120 });
    expect(partOf(t.project, 2).position).toEqual([0, 100, 14]);
    expect(travelSamples(joint, 90)).toEqual([630, 720, 810, 900, 990]);
    t.run({ type: 'joint.move', values: { shoulder: 0 } });
    expect(partOf(t.project, 2).position).toEqual([100, 0, 14]);
  });
});
