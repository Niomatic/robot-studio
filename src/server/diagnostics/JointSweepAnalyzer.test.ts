import { describe, expect, it } from 'vitest';
import { applyCommand, type Command } from '@core/commands';
import { joints } from '@core/joints';
import { createProject } from '@core/project';
import { buildArm } from '@core/testing/arm';
import type { ModuleLookup } from '@core/types';
import { localKernel } from '../kernel/Kernel';
import { InterferenceAnalyzer, type PlacedPart } from './InterferenceAnalyzer';
import { JointSweepAnalyzer } from './JointSweepAnalyzer';

/**
 * A slide of 0 … 216 mm along +Y carrying a 3 mm round bar across X, and a 6 mm plate standing across its path at
 * Y 37.5 … 43.5: the bar is in the plate from 36 to 45 mm, between the samples at 27 and 54 mm (1/8 of the travel).
 */
function barThroughPlate() {
  const state = { project: createProject('slide') };
  const none: ModuleLookup = () => undefined;
  const run = (cmd: Command) => {
    const out = applyCommand(state.project, cmd, none);
    state.project = out.project;
    return out.result;
  };
  const box = (size: number[], position: number[]) => ({ shape: { type: 'box', size }, position });
  run({ type: 'module.define', module: { id: 'test.rail', name: 'Rail', geometry: { primitives: [box([20, 20, 20], [-100, 0, 0])] }, ports: [{ id: 'slide', kind: 'shaft', position: [0, 0, 0], axis: [0, 1, 0], diameter: 8 }] } });
  run({ type: 'module.define', module: { id: 'test.bar', name: 'Bar', geometry: { primitives: [{ shape: { type: 'cylinder', radius: 1.5, height: 60 }, position: [30, 0, 0], rotation: [0, 90, 0] }] }, ports: [{ id: 'bore', kind: 'bore', position: [0, 0, 0], axis: [0, 1, 0], diameter: 8 }] } });
  run({ type: 'module.define', module: { id: 'test.plate', name: 'Plate', geometry: { primitives: [box([80, 6, 80], [30, 40.5, 0])] } } });
  const rail = run({ type: 'part.add', moduleId: 'test.rail', position: [0, 0, 0] }).id as string;
  const bar = run({ type: 'part.add', moduleId: 'test.bar', position: [0, 0, 0] }).id as string;
  const plate = run({ type: 'part.add', moduleId: 'test.plate', position: [0, 0, 0] }).id as string;
  const mate = run({ type: 'mate.create', a: { partId: rail, portId: 'slide' }, b: { partId: bar, portId: 'bore' } }).id as string;
  run({ type: 'joint.define', mateId: mate, joint: { type: 'prismatic', name: 'y', min: 0, max: 216 } });
  return { project: state.project, lookup: (id: string) => state.project.customModules.find((m) => m.id === id), bar, plate };
}

/** Stands in for the kernel: the lower arm meets the base once it has turned 110° or more from where it was built. */
function sweepOf(t: ReturnType<typeof buildArm>) {
  const [base, lower] = [t.project.parts[0].id, t.project.parts[2].id];
  const interference = {
    check: async (placed: PlacedPart[], _stale: () => boolean, crosses?: (a: string, b: string) => boolean) => {
      const turned = Math.abs(placed.find((p) => p.id === lower)!.pose.rotation[2]);
      const meets = (crosses?.(lower, base) ?? true) && turned >= 110;
      return { hits: meets ? [{ a: lower, b: base, volume_mm3: 12, at: [0, 0, 0], size: [1, 1, 1] }] : [], unbuildable: [] };
    },
  } as unknown as InterferenceAnalyzer;
  return new JointSweepAnalyzer(interference);
}

