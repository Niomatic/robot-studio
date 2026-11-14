import { describe, expect, it } from 'vitest';
import { PASSIVES } from '@core/catalog/passives';
import { createProject } from '@core/project';
import type { ModuleDef, PartInstance } from '@core/types';
import { electricalSystem } from './schematicSystem';
import { currentSchematicEndpoint, endpointParts, schematicDocument, schematicDocumentParts } from './schematicUi';

function fixture() {
  const defs = new Map<string, ModuleDef>();
  for (const role of ['component', 'module', 'actuator', 'battery'] as const) defs.set(role, { ...PASSIVES[0], id: role, electricalRole: role });
  const part = (id: string, moduleId: string, mounted: boolean): PartInstance => ({ id, name: id, moduleId, position: [0, 0, 0], rotation: [0, 0, 0], ...(mounted ? { boardId: 'PCB1' } : {}) });
  const project = { ...createProject('Electrical groups'), parts: [part('R1', 'component', true), part('DRV1', 'module', true), part('DRV2', 'module', false), part('M1', 'actuator', true), part('BT1', 'battery', true), part('C1', 'component', false)] };
  project.nets = [{ id: 'N1', name: 'BUS', nodes: project.parts.map((item) => ({ partId: item.id, pinId: '1' })) }];
  return { project, defs, lookup: (id: string) => defs.get(id) };
}

describe('four-group schematic projections', () => {
  it('cross-lists mounted modules without duplicating their electrical endpoints or changing PCB membership', () => {
    const t = fixture();
    const before = structuredClone(t.project);
    const system = electricalSystem(t.project, t.lookup);
    expect(system.nodes.find((node) => node.kind === 'board')!.parts.map((part) => part.id)).toEqual(['R1', 'DRV1']);
    expect(system.nodes.find((node) => node.kind === 'modules')!.parts.map((part) => part.id)).toEqual(['DRV1', 'DRV2']);
    expect(system.links).toHaveLength(1);
    expect(system.links[0].net).toBe(t.project.nets[0]);
    expect(system.links[0].endpoints.map((endpoint) => [endpoint.nodeId, endpoint.pins.map((pin) => pin.partId)])).toEqual([
      ['board:PCB1', ['R1', 'DRV1']], ['modules', ['DRV2']], ['actuators', ['M1']], ['batteries', ['BT1']],
    ]);
    expect(system.loose.map((part) => part.id)).toEqual(['C1']);
    expect(t.project).toEqual(before);
  });

  it('filters board drawings only in the view while device inventories retain the same source parts', () => {
    const t = fixture();
    const board = schematicDocument(t.project, 'boards', 'PCB1', null, null)!;
    expect(board.sheetId).toBe('SCH1');
    expect(schematicDocumentParts(t.project, t.lookup, board).map((part) => part.id)).toEqual(['R1', 'DRV1']);
    const modules = schematicDocument(t.project, 'modules', 'PCB1', 'SCH1', null)!;
    expect(schematicDocumentParts(t.project, t.lookup, modules).map((part) => part.id)).toEqual(['DRV1', 'DRV2']);
    expect(t.project.parts.find((part) => part.id === 'M1')!.boardId).toBe('PCB1');
    expect(schematicDocument(t.project, 'boards', 'deleted', 'deleted', null)).toMatchObject({ boardId: 'PCB1', sheetId: 'SCH1' });
  });

  it('connection choices respect the four groups and reject removed boards, parts and pins', () => {
    const t = fixture();
    const endpoint = { section: 'boards' as const, boardId: 'PCB1', partId: 'DRV1', pinId: '1' };
    expect(endpointParts(t.project, t.lookup, endpoint).map((part) => part.id)).toEqual(['R1', 'DRV1']);
    expect(currentSchematicEndpoint(t.project, t.lookup, endpoint)).toEqual(endpoint);
    expect(currentSchematicEndpoint(t.project, t.lookup, { ...endpoint, partId: 'M1' }).partId).toBe('');
    expect(currentSchematicEndpoint(t.project, t.lookup, { ...endpoint, boardId: 'deleted' })).toMatchObject({ boardId: 'PCB1', partId: '', pinId: '' });
    t.defs.set('module', { ...t.defs.get('module')!, pins: [{ id: 'new', name: 'New pin', kind: 'passive' }] });
    expect(currentSchematicEndpoint(t.project, t.lookup, endpoint)).toMatchObject({ partId: 'DRV1', pinId: '' });
    t.project.parts = t.project.parts.filter((part) => part.id !== 'DRV1');
    expect(currentSchematicEndpoint(t.project, t.lookup, endpoint).partId).toBe('');
  });

  it('keeps one actuator document while retaining explicit filters for other device inventories', () => {
    const t = fixture();
    t.project.assemblies = [{ id: 'body', name: 'Body' }];
    for (const part of t.project.parts.filter((part) => ['BT1', 'DRV1', 'M1'].includes(part.id))) part.assemblyId = 'body';
    const actuators = schematicDocument(t.project, 'actuators', null, null, 'body')!;
    expect(actuators).toMatchObject({ name: 'Actuators', assemblyId: null, key: 'actuators:all' });
    expect(schematicDocumentParts(t.project, t.lookup, actuators).map((part) => part.id)).toEqual(['M1']);
    for (const [section, expected] of [['batteries', ['BT1']], ['modules', ['DRV1']]] as const) {
      const document = schematicDocument(t.project, section, null, null, 'body')!;
      expect(document.assemblyId).toBe('body');
      expect(document.name).toBe('Body');
      expect(schematicDocumentParts(t.project, t.lookup, document).map((part) => part.id)).toEqual(expected);
    }
  });
});
