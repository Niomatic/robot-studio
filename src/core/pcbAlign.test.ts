import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { alignedPlacements, placedBox } from './pcbAlign';
import { createProject, makeLookup } from './project';
import type { ModuleDef, Project } from './types';

const def: ModuleDef = {
  id: 'test.block', name: 'Block', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] },
  pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }],
  footprint: { width: 4, height: 2, pads: [{ number: '1', pinId: '1', at: [0, 0], size: [1, 1], drill: 0, shape: 'rect' }], courtyard: [[-2, -1], [2, -1], [2, 1], [-2, 1]] },
};
const lookup = (project: Project) => makeLookup(project, () => def);

function board(at: [number, number][]): { project: Project; ids: string[] } {
  let project = createProject('Align');
  for (const [x, y] of at) {
    project = applyCommand(project, { type: 'part.add', moduleId: def.id } as never, lookup(project)).project;
    project = applyCommand(project, { type: 'pcb.place', partId: project.parts.at(-1)!.id, x, y } as never, lookup(project)).project;
  }
  return { project, ids: project.parts.map((part) => part.id) };
}

it('aligns components by their courtyards, to the box of all of them (brief 159)', () => {
  const { project, ids } = board([[10, 10], [30, 20], [20, 40]]);
  expect(placedBox(project, lookup(project), ids[0])).toEqual([8, 9, 12, 11]);
  const at = (how: Parameters<typeof alignedPlacements>[3]) => alignedPlacements(project, lookup(project), ids, how).map(({ x, y }) => [x, y]);
  expect(at('left')).toEqual([[10, 10], [10, 20], [10, 40]]);
  expect(at('bottom')).toEqual([[10, 40], [30, 40], [20, 40]]);
  // A column: the same X, the middle of all of them; a row: the same Y.
  expect(at('centerX')).toEqual([[20, 10], [20, 20], [20, 40]]);
  expect(at('centerY')).toEqual([[10, 25], [30, 25], [20, 25]]);
  // Distributing keeps the outermost and spaces the centres between them evenly.
  expect(at('distributeY')).toEqual([[10, 10], [30, 25], [20, 40]]);
  expect(() => alignedPlacements(project, lookup(project), ids.slice(0, 2), 'distributeX')).toThrow(/three components/);
  expect(() => alignedPlacements(project, lookup(project), ids.slice(0, 1), 'left')).toThrow(/two components/);
});

it('moves several components and aligns them as one step each; a locked one refuses the step', () => {
  const { project, ids } = board([[10, 10], [30, 20]]);
  const moved = applyCommand(project, { type: 'pcb.place.many', placements: [{ partId: ids[0], x: 12, y: 11 }, { partId: ids[1], x: 32, y: 21 }], expected: { [ids[0]]: project.pcb.placements[ids[0]], [ids[1]]: project.pcb.placements[ids[1]] } } as never, lookup(project)).project;
  expect([moved.pcb.placements[ids[0]], moved.pcb.placements[ids[1]]].map(({ x, y }) => [x, y])).toEqual([[12, 11], [32, 21]]);
  // Moved meanwhile by another hand: the step is refused whole.
  expect(() => applyCommand(moved, { type: 'pcb.place.many', placements: [{ partId: ids[0], x: 1, y: 1 }], expected: { [ids[0]]: project.pcb.placements[ids[0]] } } as never, lookup(moved))).toThrow(/moved/);
  const aligned = applyCommand(project, { type: 'pcb.align', ids, how: 'top' } as never, lookup(project)).project;
  expect(aligned.pcb.placements[ids[1]].y).toBe(10);
  const locked = applyCommand(project, { type: 'pcb.placement.lock', partId: ids[1], locked: true } as never, lookup(project)).project;
  expect(() => applyCommand(locked, { type: 'pcb.align', ids, how: 'top' } as never, lookup(locked))).toThrow(/locked/);
});

it('aligns parts of the project\'s own modules and of the standard library with the lookup the server gives commands (brief 170)', () => {
  // The server hands commands its library alone; the project's own modules and the standard parts are found through the project.
  const none = () => undefined;
  let project = applyCommand(createProject('Align own'), { type: 'module.define', module: { ...def, id: 'own.block', geometry: { primitives: [{ shape: { type: 'box', size: [4, 2, 1] }, position: [0, 0, .5] }] } } } as never, none).project;
  for (const [moduleId, x] of [['own.block', 10], ['std.r.0603.10k.1pct', 30]] as const) {
    project = applyCommand(project, { type: 'part.add', moduleId } as never, none).project;
    project = applyCommand(project, { type: 'pcb.place', partId: project.parts.at(-1)!.id, x, y: x } as never, none).project;
  }
  const ids = project.parts.map((part) => part.id);
  const aligned = applyCommand(project, { type: 'pcb.align', ids, how: 'top' } as never, none).project;
  const tops = ids.map((id) => placedBox(aligned, makeLookup(aligned, none), id)![1]);
  expect(tops[0]).toBeCloseTo(tops[1], 3);
  expect(tops[0]).toBe(9);
});
