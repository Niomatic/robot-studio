import { describe, expect, it } from 'vitest';
import { joints } from '@core/joints';
import { buildArm } from '@core/testing/arm';
import type { InterferenceAnalyzer, PlacedPart } from './InterferenceAnalyzer';
import { JointSweepAnalyzer } from './JointSweepAnalyzer';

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
    expect(report.collisions.map((c) => c.value)).toEqual([75, 90, 105, 120]);
    expect(report.collisions.every((c) => c.posed?.[0].joint === shoulder)).toBe(true);
  });
});
