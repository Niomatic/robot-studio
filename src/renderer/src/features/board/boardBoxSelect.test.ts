import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import { copperInBox, segmentMeetsBox } from './boardBoxSelect';

function board() {
  const project = createProject('Box');
  project.pcb.traces = [
    { id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[2, 2], [8, 2]] },
    { id: 'T2', netId: 'N1', layer: 'top', width: .25, points: [[2, 5], [20, 5]] },
    { id: 'T3', netId: 'N2', layer: 'bottom', width: .25, points: [[3, 3], [6, 3]] },
    { id: 'T4', netId: 'N2', layer: 'top', width: .25, points: [[-5, 8], [25, 8]] },
  ];
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [5, 4], diameter: .8, drill: .4 }, { id: 'V2', netId: 'N1', at: [10.2, 6], diameter: .8, drill: .4 }];
  return project;
}

it('takes, left to right, the copper wholly inside the box; right to left whatever it touches (brief 187)', () => {
  const project = board(), both = { tracks: true, vias: true };
  // Left to right: T1 and V1 lie inside; T2 and T4 run out of it, V2 sticks out of its right side.
  expect(copperInBox(project, [0, 0], [10, 10], ['top'], both)).toEqual(['T1', 'V1']);
  // Right to left: whatever the box touches — T2 and T4 cross it, V2's land reaches into it.
  expect(copperInBox(project, [10, 10], [0, 0], ['top'], both)).toEqual(['T1', 'T2', 'T4', 'V1', 'V2']);
  // The layer picked out alone: the bottom track and the vias, which go through every layer.
  expect(copperInBox(project, [0, 0], [10, 10], ['bottom'], both)).toEqual(['T3', 'V1']);
  // No copper layer (a silkscreen picked out): no copper; and the selection filter leaves out what it does not pick.
  expect(copperInBox(project, [10, 10], [0, 0], [], both)).toEqual([]);
  expect(copperInBox(project, [10, 10], [0, 0], ['top'], { tracks: false, vias: true })).toEqual(['V1', 'V2']);
});

it('meets a box with a segment that crosses it with both ends outside', () => {
  const box = { x0: 0, y0: 0, x1: 10, y1: 10 };
  expect(segmentMeetsBox(box, [-5, 5], [15, 5])).toBe(true);
  expect(segmentMeetsBox(box, [-5, -5], [15, 15])).toBe(true);
  expect(segmentMeetsBox(box, [-5, 12], [15, 12])).toBe(false);
  expect(segmentMeetsBox(box, [-1, 4], [4, -1])).toBe(true);
  expect(segmentMeetsBox(box, [-3, 2], [2, -3])).toBe(false);
});
