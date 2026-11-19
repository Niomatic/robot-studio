import { describe, expect, it } from 'vitest';
import type { BuildPlan } from '@core/build';
import { stepTree } from './stepTreeModel';

const item = (moduleId: string) => ({ moduleId, name: moduleId, quantity: 1 });
const plan = {
  buy: [
    { moduleId: 'servo', group: 'motion', quantity: 18 },
    { moduleId: 'screw', group: 'structure', quantity: 40 },
    { moduleId: 'nut', group: 'structure', quantity: 10 },
  ],
  wires: [{ lengths_mm: [100, 200] }],
  make: [
    { shop: 'laser-cut', material: 'Acrylic', pieces: 2, items: [item('plate')] },
    { shop: '3d-print', material: 'PETG', pieces: 12, items: [item('bracket')] },
    { shop: '3d-print', material: 'TPU', pieces: 6, items: [item('foot')] },
    { shop: 'pcb', material: 'FR-4', pieces: 1, items: [item('board.PCB1')] },
  ],
  bench: [{}, {}],
  boards: [
    { id: 'PCB1', name: 'Carrier', facts: { placed: 9 }, controllers: [{ partId: 'U1', name: 'Gait' }] },
    { id: 'PCB2', name: 'Empty', controllers: [] },
  ],
  controllers: [{ partId: 'U9', name: 'Bought Pi' }],
  assembly: {
    steps: [{ title: 'Press the bearings' }, { title: 'Close the frame' }],
    stages: [
      { id: 'A2', title: 'Leg', count: 6, pieces: 10 },
      { id: 'robot', title: 'The robot', count: 1, pieces: 0 },
    ],
  },
  apps: [{ platform: 'desktop', apps: [{ id: 'remote', title: 'Remote control' }] }],
} as unknown as BuildPlan;

const flat = (step: Parameters<typeof stepTree>[0]) => stepTree(step, plan).map((n) => [n.block, n.label, n.count, n.children?.map((c) => [c.block, c.label, c.count])]);

describe('the sections of a step as a tree', () => {
  it('buys by group, with the wire as a cut list', () => {
    expect(flat('buy')).toEqual([
      ['buy-motion', 'Motion', 18, undefined],
      ['buy-structure', 'Structure', 50, undefined],
      ['buy-wires', 'Wires — cut list', 2, undefined],
    ]);
  });

  it('makes by shop in the order of the shops, each with its materials; then the boards made, then the bench', () => {
    expect(flat('make')).toEqual([
      ['make-3d-print', '3D printing', 18, [['make-3d-print-PETG', 'PETG', 12], ['make-3d-print-TPU', 'TPU', 6]]],
      ['make-laser-cut', 'Laser cutting', 2, [['make-laser-cut-Acrylic', 'Acrylic', 2]]],
      ['make-boards', 'Circuit boards', 1, [['make-board-PCB1', 'Carrier', 9]]],
      ['make-bench', 'After the machines', 2, undefined],
    ]);
  });

  it('programs by the board a controller sits on, then the bought boards', () => {
    expect(flat('program')).toEqual([
      ['program-board-PCB1', 'Carrier', 1, [['program-U1', 'U1 · Gait', undefined]]],
      ['program-bought', 'Bought boards', 1, [['program-U9', 'U9 · Bought Pi', undefined]]],
    ]);
  });

  it('assembles step by step — each step shown in the player — and kit by kit', () => {
    const [steps, kits] = stepTree('assemble', plan);
    expect(steps.children?.map((c) => [c.block, c.label, c.assemblyStep])).toEqual([
      ['assemble-steps', '1. Press the bearings', 0],
      ['assemble-steps', '2. Close the frame', 1],
    ]);
    expect(kits.children?.map((c) => [c.block, c.label, c.count])).toEqual([
      ['stage-A2', 'Leg × 6', 60],
      ['stage-robot', 'The robot', undefined],
    ]);
  });

  it('lists the apps by where they run', () => {
    expect(flat('apps')).toEqual([['apps-desktop', 'On this computer', 1, [['tool-remote', 'Remote control', undefined]]]]);
  });
});
