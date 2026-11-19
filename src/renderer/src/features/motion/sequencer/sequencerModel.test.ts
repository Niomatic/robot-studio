import { describe, expect, it } from 'vitest';
import type { Motion } from '@core/types';
import { HEAD, curvePath, jointRanges, landAt, momentsOf, scaleOf, stepCurves, ticks } from './sequencerModel';

const motion: Motion = {
  id: 'MO1',
  name: 'Wave',
  loop: true,
  keyframes: [
    { at: 0, joints: { A: 0, B: 10 } },
    { at: 0.4, joints: { A: 40, B: 10 } },
    { at: 0.8, joints: { A: 0, B: 10 } },
  ],
  flow: { steps: [{ kind: 'step', lane: 'Arm', title: 'Up', span: [0, 0.4], joints: ['A', 'B'] }] },
};

describe('the sequencer’s geometry (brief 197)', () => {
  it('lays the motion across the time area, with room after its end', () => {
    const s = scaleOf(1000, 0.8);
    expect(s.x(0)).toBeGreaterThan(HEAD);
    expect(s.x(0.8)).toBeLessThan(s.x1);
    expect(s.t(s.x(0.5))).toBeCloseTo(0.5);
    expect(s.x(-1)).toBe(s.x0);
    expect(scaleOf(1000, 0).span).toBe(1);
  });

  it('labels ticks far enough apart, with minor ones between', () => {
    const marks = ticks(scaleOf(1200, 0.8));
    const labels = marks.filter((m) => m.label);
    expect(labels[0]).toEqual({ at: 0, label: '0.0' });
    expect(labels[1].at).toBeCloseTo(0.1);
    expect(marks.length).toBeGreaterThan(labels.length);
  });

  it('lands a click on a pose or an action’s edge when one is close, else on the grid', () => {
    const s = scaleOf(1000, 0.8);
    const moments = momentsOf(motion);
    expect(moments.sort()).toEqual([0, 0.4, 0.8]);
    expect(landAt(s.x(0.4) + 4, s, moments)).toBe(0.4);
    expect(landAt(s.x(0.234), s, moments)).toBeCloseTo(0.23);
  });

  it('draws the joints an action drives over its span, each between its lowest and its highest', () => {
    const [a, b] = stepCurves(motion, motion.flow!.steps[0], jointRanges(motion), 4);
    expect(a.map(([u, v]) => [u, Math.round(v * 1000) / 1000])).toEqual([[0, 0], [0.25, 0.25], [0.5, 0.5], [0.75, 0.75], [1, 1]]);
    // A joint that does not move draws a line through the middle.
    expect(b.every(([, v]) => v === 0.5)).toBe(true);
    expect(curvePath([[0, 0], [1, 1]], 100, 20)).toBe('M0.0 16.0L100.0 4.0');
  });
});
