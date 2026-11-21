import { describe, expect, it } from 'vitest';
import { buildPlan } from './build';
import { makePlan } from './build/make';
import { applyCommand } from './commands';
import { normalizeManufacturing } from './making';
import { inferMakingGuide, MAKING_GUIDE_LIMITS, normalizeMakingGuide, STANDARD_MAKING_GUIDES, standardMakingGuide, type MakingGuideRef } from './makingGuides';
import { packProject, readManifest, toJson, unpackProject } from './package';
import { createProject, makeLookup, normalizeProject } from './project';
import { hexapodParts } from './samples/hexapod/parts';

const custom = {
  kind: 'custom',
  title: 'Fit the locator',
  frames: [{
    title: 'Set the locator', description: 'Bring it up to the marked seat.', shapes: [
      { type: 'rect', x: 80, y: 115, width: 160, height: 45, rx: 5, fill: 'part' },
      { type: 'circle', cx: 160, cy: 75, r: 15, fill: 'hardware', move: { x: 0, y: 25 } },
      { type: 'line', x1: 30, y1: 69.5, x2: 55, y2: 69.5, stroke: 'accent', strokeWidth: 2 },
      { type: 'path', d: 'M180 20 l-15.5,5.5q5 10 0 15z', fill: 'none', stroke: 'tool' },
    ],
  }],
} satisfies MakingGuideRef;

const frame = custom.frames[0];

