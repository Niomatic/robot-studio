import { describe, expect, it } from 'vitest';
import { boardIssues } from './boardChecks';
import { applyCommand } from './commands';
import { createProject, makeLookup, normalizeProject } from './project';
import { DEFAULT_PCB_MASK, describePcbGraphic, normalizePcbGraphic, pcbGraphicBox, pcbMask } from './pcbGraphics';
import { pcbZoneFillSource } from './pcbZones';
import { pcbConfiguration, silkInkOn } from './pcbConfiguration';
import type { Project } from './types';

const run = (project: Project, command: Parameters<typeof applyCommand>[1]) => applyCommand(project, command, () => undefined).project;
const board = () => createProject('Graphics fixture');

describe('board graphics (brief 155)', () => {
  it('take each kind with its usual values, and say what they are', () => {
    const pcb = board().pcb;
    expect(normalizePcbGraphic({ id: 'G1', layer: 'top-silk', kind: 'line', points: [[1, 1], [9, 1]] }, pcb)).toEqual({ id: 'G1', layer: 'top-silk', kind: 'line', points: [[1, 1], [9, 1]], width: .15 });
    // A mask shape opens its area by default; a silkscreen outline is drawn.
    expect(normalizePcbGraphic({ id: 'M1', layer: 'top-mask', kind: 'rect', from: [9, 8], to: [5, 5] }, pcb)).toEqual({ id: 'M1', layer: 'top-mask', kind: 'rect', from: [5, 5], to: [9, 8], filled: true, width: 0 });
    expect(normalizePcbGraphic({ id: 'S1', layer: 'bottom-silk', kind: 'circle', center: [10, 10], radius: 2 }, pcb)).toMatchObject({ filled: false, width: .15 });
    const text = normalizePcbGraphic({ id: 'T1', layer: 'top-silk', kind: 'text', at: [20, 20], text: 'H1 rev A', height: 1.2, rotation: -90 }, pcb);
    expect(text).toMatchObject({ rotation: 270, width: .18 });
    expect(describePcbGraphic(text)).toBe('Text “H1 rev A”');
    expect(describePcbGraphic(normalizePcbGraphic({ id: 'M2', layer: 'bottom-mask', kind: 'rect', from: [5, 5], to: [9, 11] }, pcb))).toBe('Mask opening 4 × 6 mm');
    const box = pcbGraphicBox(text);
    expect(box[2] - box[0]).toBeCloseTo(1.2 * .7 * 2 + .18, 5);
  });

  it('refuse what cannot be made: off the board, crossed, unprintable, too thick', () => {
    const pcb = board().pcb;
    expect(() => normalizePcbGraphic({ id: 'G1', layer: 'top-silk', kind: 'line', points: [[1, 1], [pcb.width + 5, 1]] }, pcb)).toThrow(/on the board/);
    expect(() => normalizePcbGraphic({ id: 'G1', layer: 'top-copper', kind: 'line', points: [[1, 1], [2, 1]] }, pcb)).toThrow(/layer/);
    expect(() => normalizePcbGraphic({ id: 'P1', layer: 'top-mask', kind: 'polygon', points: [[1, 1], [9, 9], [9, 1], [1, 9]] }, pcb)).toThrow();
    expect(() => normalizePcbGraphic({ id: 'T1', layer: 'top-silk', kind: 'text', at: [5, 5], text: 'سلام' }, pcb)).toThrow(/KiCad's font/);
    expect(() => normalizePcbGraphic({ id: 'T1', layer: 'top-silk', kind: 'text', at: [5, 5], text: 'A', height: 1, width: .5 }, pcb)).toThrow(/third/);
    expect(() => normalizePcbGraphic({ id: 'C1', layer: 'top-silk', kind: 'circle', center: [1, 1], radius: 3 }, pcb)).toThrow(/on the board/);
    expect(() => normalizePcbGraphic({ id: 'R1', layer: 'top-silk', kind: 'rect', from: [1, 1], to: [1, 5] }, pcb)).toThrow(/apart/);
  });

  it('are added, replaced, moved, locked and removed as one Undo step each, guarded by what was read', () => {
    let project = board();
    const graphic = { id: 'T1', layer: 'top-silk', kind: 'text', at: [20, 20], text: 'GND', height: 1 } as const;
    project = run(project, { type: 'pcb.graphic.set', graphic, expected: null });
    const stored = project.pcb.graphics![0];
    expect(() => run(project, { type: 'pcb.graphic.set', graphic, expected: null })).toThrow(/changed since/);
    project = run(project, { type: 'pcb.graphic.set', graphic: { ...stored, text: 'GND test' }, expected: stored });
    project = run(project, { type: 'pcb.graphic.move', ids: ['T1'], delta: [5, -2] });
    expect(project.pcb.graphics![0]).toMatchObject({ text: 'GND test', at: [25, 18] });
    expect(() => run(project, { type: 'pcb.graphic.move', ids: ['T1'], delta: [-100, 0] })).toThrow(/on the board/);
    project = run(project, { type: 'pcb.graphic.lock', id: 'T1', locked: true });
    expect(() => run(project, { type: 'pcb.graphic.move', ids: ['T1'], delta: [1, 0] })).toThrow(/locked/);
    expect(() => run(project, { type: 'pcb.graphic.remove', ids: ['T1'] })).toThrow(/locked/);
    project = run(project, { type: 'pcb.graphic.lock', id: 'T1', locked: false });
    project = run(project, { type: 'pcb.graphic.remove', ids: ['T1'] });
    expect(project.pcb.graphics).toBeUndefined();
  });

  it('leave the copper and its fill alone: a marking or an opening does not make a pour stale', () => {
    const project = board(), lookup = makeLookup(project, () => undefined), before = pcbZoneFillSource(project, lookup);
    const marked = run(run(project, { type: 'pcb.graphic.set', graphic: { id: 'M1', layer: 'bottom-mask', kind: 'rect', from: [5, 5], to: [9, 11] } }), { type: 'pcb.mask.set', mask: { tentVias: false } });
    expect(pcbZoneFillSource(marked, lookup)).toBe(before);
  });

  it('change the colour of the mask without the copper: a fill stays current, and the ink follows the colour', () => {
    const project = board(), lookup = makeLookup(project, () => undefined), before = pcbZoneFillSource(project, lookup);
    const white = run(project, { type: 'pcb.configure', configuration: { stackup: { solderMaskColor: 'white' } } });
    expect(pcbConfiguration(white.pcb).stackup.solderMaskColor).toBe('white');
    expect(pcbZoneFillSource(white, lookup)).toBe(before);
    expect([silkInkOn('white'), silkInkOn('yellow'), silkInkOn('black')]).toEqual(['black', 'white', 'white']);
  });

  it('keep the mask settings, refuse what is out of range, and put the defaults back', () => {
    let project = run(board(), { type: 'pcb.mask.set', mask: { expansion: .05 } });
    expect(pcbMask(project.pcb)).toEqual({ ...DEFAULT_PCB_MASK, expansion: .05 });
    project = run(project, { type: 'pcb.mask.set', mask: { tentVias: false } });
    expect(project.pcb.mask).toEqual({ ...DEFAULT_PCB_MASK, expansion: .05, tentVias: false });
    expect(() => run(project, { type: 'pcb.mask.set', mask: { expansion: 3 } })).toThrow(/expansion/);
    expect(run(project, { type: 'pcb.mask.set', mask: null }).pcb.mask).toBeUndefined();
  });

  it('survive a save, are checked again on load, and report silkscreen too fine to print', () => {
    let project = run(board(), { type: 'pcb.graphic.set', graphic: { id: 'T1', layer: 'top-silk', kind: 'text', at: [20, 20], text: 'tiny', height: .5, width: .1 } });
    project = run(project, { type: 'pcb.mask.set', mask: { minWeb: .1 } });
    const saved = normalizeProject(JSON.parse(JSON.stringify(project)));
    expect(saved.pcb.graphics).toEqual(project.pcb.graphics);
    expect(saved.pcb.mask).toEqual(project.pcb.mask);
    const broken = JSON.parse(JSON.stringify(project));
    broken.pcb.graphics[0].layer = 'top-paste';
    expect(() => normalizeProject(broken)).toThrow(/layer/);
    const codes = boardIssues(project, makeLookup(project, () => undefined)).map((issue) => issue.code);
    expect(codes).toEqual(expect.arrayContaining(['pcb.silk_small', 'pcb.silk_thin']));
  });
});
