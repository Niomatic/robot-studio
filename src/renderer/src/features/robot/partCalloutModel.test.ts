import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { partCallout } from './partCalloutModel';

const pins = [{ id: '1', name: 'V+', kind: 'power' }, { id: '2', name: 'GND', kind: 'ground' }, { id: '3', name: 'SIG', kind: 'input' }];
const modules: Record<string, ModuleDef> = {
  mcu: { id: 'mcu', name: 'Espressif ESP32-DevKitC-32UE', category: 'controller', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins, programmable: { platform: 'esp32', fqbn: 'esp32:esp32:esp32', logicVoltage: 3.3 } } as ModuleDef,
  servo: { id: 'servo', name: 'DS3218 servo', category: 'motor', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins } as ModuleDef,
  plate: { id: 'plate', name: 'Top plate', category: 'structure', domain: 'mechanical', specs: {}, geometry: { primitives: [] } } as ModuleDef,
};

it('calls out an electrical part in the robot with its group, its wiring, its board and its ways on — not a plate (brief 183)', () => {
  const project = createProject();
  const board = project.boards?.[0]?.id ?? 'PCB1';
  project.parts = [
    { id: 'U1', name: 'Gait controller', moduleId: 'mcu', position: [0, 0, 0], rotation: [0, 0, 0], boardId: board },
    { id: 'M1', name: 'Coxa servo', moduleId: 'servo', position: [0, 0, 0], rotation: [0, 0, 0] },
    { id: 'P1', name: 'Plate', moduleId: 'plate', position: [0, 0, 0], rotation: [0, 0, 0] },
  ];
  project.pcb.placements = { U1: { x: 20, y: 20, rotation: 0, side: 'top' } };
  project.nets = [{ id: 'N1', name: 'PWM0', nodes: [{ partId: 'U1', pinId: '3' }, { partId: 'M1', pinId: '3' }] }];
  project.firmware = [{ partId: 'U1', path: 'main.ino', content: 'void setup() {}' } as never];
  const lookup = (id: string) => modules[id];
  const u1 = partCallout(project, lookup, 'U1')!;
  expect(u1).toMatchObject({ id: 'U1', title: 'Gait controller', detail: 'Espressif ESP32-DevKitC-32UE', pcb: board, code: { path: 'main.ino', files: 1 } });
  expect(u1.facts).toEqual(['Electronics', '1/3 pins wired', expect.any(String)]);
  // An actuator is on no board: its way is the schematic alone.
  const m1 = partCallout(project, lookup, 'M1')!;
  expect(m1).toMatchObject({ pcb: null, facts: ['Motion', '1/3 pins wired', 'On no board'] });
  expect(m1.code).toBeUndefined();
  // On a board but not placed on its PCB yet: no PCB to show.
  delete project.pcb.placements.U1;
  expect(partCallout(project, lookup, 'U1')!.pcb).toBeNull();
  expect(partCallout(project, lookup, 'P1')).toBeNull();
  expect(partCallout(project, lookup, 'nothing')).toBeNull();
});
