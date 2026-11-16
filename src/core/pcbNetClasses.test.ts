import { expect, it } from 'vitest';
import { applyCommand } from './commands';
import { boardLayout } from './boards';
import { normalizePcbNetClasses, type PcbNetClass, type PcbNetClasses } from './pcbNetClasses';
import { pcbConfiguration } from './pcbConfiguration';
import { packProject, unpackProject } from './package';
import { createProject, makeLookup, normalizeProject } from './project';
import type { ModuleDef, Project } from './types';

const base: PcbNetClass = { id: 'Logic', name: 'Logic signals', trackWidth: .35, minWidth: .2, maxWidth: .6, clearance: .3 };
const config = (): PcbNetClasses => ({ classes: [{ ...base }], assignments: [{ netId: 'N1', classId: base.id }] });
const module: ModuleDef = { id: 'test.netclass', name: 'Header', domain: 'electronic', category: 'connector', specs: {}, geometry: { primitives: [{ shape: { type: 'box', size: [5, 5, 2] } }] }, pins: [{ id: '1', name: 'Signal', kind: 'passive', pos: [0, 0] }, { id: '2', name: 'Power', kind: 'power_in', pos: [0, 2.54] }], footprint: { width: 5, height: 5 } };
function fixture(): Project {
  const project = createProject('Net class fixture'); project.customModules = [structuredClone(module)];
  project.parts = ['J1', 'J2'].map((id) => ({ id, name: id, moduleId: module.id, boardId: 'PCB1', position: [0, 0, 0], rotation: [0, 0, 0] }));
  project.nets = ['N1', 'N2'].map((id, i) => ({ id, name: id, nodes: project.parts.map((part) => ({ partId: part.id, pinId: String(i + 1) })) }));
  project.pcb.placements = { J1: { x: 10, y: 20, rotation: 0, side: 'top' }, J2: { x: 40, y: 20, rotation: 0, side: 'top' } }; return project;
}
const lookup = (project: Project) => makeLookup(project, () => undefined);

it('normalizes explicit class membership without changing caller data and supports inherited or standard via dimensions', () => {
  const raw = config(); raw.classes[0].name = ' Logic signals ';
  const before = structuredClone(raw), parsed = normalizePcbNetClasses(raw);
  expect(parsed).toEqual(config()); expect(raw).toEqual(before);
  parsed.assignments.length = 0; expect(raw.assignments).toHaveLength(1);
  expect(normalizePcbNetClasses({ classes: [{ ...base, viaDrill: .4, viaDiameter: .6 }] }).classes[0]).toMatchObject({ viaDrill: .4, viaDiameter: .6 });
  expect(normalizePcbNetClasses({})).toEqual({ classes: [], assignments: [] });
});

it('rejects ambiguous class identities, invalid numeric rules, malformed or duplicate membership and unsupported fields', () => {
  const invalid = [
    null, [], { extra: true }, { classes: [{ ...base, extra: true }] },
    { classes: [base, base] }, { classes: [base, { ...base, id: 'Second', name: 'LOGIC SIGNALS' }] }, { classes: [{ ...base, name: 'Default' }] },
    ...[{ id: 'bad id' }, { name: '' }, { minWidth: .09 }, { minWidth: .5, trackWidth: .4 }, { maxWidth: .1 }, { trackWidth: .7 }, { maxWidth: Infinity }, { clearance: .09 }, { clearance: 5.1 }, { viaDrill: .4 }, { viaDiameter: .8 }, { viaDrill: .4, viaDiameter: .59 }].map((change) => ({ classes: [{ ...base, ...change }] })),
    { ...config(), assignments: [{ netId: 'N1', classId: 'missing' }] }, { ...config(), assignments: [...config().assignments, ...config().assignments] },
    { ...config(), assignments: [{ netId: '', classId: base.id }] }, { ...config(), assignments: [{ netId: 'N1', classId: base.id, extra: true }] },
  ];
  for (const value of invalid) expect(() => normalizePcbNetClasses(value)).toThrow();
  expect(() => normalizePcbNetClasses({ classes: Array.from({ length: 129 }, (_, i) => ({ ...base, id: `C${i}`, name: `Class ${i}` })) })).toThrow(/128/);
  expect(() => normalizePcbNetClasses({ classes: [base], assignments: Array.from({ length: 4097 }, (_, i) => ({ netId: `N${i}`, classId: base.id })) })).toThrow(/4096/);
});