describe('joint travel', () => {
  it('says when a jam depends on another joint that is not at rest', async () => {
    const t = buildArm();
    const lower = t.project.parts[2].id;
    const shoulder = joints(t.project).find((m) => m.joint.name === 'shoulder')!.id;

    // Built pose: the elbow jams at both ends by itself, and nothing else is blamed.
    const [built] = await sweepOf(t).analyze(t.project, t.lookup, () => false);
    expect(built.message).toMatch(/elbow .* cannot use its travel .* between -120° and 120°/);
    expect(built.message).not.toMatch(/depends on the pose/);

    // With the shoulder turned, the elbow jams sooner on one side — because of the shoulder.
    t.run({ type: 'joint.move', values: { shoulder: 40 } });
    const [posed] = await sweepOf(t).analyze(t.project, t.lookup, () => false);
    expect(posed.message).toContain(`It depends on the pose: ${lower} moves with shoulder (${shoulder}), which stands at 40°, not at rest (0°).`);
    const [report] = await sweepOf(t).sweep(t.project, t.lookup, () => false, [joints(t.project).find((m) => m.joint.name === 'elbow')!.id]);
    // It jams from 70°: the steps find 75°, and halving the gap to the free 60° finds where it starts to within 15 / 8°.
    expect(report.collisions.map((c) => c.value)).toEqual([71.25, 75, 90, 105, 120]);
    expect(report.free).toEqual({ from: -120, to: 69.38 });
    expect(report.collisions.every((c) => c.posed?.[0].joint === shoulder)).toBe(true);
  });

  it('catches a thin part that crosses a thin part between two samples, with where it starts and ends', async () => {
    const t = barThroughPlate();
    const sweep = new JointSweepAnalyzer(new InterferenceAnalyzer(localKernel, () => ({})));
    const [report] = await sweep.sweep(t.project, t.lookup);
    const values = report.collisions.map((c) => c.value);
    expect(values.length).toBeGreaterThan(1);
    expect(Math.min(...values)).toBeGreaterThan(36);
    expect(Math.max(...values)).toBeLessThan(45);
    expect(report.collisions.every((c) => [c.hit.a, c.hit.b].sort().join() === [t.bar, t.plate].sort().join())).toBe(true);
    // The range is closed in on to within an eighth of a sample step (27 / 8 mm) of where the bar enters and leaves.
    expect(Math.min(...values)).toBeLessThan(36 + 27 / 8);
    expect(Math.max(...values)).toBeGreaterThan(45 - 27 / 8);
    expect(report.free!.from).toBe(0);
    expect(report.free!.to).toBeGreaterThan(36 - 27 / 8);
    expect(report.free!.to).toBeLessThan(36);

    const [issue] = await sweep.analyze(t.project, t.lookup, () => false);
    expect(issue).toMatchObject({ code: 'joint.collision', severity: 'error', parts: expect.arrayContaining([t.bar, t.plate]) });
    expect(issue.message).toMatch(/y .* cannot use its travel of 0 … 216 mm: between 3\d\.?\d* mm and 4\d\.?\d* mm/);
  }, 60_000);

  it('catches a turning arm that sweeps over a thin post between two 15° steps', async () => {
    const t = buildArm();
    const [upper, shoulder] = [t.project.parts[1].id, joints(t.project).find((m) => m.joint.name === 'shoulder')!.id];
    // A 2 mm post 70 mm out at a bearing of 37.5°: the 10 mm arm is on it from about 32° to 43°, between the steps at 30° and 45°.
    t.run({ type: 'module.define', module: { id: 'test.post', name: 'Post', geometry: { primitives: [{ shape: { type: 'box', size: [2, 2, 40] }, position: [0, 0, 20] }] } } });
    const post = t.run({ type: 'part.add', moduleId: 'test.post', position: [70 * Math.cos((37.5 * Math.PI) / 180), 70 * Math.sin((37.5 * Math.PI) / 180), 0] }).id as string;
    const sweep = new JointSweepAnalyzer(new InterferenceAnalyzer(localKernel, () => ({})));
    const [report] = await sweep.sweep(t.project, t.lookup, () => false, [shoulder]);
    const values = report.collisions.map((c) => c.value);
    expect(values.length).toBeGreaterThan(1);
    expect(Math.min(...values)).toBeGreaterThan(32);
    expect(Math.max(...values)).toBeLessThan(43);
    expect(report.collisions.every((c) => [c.hit.a, c.hit.b].sort().join() === [upper, post].sort().join())).toBe(true);
    expect(report.free!.from).toBe(-90);
    expect(report.free!.to).toBeGreaterThan(30);
    expect(report.free!.to).toBeLessThan(33);
  }, 60_000);
});
