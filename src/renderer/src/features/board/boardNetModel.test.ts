import { describe, expect, it } from 'vitest';
import { emptyBoardLayout, projectForBoard } from '@core/boards';
import { createProject } from '@core/project';
import type { ModuleDef, ModuleLookup } from '@core/types';
import { boardNetModel } from './boardNetModel';

const header: ModuleDef = {
  id: 'header', name: 'Test header', category: 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [] },
  pins: [{ id: 'GND', name: 'Ground', kind: 'ground' }, { id: 'PWM', name: 'Control', kind: 'output' }],
  footprint: { width: 10, height: 5, pads: [
    { number: '1', pinId: 'GND', at: [0, 0], size: [2, 2], drill: 1, shape: 'circle' },
    { number: '2', pinId: 'GND', at: [3, 0], size: [2, 2], drill: 1, shape: 'circle' },
  ], offboardPins: ['PWM'] },
};
const lookup: ModuleLookup = () => header;
function fixture() {
  const project = createProject('Net panel');
  project.parts = ['J1', 'J2', 'J3', 'J4', 'J5'].map((id, i) => ({ id, name: 'Header ' + id, moduleId: header.id, position: [0, 0, 0], rotation: [0, 0, 0], boardId: i < 3 ? 'PCB1' : 'PCB2' }));
  project.boards = [{ id: 'PCB1', name: 'Main' }, { id: 'PCB2', name: 'Motor', pcb: emptyBoardLayout() }];
  project.pcb.placements = { J1: { x: 10, y: 10, rotation: 0, side: 'top' }, J2: { x: 30, y: 10, rotation: 0, side: 'top' } };
  project.boards[1].pcb!.placements = { J4: { x: 10, y: 10, rotation: 0, side: 'top' }, J5: { x: 30, y: 10, rotation: 0, side: 'top' } };
  project.nets = [
    { id: 'N1', name: 'GND', nodes: project.parts.map((part) => ({ partId: part.id, pinId: 'GND' })) },
    { id: 'N2', name: 'PWM', nodes: [{ partId: 'J1', pinId: 'PWM' }] },
    { id: 'N3', name: 'MOTOR_ONLY', nodes: [{ partId: 'J4', pinId: 'PWM' }] },
  ];
  return project;
}

describe('PCB net panel data', () => {
  it('keeps logical pins, duplicate physical contacts, cable-only pins and unplaced members distinct', () => {
    const project = projectForBoard(fixture(), 'PCB1');
    const before = JSON.stringify(project), rows = boardNetModel(project, lookup);
    expect(rows.map((row) => row.id)).toEqual(['N1', 'N2']);
    expect(rows[0]).toMatchObject({ pads: 4, tracks: 0, vias: 0, open: 3, hasGeometry: true });
    expect(rows[0].pins).toHaveLength(3);
    expect(rows[0].pins[0]).toMatchObject({ partId: 'J1', name: 'Ground', padNumbers: ['1', '2'], placed: true });
    expect(rows[0].pins[2]).toMatchObject({ partId: 'J3', padNumbers: [], placed: false });
    expect(rows[1]).toMatchObject({ pads: 0, tracks: 0, vias: 0, open: 0, hasGeometry: false });
    expect(rows[1].pins[0]).toMatchObject({ name: 'Control', padNumbers: [], placed: true });
    expect(JSON.stringify(project)).toBe(before);
  });

  it('counts actual local copper and the existing connectivity result independently on each board', () => {
    const project = fixture();
    project.pcb.traces = [{ id: 'T1', netId: 'N1', layer: 'top', width: .25, points: [[10, 10], [33, 10]] }];
    project.pcb.vias = [{ id: 'V1', netId: 'N1', at: [20, 10], diameter: .8, drill: .4 }];
    const main = boardNetModel(projectForBoard(project, 'PCB1'), lookup)[0];
    expect(main).toMatchObject({ pads: 4, tracks: 1, vias: 1, open: 0 });
    const motor = boardNetModel(projectForBoard(project, 'PCB2'), lookup);
    expect(motor[0]).toMatchObject({ pads: 4, tracks: 0, vias: 0, open: 3 });
    expect(motor[0].pins.map((pin) => pin.partId)).toEqual(['J4', 'J5']);
    expect(motor[1].id).toBe('N3');
    expect(boardNetModel(createProject(), lookup)).toEqual([]);
  });
});
