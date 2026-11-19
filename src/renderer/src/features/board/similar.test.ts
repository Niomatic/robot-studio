import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import { similarCopper, similarParts } from './similar';

function board() {
  const project = createProject('Similar');
  project.nets = [{ id: 'N1', name: 'GND', nodes: [] }, { id: 'N2', name: 'SDA', nodes: [] }] as never;
  project.pcb.traces = [
    { id: 'T1', netId: 'N1', layer: 'top', width: .5, points: [[0, 0], [1, 0]] },
    { id: 'T2', netId: 'N1', layer: 'bottom', width: .25, points: [[0, 1], [1, 1]] },
    { id: 'T3', netId: 'N2', layer: 'top', width: .25, points: [[0, 2], [1, 2]] },
  ];
  project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [2, 2], diameter: .8, drill: .4 }, { id: 'V2', netId: 'N2', at: [3, 3], diameter: .8, drill: .4 }, { id: 'V3', netId: 'N1', at: [4, 4], diameter: 1.2, drill: .6 }];
  project.parts = [{ id: 'R1', moduleId: 'r', name: 'R1' }, { id: 'R2', moduleId: 'r', name: 'R2' }, { id: 'U1', moduleId: 'u', name: 'U1' }, { id: 'M1', moduleId: 'r', name: 'off board' }] as never;
  project.pcb.placements = { R1: { x: 0, y: 0, rotation: 0, side: 'top' }, R2: { x: 5, y: 0, rotation: 0, side: 'bottom', locked: true }, U1: { x: 9, y: 0, rotation: 0, side: 'top' } };
  return project;
}

it('selects the tracks, vias and components like one, by what they share', () => {
  const project = board(), take = (choices: { key: string; ids: string[] }[]) => Object.fromEntries(choices.map((choice) => [choice.key, choice.ids]));
  expect(take(similarCopper(project, 'T2', 'mm'))).toEqual({ net: ['T1', 'T2'], 'net-layer': ['T2'], width: ['T2', 'T3'], layer: ['T2'] });
  expect(similarCopper(project, 'T1', 'mm').map((choice) => choice.label)).toEqual(['Tracks of GND', 'Tracks of GND on Top copper', 'Tracks 0.5 mm wide', 'Tracks on Top copper']);
  expect(take(similarCopper(project, 'V1', 'mm'))).toEqual({ net: ['V1', 'V3'], size: ['V1', 'V2'], 'net-copper': ['T1', 'T2', 'V1', 'V3'] });
  expect(similarCopper(project, 'nothing', 'mm')).toEqual([]);
  // Placed components only: M1 is of the same module but off the board.
  expect(take(similarParts(project, 'R1', () => 'Resistor'))).toEqual({ module: ['R1', 'R2'], side: ['R1', 'U1'], locked: ['R1', 'U1'] });
  expect(similarParts(project, 'R2', () => 'Resistor').map((choice) => choice.label)).toEqual(['Components of Resistor', 'Components on the bottom', 'Locked components']);
});
