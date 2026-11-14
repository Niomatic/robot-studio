import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { runChecks } from './checks';
import { applyCommand, type Command } from './commands';
import { PART_GROUPS, groupCounts, groupOf, groupViews, moduleGroup } from './groups';
import { createProject, makeLookup, normalizeModule, normalizeProject } from './project';
import type { ModuleLookup, Project } from './types';

const library: ModuleLookup = (id) => BUILTIN_CATALOG.find((m) => m.id === id);
const box = { primitives: [{ shape: { type: 'box', size: [10, 10, 2] } }] };

/** Runs commands on a project and returns it with the lookup that sees its own modules. */
function build(...cmds: Command[]): { project: Project; lookup: ModuleLookup } {
  let project = createProject('Groups');
  for (const cmd of cmds) project = applyCommand(project, cmd, library).project;
  return { project, lookup: makeLookup(project, library) };
}

const firstOf = (category: string) => BUILTIN_CATALOG.find((m) => m.category === category)!;

describe('the five standard groups', () => {
  it('puts every catalog module in a group, by its category', () => {
    for (const def of BUILTIN_CATALOG) expect(PART_GROUPS).toContain(moduleGroup(def));
    expect(moduleGroup(firstOf('motor'))).toBe('motion');
    expect(moduleGroup(firstOf('bearing'))).toBe('motion');
    expect(moduleGroup(firstOf('controller'))).toBe('electronics');
    expect(moduleGroup(firstOf('fastener'))).toBe('structure');
  });

  it('lets a module say its own group, and refuses one that does not exist', () => {
    expect(moduleGroup(normalizeModule({ id: 'test.shell', name: 'Shell', geometry: box, group: 'cover' }, 'project'))).toBe('cover');
    expect(moduleGroup(normalizeModule({ id: 'test.plate', name: 'Plate', geometry: box }, 'project'))).toBe('structure');
    expect(() => normalizeModule({ id: 'test.bad', name: 'Bad', geometry: box, group: 'decor' }, 'project')).toThrow(/group must be one of/);
  });

  it('moves a part to another group and back to the group of its module', () => {
    const start = build({ type: 'module.define', module: { id: 'test.panel', name: 'Panel', geometry: box } }, { type: 'part.add', moduleId: 'test.panel' }, { type: 'part.add', moduleId: firstOf('motor').id });
    const [panel, motor] = start.project.parts;
    expect(groupCounts(start.project, start.lookup)).toMatchObject({ structure: 1, motion: 1, cover: 0 });

    const covered = applyCommand(start.project, { type: 'part.group', ids: [panel.id], group: 'cover' }, library).project;
    expect(covered.parts[0].group).toBe('cover');
    expect(groupCounts(covered, start.lookup)).toMatchObject({ structure: 0, cover: 1 });

    // Asking for the group the module already gives leaves nothing on the part.
    const same = applyCommand(covered, { type: 'part.group', ids: [motor.id], group: 'motion' }, library).project;
    expect(same.parts[1].group).toBeUndefined();

    const back = applyCommand(covered, { type: 'part.group', ids: [panel.id], group: null }, library).project;
    expect(back.parts[0].group).toBeUndefined();
    expect(groupOf(back.parts[0], start.lookup(panel.moduleId))).toBe('structure');

    expect(() => applyCommand(start.project, { type: 'part.group', ids: ['nope'], group: 'cover' }, library)).toThrow(/does not exist/);
    expect(() => applyCommand(start.project, { type: 'part.group', ids: [panel.id], group: 'decor' as never }, library)).toThrow(/group is one of/);
  });

  it('drops a group it does not know when a project file is loaded', () => {
    const { project } = build({ type: 'module.define', module: { id: 'test.panel', name: 'Panel', geometry: box } }, { type: 'part.add', moduleId: 'test.panel' });
    const raw = structuredClone(project) as any;
    raw.parts[0].group = 'decor';
    expect(normalizeProject(raw).parts[0].group).toBeUndefined();
    raw.parts[0].group = 'cover';
    expect(normalizeProject(raw).parts[0].group).toBe('cover');
  });

  it('asks a cable or hose for how tightly it may bend', () => {
    const cable = { id: 'test.cable', name: 'Servo cable', geometry: box, group: 'wiring' };
    const loose = build({ type: 'module.define', module: cable }, { type: 'part.add', moduleId: 'test.cable' });
    expect(runChecks(loose.project, loose.lookup).map((i) => i.code)).toContain('group.flex');

    const stated = build({ type: 'module.define', module: { ...cable, specs: { min_bend_radius_mm: 12 } } }, { type: 'part.add', moduleId: 'test.cable' });
    expect(runChecks(stated.project, stated.lookup).map((i) => i.code)).not.toContain('group.flex');
  });

  it('keeps only real groups and real ways of drawing them', () => {
    expect(groupViews({ cover: 'hidden', structure: 'faded', motion: 'shown', decor: 'hidden', wiring: 'blue' })).toEqual({ cover: 'hidden', structure: 'faded' });
  });
});
