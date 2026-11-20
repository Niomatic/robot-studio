import { describe, expect, it } from 'vitest';
import type { TrainingRun } from '@core/ai/training';
import { nearest, numberText, orderedCurves, runLine, share, ticks, valueRange, withLive } from './trainingModel';

const run: TrainingRun = { id: 'smoke', name: 'Smoke', trainer: 'isaac-lab', recipe: {}, status: 'running', startedAt: '2026-11-20T10:00:00.000Z' };

describe('training runs in the window', () => {
  it('lays what is live over a run\'s record, and says it in a line', () => {
    const live = withLive(run, { id: 'smoke', doing: 'Training', progress: { step: 2, of: 3 }, curves: { loss: [[1, 2]] } });
    expect(live).toMatchObject({ progress: { step: 2, of: 3 }, curves: { loss: [[1, 2]] } });
    expect(share(live)).toBeCloseTo(2 / 3);
    expect(share(run)).toBeNull();
    expect(runLine(live, true, 'Isaac Lab')).toBe('Isaac Lab · 2 of 3 · Running');
    expect(runLine(run, false, 'Isaac Lab')).toBe('Isaac Lab · Cut off');
  });

  it('puts the headline curve first', () => {
    expect(orderedCurves({ loss: [[1, 1]], 'Mean reward': [[1, 0]], empty: [] }).map(([n]) => n)).toEqual(['Mean reward', 'loss']);
  });

  it('writes numbers and ticks as a chart reads them', () => {
    expect([numberText(1234.5), numberText(12.34), numberText(0.5), numberText(0.0001234), numberText(-0.07)]).toEqual(['1235', '12.3', '0.5', '1.23e-4', '-0.07']);
    expect(ticks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks(-0.12, -0.07, 4)).toEqual([-0.12, -0.1, -0.08]);
    expect(valueRange([[1, 3], [2, 3]])).toEqual([2.7, 3.3]);
    expect(nearest([[1, 5], [4, 6], [9, 7]], 6)).toEqual([4, 6]);
  });
});
