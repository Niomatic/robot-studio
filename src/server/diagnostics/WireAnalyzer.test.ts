import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { WireService } from '../wires/WireService';
import { WireAnalyzer } from './WireAnalyzer';

describe('the wires against the solids, as an analysis of the design', () => {
  it('is not worked on while the wires are not shown, and runs again when they are', async () => {
    const calls: string[] = [];
    const wires = {
      check: async () => (calls.push('check'), []),
      forget: (asker: string) => void calls.push(`forget ${asker}`),
    } as unknown as WireService;
    let shown = false;
    const analyzer = new WireAnalyzer(wires, () => shown);
    const project = createProject('Test');
    const lookup = () => undefined;
    // Hidden: nothing is laid or checked, what diagnostics was waiting for is let go, and no issue is told.
    const hidden = analyzer.depends(project);
    expect(await analyzer.analyze(project, lookup, () => false)).toEqual([]);
    expect(calls).toEqual(['forget diagnostics']);
    // Shown: what its answer depends on is another thing, so diagnostics runs it again — and now it checks.
    shown = true;
    const visible = analyzer.depends(project);
    expect(visible.length).toBe(hidden.length);
    expect(visible.some((input, i) => input !== hidden[i])).toBe(true);
    await analyzer.analyze(project, lookup, () => false);
    expect(calls).toEqual(['forget diagnostics', 'check']);
  });
});
