import { expect, it } from 'vitest';
import { createProject } from '@core/project';
import type { ModuleDef } from '@core/types';
import { componentCallout } from './calloutModel';

const module = (id: string, programmable = false): ModuleDef => ({ id, name: id === 'mcu' ? 'Espressif ESP32-DevKitC-32UE' : 'Header 1×2', category: programmable ? 'controller' : 'connector', domain: 'electronic', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [-1.27, 0] }, { id: '2', name: '2', kind: 'passive', pos: [1.27, 0] }], ...(programmable ? { programmable: { platform: 'esp32', fqbn: 'esp32:esp32:esp32', logicVoltage: 3.3 } } : {}) } as ModuleDef);

it('calls out a placed component with who it is, what it is, a few facts, and its code when it is programmed (brief 169)', () => {
  const project = createProject();
  project.parts = [{ id: 'U1', name: 'Gait controller', moduleId: 'mcu', position: [0, 0, 0], rotation: [0, 0, 0] }, { id: 'J1', name: 'Battery', moduleId: 'hdr', position: [0, 0, 0], rotation: [0, 0, 0] }];
  project.pcb.placements = { U1: { x: 20, y: 20, rotation: 0, side: 'top', locked: true }, J1: { x: 40, y: 20, rotation: 0, side: 'bottom' } };
  project.firmware = [{ partId: 'U1', path: 'main.ino', content: 'void setup() {}' } as never];
  const lookup = (id: string) => module(id, id === 'mcu');
  const u1 = componentCallout(project, lookup, project.boards?.[0]?.id ?? 'PCB1', 'U1')!;
  expect(u1).toMatchObject({ id: 'U1', title: 'Gait controller', detail: 'Espressif ESP32-DevKitC-32UE', locked: true, code: { path: 'main.ino', files: 1 } });
  expect(u1.facts).toEqual(['Top', '2 pads', '0 nets']);
  const j1 = componentCallout(project, lookup, project.boards?.[0]?.id ?? 'PCB1', 'J1')!;
  expect(j1.code).toBeUndefined();
  expect(j1.facts[0]).toBe('Bottom');
  expect(componentCallout(project, lookup, 'PCB1', 'nothing')).toBeNull();
});
