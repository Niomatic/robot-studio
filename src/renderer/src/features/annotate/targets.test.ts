import { expect, it, vi } from 'vitest';
import { createProject } from '@core/project';
import type { Project } from '@core/types';

// What a note is about is read from the window's selection: a stand-in store holds it here.
const project: Project = { ...createProject('R'), parts: [{ id: 'M3', moduleId: 'm', name: 'Femur servo', position: [0, 0, 0], rotation: [0, 0, 0] }, { id: 'M4', moduleId: 'm', name: 'Tibia servo', position: [0, 0, 0], rotation: [0, 0, 0] }] as Project['parts'], nets: [{ id: 'N1', name: 'I2C_SDA' }] as unknown as Project['nets'] };
project.pcb = { ...project.pcb, traces: [{ id: 'T1', netId: 'N1', layer: 'top', width: 0.25, points: [[0, 0], [5, 0]] }], vias: [{ id: 'V1', netId: 'N1', at: [5, 0], drill: 0.3, diameter: 0.6 }] } as Project['pcb'];
const app = { project, selection: [] as string[], selectedNet: null as string | null, selectedAssembly: null, focusAssembly: null, schematicSection: 'overview', boardId: null, schematicSheetId: null };
const code = { active: null as { partId: string; path: string } | null, caret: { line: 1, column: 1 } };
vi.mock('@/state/store', () => ({ useApp: { getState: () => app } }));
vi.mock('@/features/code/ide/codeStore', () => ({ useCode: { getState: () => code } }));
vi.mock('./annotateStore', () => ({ useAnnotate: { getState: () => ({ pending: null }), subscribe: () => () => undefined } }));
const { copperTarget, sameTarget, targetNow } = await import('./targets');

it('a note is about what the place picked, else the place itself (brief 204)', () => {
  expect(targetNow('assembly')).toEqual({ kind: 'place', label: 'The robot' });
  app.selection = ['M3'];
  expect(targetNow('assembly')).toEqual({ kind: 'part', ids: ['M3'], label: 'M3 · Femur servo' });
  app.selection = ['M3', 'M4', 'GONE'];
  expect(targetNow('motion')).toEqual({ kind: 'part', ids: ['M3', 'M4'], label: '2 parts: M3, M4' });
  app.selection = [];
  app.selectedNet = 'N1';
  expect(targetNow('schematic')).toEqual(expect.objectContaining({ kind: 'net', ids: ['N1'], label: 'Connection I2C_SDA' }));
  expect(targetNow('pcb')).toEqual(expect.objectContaining({ kind: 'board', boardId: 'PCB1' }));
  expect(targetNow('code')).toEqual({ kind: 'place', label: 'The code' });
  code.active = { partId: 'U1', path: 'main.ino' };
  code.caret = { line: 42, column: 3 };
  expect(targetNow('code')).toEqual({ kind: 'code', label: 'U1 · main.ino, line 42', partId: 'U1', path: 'main.ino', line: 42 });
});

it('tracks and vias picked on a board are named by their nets', () => {
  expect(copperTarget(project.pcb, 'PCB1', ['T1'], project.nets)).toEqual({ kind: 'copper', ids: ['T1'], label: 'Track on I2C_SDA, top', boardId: 'PCB1' });
  expect(copperTarget(project.pcb, 'PCB1', ['V1'], project.nets)?.label).toBe('Via on I2C_SDA');
  expect(copperTarget(project.pcb, 'PCB1', ['T1', 'V1', 'GONE'], project.nets)).toEqual(expect.objectContaining({ ids: ['T1', 'V1'], label: '2 tracks and vias on I2C_SDA' }));
  expect(copperTarget(project.pcb, 'PCB1', [], project.nets)).toBeNull();
  expect(sameTarget({ kind: 'part', ids: ['M3'], label: 'a' }, { kind: 'part', ids: ['M3'], label: 'a' })).toBe(true);
  expect(sameTarget({ kind: 'part', ids: ['M3'], label: 'a' }, { kind: 'part', ids: ['M4'], label: 'a' })).toBe(false);
});
