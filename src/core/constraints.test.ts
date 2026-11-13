import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from './commands';
import { carriedBy, freedomOf, holderOf, outsideHolds } from './constraints';
import { createProject } from './project';
import type { ModuleLookup, Project } from './types';

/** A base with an axle, an arm that turns on it, and a plate bolted rigidly to the arm. */
const part = (id: string, ports: object[]) => ({ id, name: id, geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 4] }, position: [0, 0, 2] }] }, ports });
const MODULES = [
  part('t.base', [{ id: 'axle', kind: 'shaft', position: [0, 0, 4], axis: [0, 0, 1], diameter: 5 }]),
  part('t.arm', [
    { id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 0, 1], diameter: 5 },
    { id: 'top', kind: 'face', position: [60, 0, 4], axis: [0, 0, 1] },
  ]),
  part('t.plate', [{ id: 'bottom', kind: 'face', position: [0, 0, 0], axis: [0, 0, -1] }]),
];
const none: ModuleLookup = () => undefined;

function build() {
  const state = { project: createProject('holds') };
  const run = (cmd: Command) => {
    const out = applyCommand(state.project, cmd, none);
    state.project = out.project;
    return out.result;
  };
  for (const module of MODULES) run({ type: 'module.define', module });
  const group = run({ type: 'assembly.create', name: 'Arm' }).id as string;
  const base = run({ type: 'part.add', moduleId: 't.base', position: [0, 0, 0] }).id as string;
  const arm = run({ type: 'part.add', moduleId: 't.arm', assemblyId: group }).id as string;
  const plate = run({ type: 'part.add', moduleId: 't.plate', assemblyId: group }).id as string;
  const pivot = run({ type: 'mate.create', a: { partId: base, portId: 'axle' }, b: { partId: arm, portId: 'bore' } }).id as string;
  const bolt = run({ type: 'mate.create', a: { partId: arm, portId: 'top' }, b: { partId: plate, portId: 'bottom' } }).id as string;
  return { run, base, arm, plate, pivot, bolt, group, get project(): Project { return state.project; } };
}

describe('mates hold', () => {
  it('knows what holds a part and how it can still move', () => {
    const t = build();
    expect(holderOf(t.project, t.base)).toBeUndefined();
    expect(holderOf(t.project, t.plate)!.id).toBe(t.bolt);
    // rigidly fixed all the way down: only the base, with everything on it, can move
    expect(freedomOf(t.project, t.plate)).toEqual({ kind: 'free', root: t.base });
    expect(carriedBy(t.project, t.base)).toEqual([t.base, t.arm, t.plate]);
    // once the pivot is a joint, the arm and the plate bolted to it move with that joint
    t.run({ type: 'joint.define', mateId: t.pivot, joint: { name: 'swing', min: -90, max: 90 } });
    for (const id of [t.arm, t.plate]) expect(freedomOf(t.project, id)).toMatchObject({ kind: 'joint', mate: { id: t.pivot } });
    expect(freedomOf(t.project, t.base)).toEqual({ kind: 'free', root: t.base });
    expect(outsideHolds(t.project, new Set([t.arm, t.plate])).map((m) => m.id)).toEqual([t.pivot]);
  });

  it('refuses to pull a mounted part off its mate, and says what to move instead', () => {
    const t = build();
    expect(() => t.run({ type: 'part.update', id: t.plate, patch: { position: [0, 0, 100] } })).toThrow(/mounted on .* \(mate .*\).*Move .* instead/);
    t.run({ type: 'joint.define', mateId: t.pivot, joint: { name: 'swing', min: -90, max: 90 } });
    expect(() => t.run({ type: 'part.update', id: t.arm, patch: { rotation: [0, 0, 30] } })).toThrow(/held by joint "swing".*move_joints/);
    expect(() => t.run({ type: 'part.update', id: t.plate, patch: { position: [0, 0, 100] } })).toThrow(/moves with joint "swing"/);
    // renaming, hiding and locking a held part are still fine
    t.run({ type: 'part.update', id: t.plate, patch: { name: 'Cover', visible: false } });
    expect(t.project.parts.find((p) => p.id === t.plate)).toMatchObject({ name: 'Cover', visible: false });
  });

  it('moves what is fixed together as one, and never leaves mated parts behind', () => {
    const t = build();
    const before = t.project.parts.find((p) => p.id === t.plate)!.position;
    t.run({ type: 'part.update', id: t.base, patch: { position: [10, 20, 30] } });
    expect(t.project.parts.find((p) => p.id === t.plate)!.position).toEqual([before[0] + 10, before[1] + 20, before[2] + 30]);
    expect(() => t.run({ type: 'part.update', id: t.base, patch: { position: [0, 0, 0] }, moveAttached: false })).toThrow(/they move with it/);
  });

  it('refuses to move a sub-assembly away from what it is mounted on', () => {
    const t = build();
    expect(() => t.run({ type: 'assembly.transform', id: t.group, translate: [50, 0, 0] })).toThrow(/is mounted on .* cannot be moved on its own/);
    t.run({ type: 'mate.remove', id: t.pivot });
    expect((t.run({ type: 'assembly.transform', id: t.group, translate: [50, 0, 0] }).moved as string[]).sort()).toEqual([t.arm, t.plate].sort());
  });
});