it('saves whole class configurations with field-specific CAS and explicit clear while preserving unrelated edits', () => {
  const original = fixture(), initial = config();
  const first = applyCommand(original, { type: 'pcb.configure', configuration: { netClasses: initial }, expected: { netClasses: null } }, lookup(original)).project;
  initial.classes[0].clearance = 1; expect(first.pcb.netClasses).toEqual(config()); expect(original.pcb.netClasses).toBeUndefined();
  const other = applyCommand(first, { type: 'pcb.configure', configuration: { stackup: { solderMaskColor: 'red' } } }, lookup(first)).project;
  const modified = config(); modified.classes[0].maxWidth = .8;
  const second = applyCommand(other, { type: 'pcb.configure', configuration: { netClasses: modified }, expected: { netClasses: config() } }, lookup(other)).project;
  expect(pcbConfiguration(second.pcb).stackup.solderMaskColor).toBe('red');
  expect(() => applyCommand(second, { type: 'pcb.configure', configuration: { netClasses: null }, expected: { netClasses: config() } }, lookup(second))).toThrow(/changed since/);
  expect(() => applyCommand(second, { type: 'pcb.configure', configuration: { width: 90 }, expected: { netClasses: modified } }, lookup(second))).toThrow(/must also be edited/);
  const cleared = applyCommand(second, { type: 'pcb.configure', configuration: { netClasses: null }, expected: { netClasses: modified } }, lookup(second)).project;
  expect(cleared.pcb.netClasses).toBeUndefined(); expect(Object.hasOwn(pcbConfiguration(cleared.pcb), 'netClasses')).toBe(false);
  expect(() => applyCommand(original, { type: 'pcb.configure', configuration: { netClasses: { ...config(), assignments: [{ netId: 'outside', classId: base.id }] } } }, lookup(original))).toThrow(/outside this board/);
});

it('round-trips board-local classes in project files and packages and rejects corrupt saved references', () => {
  let project = fixture(); project = applyCommand(project, { type: 'pcb.configure', configuration: { netClasses: config() } }, lookup(project)).project;
  const created = applyCommand(project, { type: 'board.create', name: 'Second' }, lookup(project)), secondary = String(created.result.boardId);
  project = applyCommand(created.project, { type: 'board.assign', partIds: ['J2'], boardId: secondary }, lookup(created.project)).project;
  const other = { classes: [{ ...base, id: 'Bus', name: 'Bus', trackWidth: .5 }], assignments: [{ netId: 'N1', classId: 'Bus' }] };
  project = applyCommand(project, { type: 'pcb.configure', boardId: secondary, configuration: { netClasses: other } }, lookup(project)).project;
  const loaded = normalizeProject(JSON.parse(JSON.stringify(project)));
  expect(loaded.pcb.netClasses).toEqual(config()); expect(boardLayout(loaded, secondary).netClasses).toEqual(other);
  const pkg = packProject({ project, library: [], generator: 'netclass-test' });
  expect(normalizeProject(unpackProject(pkg.manifest, (path) => pkg.texts[path]).project).pcb.netClasses).toEqual(config());
  const malformed = structuredClone(project); boardLayout(malformed, secondary).netClasses!.assignments[0].netId = 'gone';
  expect(() => normalizeProject(malformed)).toThrow(/outside this board/);
});

it('retargets sole or identical assignments on net merge and rejects incompatible classes atomically', () => {
  const original = fixture(), assigned = config(); assigned.assignments = [{ netId: 'N2', classId: base.id }]; original.pcb.netClasses = assigned;
  const merge = { type: 'net.connect' as const, net: 'N1', pins: [{ partId: 'J1', pinId: '1' }, { partId: 'J1', pinId: '2' }] };
  const merged = applyCommand(original, merge, lookup(original)).project;
  expect(merged.pcb.netClasses!.assignments).toEqual([{ netId: 'N1', classId: base.id }]);
  original.pcb.netClasses.assignments.push({ netId: 'N1', classId: base.id });
  expect(applyCommand(original, merge, lookup(original)).project.pcb.netClasses!.assignments).toEqual([{ netId: 'N1', classId: base.id }]);
  original.pcb.netClasses.classes.push({ ...base, id: 'Other', name: 'Other' }); original.pcb.netClasses.assignments[0].classId = 'Other';
  const before = structuredClone(original);
  expect(() => applyCommand(original, merge, lookup(original))).toThrow(/different net classes/); expect(original).toEqual(before);
});

it('prunes assignments only when electrical membership leaves a board or the net is removed', () => {
  const source = fixture(); source.pcb.netClasses = config();
  const created = applyCommand(source, { type: 'board.create', name: 'Second' }, lookup(source)), id = String(created.result.boardId);
  const partial = applyCommand(created.project, { type: 'board.assign', partIds: ['J2'], boardId: id }, lookup(created.project)).project;
  expect(partial.pcb.netClasses!.assignments).toEqual(config().assignments); expect(boardLayout(partial, id).netClasses).toBeUndefined();
  const all = applyCommand(partial, { type: 'board.assign', partIds: ['J1'], boardId: id }, lookup(partial)).project;
  expect(all.pcb.netClasses!.assignments).toEqual([]); expect(all.pcb.netClasses!.classes).toEqual(config().classes);
  expect(applyCommand(source, { type: 'net.remove', net: 'N1' }, lookup(source)).project.pcb.netClasses!.assignments).toEqual([]);
  expect(applyCommand(source, { type: 'net.disconnect', pins: [{ partId: 'J1', pinId: '1' }] }, lookup(source)).project.pcb.netClasses!.assignments).toEqual([]);
});
