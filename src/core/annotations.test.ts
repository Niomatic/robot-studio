import { describe, expect, it } from 'vitest';
import { ANNOTATIONS_PER_ANSWER, annotationsForAnswer, normalizeAnnotations, queuedAnnotations } from './annotations';
import { applyCommand, type Command } from './commands';
import { createProject } from './project';
import { packProject, unpackProject } from './package';
import type { Project } from './types';

const lookup = () => undefined;
const run = (p: Project, cmd: Command) => applyCommand(p, cmd, lookup);
const add = (p: Project, text: string, target: Record<string, unknown> = { kind: 'part', ids: ['M3'], label: 'M3 · Femur servo' }) =>
  run(p, { type: 'annotation.add', text, place: 'assembly', target: target as never });

describe('notes for the agent (brief 204)', () => {
  it('queues a note on its target, with an id of its own', () => {
    const { project, result } = add(createProject('R'), '  Make the bracket 2 mm thicker  ');
    expect(result).toEqual({ id: 'AN1', queued: 1 });
    expect(project.annotations).toEqual([expect.objectContaining({ id: 'AN1', text: 'Make the bracket 2 mm thicker', place: 'assembly', status: 'queued', target: { kind: 'part', ids: ['M3'], label: 'M3 · Femur servo' } })]);
    const second = add(project, 'And the other one').project;
    expect(second.annotations!.map((n) => n.id)).toEqual(['AN1', 'AN2']);
  });

  it('touches nothing of the design, and stamps nothing', () => {
    const before = createProject('R');
    const { project } = add(before, 'x');
    expect(project.parts).toBe(before.parts);
    expect(project.updatedAt).toBe(before.updatedAt);
    expect(before.annotations).toBeUndefined();
  });

  it('refuses an empty note, a note too long and a target that is none', () => {
    const p = createProject('R');
    expect(() => add(p, '   ')).toThrow(/needs its text/);
    expect(() => add(p, 'x'.repeat(4001))).toThrow(/at most 4000/);
    expect(() => add(p, 'x', { kind: 'planet', label: 'Mars' })).toThrow(/one of/);
  });

  it('a control mode note is the Robot place\'s', () => {
    const { project } = run(createProject('R'), { type: 'annotation.add', text: 'x', place: 'controls', target: { kind: 'place', label: 'The robot' } });
    expect(project.annotations![0].place).toBe('assembly');
  });

  it('the agent takes notes out of the queue, and a changed note goes back into it', () => {
    let p = add(add(createProject('R'), 'one').project, 'two').project;
    p = run(p, { type: 'annotation.sent', ids: ['AN1', 'AN2'] }).project;
    expect(p.annotations!.every((n) => n.sentAt)).toBe(true);
    const taken = run(p, { type: 'annotation.take', ids: ['AN1'], status: 'done', reply: 'Thickened to 4 mm.' });
    expect(taken.result).toEqual({ done: ['AN1'], queued: ['AN2'] });
    p = taken.project;
    expect(queuedAnnotations(p).map((n) => n.id)).toEqual(['AN2']);
    expect(p.annotations![0]).toEqual(expect.objectContaining({ status: 'done', reply: 'Thickened to 4 mm.' }));
    // Edited, it is a new instruction: queued again, to be sent again.
    p = run(p, { type: 'annotation.edit', id: 'AN1', text: 'Now 5 mm' }).project;
    expect(p.annotations![0]).toEqual(expect.objectContaining({ status: 'queued', text: 'Now 5 mm' }));
    expect(p.annotations![0].sentAt).toBeUndefined();
    expect(p.annotations![0].reply).toBeUndefined();
    expect(() => run(p, { type: 'annotation.take', ids: ['AN9'], status: 'received' })).toThrow(/no note AN9/);
    expect(() => run(p, { type: 'annotation.take', ids: ['AN1'], status: 'queued' as never })).toThrow(/received/);
    p = run(p, { type: 'annotation.remove', ids: ['AN1', 'AN2'] }).project;
    expect(p.annotations).toBeUndefined();
  });

  it('an answer carries every queued note, a page at a time, and nothing once none is queued', () => {
    let p = createProject('R');
    expect(annotationsForAnswer(p)).toBeNull();
    for (let i = 0; i < ANNOTATIONS_PER_ANSWER + 3; i++) p = add(p, `note ${i}`).project;
    const answer = annotationsForAnswer(p)!.user_annotations as { queued: { id: string; about: string; target: Record<string, unknown> }[]; more: number };
    expect(answer.queued).toHaveLength(ANNOTATIONS_PER_ANSWER);
    expect(answer.more).toBe(3);
    expect(answer.queued[0]).toEqual(expect.objectContaining({ id: 'AN1', about: 'Robot › M3 · Femur servo', target: { kind: 'part', ids: ['M3'] } }));
    p = run(p, { type: 'annotation.take', ids: p.annotations!.map((n) => n.id), status: 'received' }).project;
    expect(annotationsForAnswer(p)).toBeNull();
  });

  it('is saved with the project and read back whole', () => {
    const p = add(createProject('R'), 'Keep it', { kind: 'code', label: 'main.ino, line 12', partId: 'U1', path: 'main.ino', line: 12 }).project;
    const pkg = packProject({ project: p, library: [], generator: 'test' });
    expect(pkg.manifest.files.find((f) => f.path === 'agent/annotations.json')).toEqual(expect.objectContaining({ kind: 'annotations', summary: '1 note waiting for the agent · 0 notes taken' }));
    const back = unpackProject(pkg.manifest, (path) => pkg.texts[path]).project;
    expect(normalizeAnnotations(back.annotations)).toEqual(p.annotations);
  });

  it('a saved note that is not whole is left out', () => {
    expect(normalizeAnnotations([{ id: 'AN1', text: '', target: { kind: 'place', label: 'x' } }, { id: 'AN2', text: 'ok', target: { kind: 'place', label: 'x' }, status: 'weird', place: 'nowhere' }, 'nonsense'])).toEqual([
      expect.objectContaining({ id: 'AN2', status: 'queued', place: 'assembly' }),
    ]);
  });
});
