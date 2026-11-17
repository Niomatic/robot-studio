import { describe, expect, it } from 'vitest';
import { createProject } from '@core/project';
import { copperNear, slideAnchor, slideCursor, trackCorners } from './copperHandles';

describe('editing copper where it lies (brief 152)', () => {
  it('starts a slide off the ends of a segment, and in the middle of a short one', () => {
    expect(slideAnchor([0, 0], [10, 0], [4, 1], .5)).toEqual([4, 0]);
    expect(slideAnchor([0, 0], [10, 0], [.1, 0], .5)).toEqual([.3, 0]);
    expect(slideAnchor([0, 0], [10, 0], [11, 0], .5)).toEqual([9.7, 0]);
    expect(slideAnchor([0, 0], [0, .4], [0, 0], .5)).toEqual([0, .2]);
  });

  it('turns the cursor across the segment, with the nearest standard cursor behind it', () => {
    expect(decodeURIComponent(slideCursor([0, 0], [10, 0]))).toMatch(/rotate\(0 16 16\).* 16 16, ns-resize$/);
    expect(decodeURIComponent(slideCursor([0, 0], [0, 10]))).toMatch(/rotate\(90 16 16\).*ew-resize$/);
    expect(slideCursor([0, 0], [10, 10])).toMatch(/nesw-resize$/);
    expect(slideCursor([0, 0], [10, -10])).toMatch(/nwse-resize$/);
    expect(slideCursor([10, 0], [0, 0])).toBe(slideCursor([0, 0], [10, 0]));
  });

  it('knows a track’s inside corners and finds the copper again after an edit', () => {
    const trace = { id: 'TR1', netId: 'N1', layer: 'top' as const, width: .25, points: [[0, 0], [5, 0], [5, 5], [9, 5]] as [number, number][] };
    const project = createProject('copper');
    project.pcb.traces = [trace, { ...trace, id: 'TR2', netId: 'N2', points: [[0, 1], [9, 1]] }];
    expect(trackCorners(project, trace)).toEqual([[5, 0], [5, 5]]);
    project.pcb.traces.push({ ...trace, id: 'TR3', points: [[9, 5], [12, 8]] }, { ...trace, id: 'TR4', points: [[12, 8], [15, 8]] }, { ...trace, id: 'TR5', points: [[12, 8], [12, 12]] }, { ...trace, id: 'TR6', layer: 'bottom', points: [[0, 0], [0, 3]] });
    expect(trackCorners(project, project.pcb.traces[2])).toEqual([[9, 5]]);
    expect(trackCorners(project, trace, [[5, 0]])).toEqual([[5, 5], [9, 5]]);
    project.pcb.vias = [{ id: 'VI1', netId: 'N1', at: [9, 5], drill: .4, diameter: .8 }];
    expect(trackCorners(project, trace)).toEqual([[5, 0], [5, 5]]);
    expect(copperNear(project, 'N1', [2, .2], 'segment')?.id).toBe('TR1');
    expect(copperNear(project, 'N2', [2, .7], 'segment')?.id).toBe('TR2');
    expect(copperNear(project, 'N1', [9.2, 5], 'via')?.id).toBe('VI1');
    expect(copperNear(project, 'N1', [2, 3], 'segment')).toBeNull();
  });
});