describe('making guide data', () => {
  it('describes eleven distinct standard guides with three phases and checks operation compatibility', () => {
    expect(new Set(STANDARD_MAKING_GUIDES.map((guide) => guide.id)).size).toBe(11);
    for (const guide of STANDARD_MAKING_GUIDES) {
      expect(guide.phases).toHaveLength(3);
      expect(standardMakingGuide(guide.id)).toBe(guide);
      expect(normalizeMakingGuide({ kind: 'standard', id: guide.id }, guide.operations[0])).toEqual({ kind: 'standard', id: guide.id });
    }
    expect(standardMakingGuide('missing')).toBeUndefined();
    expect(() => normalizeMakingGuide({ kind: 'standard', id: 'missing' }, 'insert')).toThrow(/standard making guide/);
    expect(() => normalizeMakingGuide({ kind: 'standard', id: 'nut-in-pocket' }, 'drill')).toThrow(/cannot be used for 'drill'/);
  });

  it('validates bounded, typed, theme-aware custom art without retaining arbitrary markup', () => {
    expect(normalizeMakingGuide(custom, 'insert')).toEqual(custom);
    const shape = (value: unknown) => normalizeMakingGuide({ ...custom, frames: [{ ...frame, shapes: [value] }] }, 'insert');
    expect(shape({ ...frame.shapes[3], onload: 'script', style: 'display: none' })).toEqual({ ...custom, frames: [{ ...frame, shapes: [frame.shapes[3]] }] });
    expect(() => shape({ ...frame.shapes[0], x: Infinity })).toThrow(/finite number/);
    expect(() => shape({ ...frame.shapes[1], r: 0 })).toThrow(/greater than zero/);
    expect(() => shape({ ...frame.shapes[1], move: { x: 0, y: MAKING_GUIDE_LIMITS.coordinate + 1 } })).toThrow(/move\.y/);
    expect(() => shape({ ...frame.shapes[2], strokeWidth: MAKING_GUIDE_LIMITS.strokeWidth + 1 })).toThrow(/strokeWidth/);
    expect(() => shape({ ...frame.shapes[3], fill: 'url(file.svg)' })).toThrow(/fill/);
    expect(() => shape({ type: 'path', d: 'M 10 10 <script>' })).toThrow(/plain text/);
    expect(() => shape({ type: 'path', d: 'M 10 10 L 1e999 0' })).toThrow(/finite number/);
    expect(() => shape({ type: 'path', d: 'M 10 10 R 20 0' })).toThrow(/SVG path commands/);
    expect(() => normalizeMakingGuide({ ...custom, title: '<em>Guide</em>' }, 'insert')).toThrow(/title.*plain text/);
    expect(() => normalizeMakingGuide({ ...custom, frames: Array(MAKING_GUIDE_LIMITS.frames + 1).fill(frame) }, 'insert')).toThrow(/\.frames/);
    expect(() => normalizeMakingGuide({ ...custom, frames: [{ ...frame, shapes: [] }] }, 'insert')).toThrow(/\.shapes/);
  });

  it('infers only clear procedures from older machining and insert instructions', () => {
    const shaft = { feature: 'shaft' as const, diameter: 8 };
    const hole = { feature: 'hole' as const, diameter: 8 };
    expect(inferMakingGuide({ op: 'ream' })).toEqual({ kind: 'standard', id: 'ream-hole' });
    expect(inferMakingGuide({ op: 'thread', note: 'Tap the hole', on: [hole] })).toEqual({ kind: 'standard', id: 'tap-hole' });
    expect(inferMakingGuide({ op: 'thread', note: 'Tap the hole', on: [shaft] })).toBeUndefined();
    expect(inferMakingGuide({ op: 'thread', note: 'Thread mill this hole', on: [hole] })).toBeUndefined();
    expect(inferMakingGuide({ op: 'insert', note: 'M3 × 5.7 heat-set insert' })).toEqual({ kind: 'standard', id: 'heat-set-insert' });
    expect(inferMakingGuide({ op: 'insert', note: 'Press in the insert' })).toBeUndefined();
    expect(inferMakingGuide({ op: 'insert', note: 'Do not put the nut into the pocket.' })).toBeUndefined();
    expect(inferMakingGuide({ op: 'insert', note: 'Press the bearing into the housing' })).toEqual({ kind: 'standard', id: 'press-bearing' });
    expect(inferMakingGuide({ op: 'insert', note: 'Press the bearing into the housing', on: [shaft] })).toBeUndefined();
    expect(inferMakingGuide({ op: 'insert', note: 'Press the bearing onto the shaft' })).toBeUndefined();
    expect(inferMakingGuide({ op: 'insert', note: 'Press the bearing' })).toBeUndefined();
  });

  it('shows the H1 nut pocket step in Make and Bench without rewriting the stored route', () => {
    const parts = hexapodParts().filter((part) => part.name === 'Coxa bracket' || part.name === 'Tibia');
    expect(parts).toHaveLength(2);
    for (const part of parts) {
      const manufacturing = normalizeManufacturing({ process: part.process, steps: part.steps });
      expect(manufacturing.steps?.[1].guide).toBeUndefined();
      const plan = makePlan([{ moduleId: part.id, name: part.name, category: 'custom', quantity: 1, refs: ['P1'], sourcing: 'make', manufacturing }], () => undefined);
      const guide = plan.make[0].items[0].steps[1].guide;
      expect(guide).toEqual({ kind: 'standard', id: 'nut-in-pocket' });
      expect(plan.bench[0].guide).toBe(guide);
      expect(plan.bench[0].what).toMatch(/before the servo is fitted/);
    }
  });

  it('preserves explicitly chosen guides through the command, project package, and Build plan', () => {
    const library = () => undefined;
    let project = applyCommand(createProject('Guide fixture'), { type: 'module.define', module: {
      id: 'test.dock', name: 'Locator seat', geometry: { primitives: [{ shape: { type: 'box', size: [20, 20, 4] } }] }, manufacturing: { process: '3d-print' },
    } }, library).project;
    project = applyCommand(project, { type: 'part.add', moduleId: 'test.dock' }, library).project;
    const guide = { kind: 'standard', id: 'heat-set-insert' } satisfies MakingGuideRef;
    const steps = [{ op: 'print' }, { op: 'insert', note: 'An M3 nut into the pocket.', guide: custom }, { op: 'insert', guide }];
    project = applyCommand(project, { type: 'module.making', id: 'test.dock', steps }, library).project;
    const written = packProject({ project, library: [], generator: 'test' });
    const reopened = normalizeProject(unpackProject(readManifest(toJson(written.manifest)), (path) => written.texts[path]).project);
    const lookup = makeLookup(reopened, library);
    expect(lookup('test.dock')?.manufacturing?.steps).toEqual(steps);
    const plan = buildPlan(reopened, lookup);
    expect(plan.make[0].items[0].steps.map((s) => s.guide)).toEqual([undefined, custom, guide]);
    expect(plan.bench.map((s) => s.guide)).toEqual([custom, guide]);
  });
});
