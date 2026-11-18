import { expect, it } from 'vitest';
import { drillTable, moveMountingHole, type DrillHole } from './drillModel';

it('tables what is drilled by size and plating, smallest first, and moves one mounting hole (brief 164)', () => {
  const holes: DrillHole[] = [
    { id: 'V1', at: [1, 1], diameter: .4, plated: true, kind: 'via' },
    { id: 'J1.1', at: [2, 2], diameter: 1, plated: true, kind: 'pad' },
    { id: 'V2', at: [3, 3], diameter: .4, plated: true, kind: 'via' },
    { id: 'H1', at: [4, 4], diameter: 3.2, plated: false, kind: 'mounting' },
    { id: 'U1.M1', at: [5, 5], diameter: 3.2, plated: false, kind: 'module' },
    { id: 'J1.2', at: [6, 6], diameter: 1, plated: true, kind: 'pad' },
  ];
  expect(drillTable(holes)).toEqual([
    { diameter: .4, plated: true, count: 2, kinds: ['via'] },
    { diameter: 1, plated: true, count: 2, kinds: ['pad'] },
    { diameter: 3.2, plated: false, count: 2, kinds: ['mounting', 'module'] },
  ]);
  expect(moveMountingHole([{ id: 'H1', at: [4, 4], diameter: 3.2 }, { id: 'H2', at: [9, 9], diameter: 3.2 }], 'H1', [10.123456, 4.5])).toEqual([{ id: 'H1', at: [10.1235, 4.5], diameter: 3.2 }, { id: 'H2', at: [9, 9], diameter: 3.2 }]);
});
