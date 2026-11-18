import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { fabricationNotes } from './pcbDrawing';
import { dimensionGeometry, dimensionLabel, describePcbGraphic, movePcbGraphic, normalizePcbGraphic, pcbGraphicBox, pcbGraphicIssues, type PcbGraphic } from './pcbGraphics';
import { createProject, makeLookup, normalizeProject } from './project';
import type { Project } from './types';

const board = (): Project => { const project = createProject('Drawing'); project.pcb.width = 60; project.pcb.height = 40; return project; };
const lookup = (project: Project) => makeLookup(project, () => undefined);
const run = (project: Project, command: Record<string, unknown>) => applyCommand(project, command as never, lookup(project));

it('a dimension lives on the fabrication drawing, measures its two points and stands to the left of them (brief 159)', () => {
  const pcb = board().pcb;
  const across = normalizePcbGraphic({ id: 'D', layer: 'drawing', kind: 'dimension', from: [0, 0], to: [60, 0], offset: 6 }, pcb) as Extract<PcbGraphic, { kind: 'dimension' }>;
  const geometry = dimensionGeometry(across);
  expect(geometry.length).toBe(60);
  // Left of a left-to-right dimension is above it, as the board is seen (+Y down).
  expect(geometry.a).toEqual([0, -6]);
  expect(geometry.angle).toBe(-0);
  const up = normalizePcbGraphic({ id: 'H', layer: 'drawing', kind: 'dimension', from: [0, 40], to: [0, 0], offset: 6 }, pcb) as Extract<PcbGraphic, { kind: 'dimension' }>;
  expect(dimensionGeometry(up).a[0]).toBe(-6);
  expect(dimensionGeometry(up).angle).toBe(90);
  expect(describePcbGraphic(across)).toBe('Dimension 60 mm');
  expect(dimensionLabel(25.4, 'in')).toBe('1 in');
  expect(dimensionLabel(25.4, 'mil')).toBe('1000 mil');
  expect(pcbGraphicBox(across)[1]).toBeLessThan(-6);
  expect((movePcbGraphic(across, [1, 2]) as typeof across).from).toEqual([1, 2]);
  expect(() => normalizePcbGraphic({ id: 'S', layer: 'top-silk', kind: 'dimension', from: [0, 0], to: [10, 0] }, pcb)).toThrow(/fabrication drawing/);
  expect(() => normalizePcbGraphic({ id: 'Z', layer: 'drawing', kind: 'dimension', from: [1, 1], to: [1, 1] }, pcb)).toThrow(/0.1 mm apart/);
  // The drawing reaches past the board, the silkscreen does not.
  expect(normalizePcbGraphic({ id: 'N', layer: 'drawing', kind: 'text', at: [30, 55], text: 'NOTE' }, pcb)).toMatchObject({ at: [30, 55] });
  expect(() => normalizePcbGraphic({ id: 'N', layer: 'top-silk', kind: 'text', at: [30, 55], text: 'NOTE' }, pcb)).toThrow(/on the board/);
  expect(() => normalizePcbGraphic({ id: 'F', layer: 'drawing', kind: 'text', at: [30, 200], text: 'FAR' }, pcb)).toThrow(/within 80 mm/);
  // Left-justified text starts at its point (notes that line up); on the bottom KiCad would turn it round, so it is refused there.
  const note = normalizePcbGraphic({ id: 'L', layer: 'drawing', kind: 'text', at: [0, 50], text: 'NOTE', justify: 'left' }, pcb);
  expect(pcbGraphicBox(note)[0]).toBeGreaterThanOrEqual(-.2);
  expect(() => normalizePcbGraphic({ id: 'B', layer: 'bottom-silk', kind: 'text', at: [10, 10], text: 'X', justify: 'left' }, pcb)).toThrow(/bottom/);
  // Nothing on the drawing is made, so no print minima are asked of it.
  expect(pcbGraphicIssues({ ...pcb, graphics: [normalizePcbGraphic({ id: 'T', layer: 'drawing', kind: 'text', at: [5, 50], text: 'small', height: .5 }, pcb)] }, 'PCB1', 'Board')).toEqual([]);
});

it('dimensions the board and writes its notes from what the board says, made again without touching a person\'s own', () => {
  let project = run(board(), { type: 'pcb.configure', configuration: { outline: { corner: 3 } } }).project;
  project = run(project, { type: 'pcb.graphic.set', graphic: { id: 'MY_NOTE', layer: 'drawing', kind: 'text', at: [30, 70], text: 'Finish ENIG' } }).project;
  const made = run(project, { type: 'pcb.drawing.generate' });
  const ids = (made.project.pcb.graphics ?? []).map((graphic) => graphic.id);
  expect(ids).toEqual(expect.arrayContaining(['MY_NOTE', 'DIM_BOARD_W', 'DIM_BOARD_H', 'FAB_NOTES', 'FAB_NOTE_1']));
  const notes = fabricationNotes(made.project, lookup(made.project));
  expect(notes[0]).toBe('1. Board 60 mm × 40 mm, rounded corners R3 mm.');
  expect(notes.join(' ')).toMatch(/2 copper layers, 1\.6 mm thick; dielectric FR4/);
  expect(notes.join(' ')).toMatch(/Solder mask top green, bottom green/);
  // Made again: the same graphics, once each; a locked one of its own stays as it was.
  const locked = run(made.project, { type: 'pcb.graphic.lock', id: 'FAB_NOTE_1', locked: true }).project;
  const again = run(locked, { type: 'pcb.drawing.generate' }).project;
  expect((again.pcb.graphics ?? []).filter((graphic) => graphic.id === 'FAB_NOTE_1')).toHaveLength(1);
  expect(again.pcb.graphics?.find((graphic) => graphic.id === 'FAB_NOTE_1')?.locked).toBe(true);
  expect(again.pcb.graphics?.length).toBe(made.project.pcb.graphics?.length);
  expect(normalizeProject(JSON.parse(JSON.stringify(again))).pcb.graphics).toEqual(again.pcb.graphics);
});
