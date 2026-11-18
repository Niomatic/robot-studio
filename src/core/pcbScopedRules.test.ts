import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { describeScopedRule, hasNativeRules, normalizePcbScopedRule } from './pcbScopedRules';
import { pcbZoneFillSource } from './pcbZones';
import { createProject, makeLookup, normalizeProject } from './project';
import type { ModuleDef, Project } from './types';

const def: ModuleDef = { id: 'test.two', name: 'Two pins', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [] }, pins: [{ id: '1', name: '1', kind: 'passive', pos: [0, 0] }, { id: '2', name: '2', kind: 'passive', pos: [2.54, 0] }] };
const lookup = (project: Project) => makeLookup(project, () => def);
const board = (): Project => {
  let project = createProject('Rules');
  for (const x of [20, 40]) {
    project = applyCommand(project, { type: 'part.add', moduleId: def.id } as never, lookup(project)).project;
    project = applyCommand(project, { type: 'pcb.place', partId: project.parts.at(-1)!.id, x, y: 20 } as never, lookup(project)).project;
  }
  const [a, b] = project.parts.map((part) => part.id);
  project.nets = ['1', '2'].map((pinId, i) => ({ id: `N${i + 1}`, name: i ? 'GND' : 'MAINS_L', nodes: [{ partId: a, pinId }, { partId: b, pinId }] }));
  return project;
};
const run = (project: Project, command: Record<string, unknown>) => applyCommand(project, command as never, lookup(project));
const area = { kind: 'area', polygon: [[10, 10], [40, 10], [40, 30], [10, 30]] };

it('scopes a rule to nets, two net classes, layers or an area, and only tightens the board (brief 159)', () => {
  const { pcb } = board();
  expect(normalizePcbScopedRule({ id: 'HV', name: 'Mains side', scope: area, clearance: 1.5 }, pcb).scope).toMatchObject({ kind: 'area' });
  expect(normalizePcbScopedRule({ id: 'L', name: 'Outer', scope: { kind: 'layers', layers: ['top'] }, trackWidth: { min: .3, max: 2 } }, pcb).trackWidth).toEqual({ min: .3, max: 2 });
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Loose', scope: area, clearance: .1 }, pcb)).toThrow(/tightens/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Narrow', scope: area, trackWidth: { min: .1 } }, pcb)).toThrow(/tightens/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Inner', scope: { kind: 'layers', layers: ['inner1'] }, clearance: 1 }, pcb)).toThrow(/no inner1/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Nothing', scope: area }, pcb)).toThrow(/a clearance, a track width or both/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Classes', scope: { kind: 'classes', a: 'fast', b: 'power' }, clearance: 1 }, pcb)).toThrow(/it has none/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Two\nlines', scope: area, clearance: 1 }, pcb)).toThrow(/one line/);
  expect(() => normalizePcbScopedRule({ id: 'X', name: 'Nets', scope: { kind: 'nets', nets: ['N9'] }, clearance: 1 }, pcb, ['N1'])).toThrow(/N9 is not on this board/);
  expect(describeScopedRule(normalizePcbScopedRule({ id: 'S', name: 'S', scope: { kind: 'nets', nets: ['N1'] }, clearance: 2, trackWidth: { min: .5 } }, pcb), () => 'MAINS_L'))
    .toBe('Clearance ≥ 2 mm, track ≥ 0.5 mm · on MAINS_L');
});

it('sets and removes a rule in one step each, guarded, and makes the pours to be filled again', () => {
  const project = board(), before = pcbZoneFillSource(project, lookup(project));
  const set = run(project, { type: 'pcb.rule.set', rule: { id: 'HV', name: 'Mains side', scope: { kind: 'nets', nets: ['N1'] }, clearance: 2 }, expected: null });
  expect(set.project.pcb.scopedRules).toHaveLength(1);
  expect(hasNativeRules(set.project.pcb)).toBe(true);
  expect(pcbZoneFillSource(set.project, lookup(set.project))).not.toBe(before);
  expect(() => run(set.project, { type: 'pcb.rule.set', rule: { id: 'HV', name: 'Mains side', scope: area, clearance: 3 }, expected: null })).toThrow(/changed since/);
  const off = run(set.project, { type: 'pcb.rule.set', rule: { ...set.project.pcb.scopedRules![0], disabled: true } }).project;
  expect(hasNativeRules(off.pcb)).toBe(false);
  expect(run(set.project, { type: 'pcb.rule.remove', ids: ['HV'] }).project.pcb.scopedRules).toBeUndefined();
  // A board clearance raised past a rule's own is refused: the rule would no longer tighten it.
  expect(() => run(set.project, { type: 'pcb.configure', configuration: { rules: { clearance: 2.5 } } })).toThrow(/tightens/);
});

it('is saved, and a rule loses a net that left the board, and goes with its last', () => {
  const set = run(board(), { type: 'pcb.rule.set', rule: { id: 'HV', name: 'Mains side', scope: { kind: 'nets', nets: ['N1', 'N2'] }, clearance: 2 } }).project;
  expect(normalizeProject(JSON.parse(JSON.stringify(set))).pcb.scopedRules).toEqual(set.pcb.scopedRules);
  const lost = structuredClone(set); lost.nets = lost.nets.filter((net) => net.id !== 'N2');
  expect(normalizeProject(JSON.parse(JSON.stringify(lost))).pcb.scopedRules?.[0].scope).toEqual({ kind: 'nets', nets: ['N1'] });
  const none = structuredClone(set); none.nets = [];
  expect(normalizeProject(JSON.parse(JSON.stringify(none))).pcb.scopedRules).toBeUndefined();
});
