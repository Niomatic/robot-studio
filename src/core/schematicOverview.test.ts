import { describe, expect, it } from 'vitest';
import { BUILTIN_CATALOG } from './catalog';
import { applyCommand, type Command } from './commands';
import { createProject, normalizeProject } from './project';
import { MAX_OVERVIEW_POSITIONS, normalizeSchematicOverview, schematicOverviewNodeKeys, schematicOverviewPositions } from './schematicOverview';
import type { Project } from './types';

const lookup = (id: string) => BUILTIN_CATALOG.find((def) => def.id === id);
const engineering = ({ schematicOverview: _overview, updatedAt: _time, ...project }: Project) => project;

function fixture() {
  let project = createProject('Saved robot overview');
  const run = (command: Command) => { const result = applyCommand(project, command, lookup); project = result.project; return result.result; };
  const first = String(run({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000', boardId: 'PCB1' }).id);
  const second = String(run({ type: 'part.add', moduleId: 'passive.resistor.mrs25-1000', boardId: 'PCB1' }).id);
  run({ type: 'pcb.place', partId: first, x: 10, y: 10 });
  run({ type: 'pcb.place', partId: second, x: 30, y: 10 });
  run({ type: 'net.connect', pins: [{ partId: first, pinId: '1' }, { partId: second, pinId: '1' }], name: 'REAL_LINK' });
  const extra = String(run({ type: 'board.create', name: 'Peripheral control' }).id);
  return { get project() { return project; }, extra, run };
}

describe('persisted System Overview positions', () => {
  it('patches independent node moves, supports individual/default resets, and preserves every engineering field', () => {
    const t = fixture(), before = structuredClone(t.project);
    const dragged = { 'board:PCB1': { x: 422, y: 288 } };
    t.run({ type: 'overview.layout.set', projectId: t.project.id, positions: dragged });
    dragged['board:PCB1'].x = 999;
    t.run({ type: 'overview.layout.set', projectId: t.project.id, positions: { actuators: { x: 830, y: 190 }, batteries: { x: 140, y: 210 } } });
    expect(schematicOverviewPositions(t.project)).toEqual({ 'board:PCB1': { x: 422, y: 288 }, actuators: { x: 830, y: 190 }, batteries: { x: 140, y: 210 } });
    t.run({ type: 'overview.layout.set', positions: { batteries: null } });
    expect(schematicOverviewPositions(t.project)).not.toHaveProperty('batteries');
    expect(schematicOverviewPositions(t.project)['board:PCB1']).toEqual({ x: 422, y: 288 });
    expect(engineering(t.project)).toEqual(engineering(before));
    t.run({ type: 'overview.layout.set', positions: {} });
    expect(t.project.schematicOverview).toBeUndefined();
    expect(engineering(t.project)).toEqual(engineering(before));
  });

  it('persists exact absolute coordinates across reopen while legacy projects keep default positions implicit', () => {
    const t = fixture();
    expect(schematicOverviewPositions(createProject())).toEqual({});
    t.run({ type: 'overview.layout.set', positions: { [`board:${t.extra}`]: { x: -100, y: 100000 }, modules: { x: 510.125, y: 402.5 } } });
    const reopened = normalizeProject(JSON.parse(JSON.stringify(t.project)));
    expect(schematicOverviewPositions(reopened)).toEqual(schematicOverviewPositions(t.project));
    expect(schematicOverviewNodeKeys(reopened)).toEqual(['board:PCB1', `board:${t.extra}`, 'actuators', 'batteries', 'modules']);
    const read = schematicOverviewPositions(reopened);
    read.modules.x = 0;
    expect(reopened.schematicOverview!.positions.modules.x).toBe(510.125);
  });

  it('rejects a stale project or any stale target before applying another valid node from the same batch', () => {
    const t = fixture();
    t.run({ type: 'overview.layout.set', positions: { actuators: { x: 810, y: 230 } } });
    const before = structuredClone(t.project);
    expect(() => t.run({ type: 'overview.layout.set', projectId: 'different-project', positions: { actuators: { x: 900, y: 200 } } })).toThrow(/different project/);
    expect(() => t.run({ type: 'overview.layout.set', positions: { actuators: { x: 900, y: 200 }, 'board:deleted': { x: 300, y: 100 } } })).toThrow(/no longer exists/);
    expect(() => t.run({ type: 'overview.layout.set', positions: { 'part:U1': null } })).toThrow(/no longer exists/);
    expect(t.project).toEqual(before);
  });

  it('compares the moved node atomically while allowing a concurrent change to another node', () => {
    const t = fixture();
    t.run({ type: 'overview.layout.set', positions: { modules: { x: 500, y: 430 } } });
    t.run({ type: 'overview.layout.set', positions: { actuators: { x: 820, y: 220 } }, expected: { actuators: null } });
    expect(schematicOverviewPositions(t.project).modules).toEqual({ x: 500, y: 430 });
    const previous = { ...t.project.schematicOverview!.positions.actuators };
    t.run({ type: 'overview.layout.set', positions: { actuators: { x: 840, y: 240 } } });
    const before = structuredClone(t.project);
    expect(() => t.run({ type: 'overview.layout.set', positions: { modules: { x: 510, y: 440 }, actuators: { x: 900, y: 200 } }, expected: { actuators: previous } })).toThrow(/changed since/);
    expect(t.project).toEqual(before);
    t.run({ type: 'overview.layout.set', positions: { actuators: null }, expected: { actuators: { x: 840, y: 240 } } });
    expect(schematicOverviewPositions(t.project)).toEqual({ modules: { x: 500, y: 430 } });
  });

  it('rejects malformed expectations, expectations outside the patch and reset-all preconditions that name another target', () => {
    const t = fixture(), before = structuredClone(t.project);
    for (const expected of [null, [], { actuators: { x: Infinity, y: 0 } }, { missing: null }, { batteries: null }]) {
      expect(() => t.run({ type: 'overview.layout.set', positions: { actuators: { x: 800, y: 220 } }, expected } as never)).toThrow();
    }
    expect(() => t.run({ type: 'overview.layout.set', positions: {}, expected: { actuators: null } })).toThrow(/only targets/);
    expect(t.project).toEqual(before);
  });

  it.each([{ x: NaN, y: 0 }, { x: Infinity, y: 0 }, { x: 0, y: -100001 }, { x: '20', y: 10 }, { x: 10 }, { x: 10, y: 20, z: 30 }, null])('fails closed on invalid stored coordinates: %j', (at) => {
    const project = createProject();
    project.schematicOverview = { positions: { actuators: at } } as never;
    expect(() => normalizeSchematicOverview(project)).toThrow(/finite x\/y/);
  });

  it('prunes a removed board at command time and on reopen without replacing the other diagram positions', () => {
    const t = fixture();
    t.run({ type: 'overview.layout.set', positions: { [`board:${t.extra}`]: { x: 400, y: 500 }, modules: { x: 500, y: 400 } } });
    t.run({ type: 'board.remove', id: t.extra });
    expect(t.project.schematicOverview?.positions).toEqual({ modules: { x: 500, y: 400 } });
    const stale = structuredClone(t.project);
    stale.schematicOverview!.positions['board:REMOVED'] = { x: 1, y: 2 };
    expect(normalizeProject(JSON.parse(JSON.stringify(stale))).schematicOverview?.positions).toEqual({ modules: { x: 500, y: 400 } });
  });

  it('bounds record size and rejects malformed persisted containers or unknown node-key syntax', () => {
    const project = createProject();
    for (const invalid of [null, [], {}, { positions: [] }, { positions: {}, extra: true }, { positions: { overview: { x: 1, y: 2 } } }, { positions: Object.fromEntries(Array.from({ length: MAX_OVERVIEW_POSITIONS + 1 }, (_, index) => [`board:B${index}`, { x: 1, y: 2 }])) }]) {
      expect(() => normalizeSchematicOverview({ ...project, schematicOverview: invalid } as never)).toThrow();
    }
  });
});
