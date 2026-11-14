import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerElectricalTools } from './electricalTools';
import { registerSchematicTools } from './schematicTools';
import { registerWindowTools } from './windowTools';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'robot-electrical-inventory-'));
  const store = new ProjectStore(root);
  const assembly = String(store.dispatch({ type: 'assembly.create', name: 'Front leg' }, 'test').id);
  const boardId = String(store.dispatch({ type: 'board.create', name: 'Vision controller' }, 'test').id);
  const sheetId = String(store.dispatch({ type: 'schematic.sheet.create', boardId, name: 'Camera interface' }, 'test').id);
  const add = (moduleId: string, onBoard = false) => String(store.dispatch({ type: 'part.add', moduleId, position: [0, 0, 0], assemblyId: assembly, ...(onBoard ? { boardId, schematicSheetId: sheetId } : {}) }, 'test').id);
  const module = add('controller.esp32-devkit-v1', true);
  const actuator = add('motor.servo.ds3218');
  const battery = add('power.battery.lipo-2s-5000');
  const resistor = add('passive.resistor.mrs25-1000');
  const handlers = new Map<string, (args: Record<string, unknown>) => unknown>();
  const tool: ToolRegistrar = (name, _options, handler) => handlers.set(name, handler as (args: Record<string, unknown>) => unknown);
  const context = { store } as McpContext;
  registerElectricalTools(tool, context);
  registerSchematicTools(tool, context, (command) => store.dispatch(command, 'test'));
  registerWindowTools(tool, context);
  const call = (name: string, args: Record<string, unknown> = {}) => handlers.get(name)!(args) as Record<string, any>;
  return { root, store, boardId, sheetId, assembly, module, actuator, battery, resistor, call };
}

describe('robot-specific schematic MCP navigation', () => {
  it('lists four groups and cross-lists one mounted bought module without creating internal sheets or duplicate parts', () => {
    const t = fixture();
    try {
      const before = JSON.stringify(t.store.project);
      const structure = t.call('get_schematic_structure');
      expect(structure.groups.map((group: { id: string }) => group.id)).toEqual(['boards', 'actuators', 'batteries', 'modules']);
      const boards = structure.groups[0].boards;
      expect(boards.find((board: { id: string }) => board.id === t.boardId).sheets.map((sheet: { id: string }) => sheet.id)).toEqual(['SCH1', t.sheetId]);
      expect(structure.groups[1].parts.map((part: { id: string }) => part.id)).toEqual([t.actuator]);
      expect(structure.groups[2].parts.map((part: { id: string }) => part.id)).toEqual([t.battery]);
      expect(structure.groups[3].internalDefinition).toBe('predefined');
      expect(structure.groups[3].parts).toHaveLength(1);
      expect(structure.groups[3].parts[0]).toMatchObject({ id: t.module, boardId: t.boardId, sheet: { boardId: t.boardId, sheetId: t.sheetId } });
      expect(structure.groups[3].parts[0]).not.toHaveProperty('sheets');
      expect(t.call('get_schematic_sheet', { boardId: t.boardId, sheetId: t.sheetId }).parts.map((part: { id: string }) => part.id)).toEqual([t.module]);
      expect(structure.unassignedComponents).toEqual([t.resistor]);
      expect(JSON.stringify(t.store.project)).toBe(before);
    } finally { t.store.flush(); }
  });

  it('recovers shared MCP state after selected page, board and assembly deletion', () => {
    const t = fixture();
    try {
      t.call('set_ui_state', { workspace: 'schematic', schematicSection: 'boards', boardId: t.boardId, schematicSheetId: t.sheetId, selection: [t.module] });
      expect(t.call('get_ui_state')).toMatchObject({ boardId: t.boardId, schematicSheetId: t.sheetId, selection: [t.module] });
      t.store.dispatch({ type: 'schematic.sheet.remove', boardId: t.boardId, id: t.sheetId }, 'test');
      expect(t.call('get_ui_state')).toMatchObject({ boardId: t.boardId, schematicSection: 'boards', schematicSheetId: 'SCH1' });
      t.store.dispatch({ type: 'board.remove', id: t.boardId }, 'test');
      expect(t.call('get_ui_state')).toMatchObject({ boardId: null, schematicSection: 'overview', schematicSheetId: null });
      t.store.undo('test');
      t.call('set_ui_state', { schematicSection: 'modules', schematicAssemblyId: t.assembly });
      expect(t.call('get_schematic_structure').groups[3].parts[0]).toMatchObject({ id: t.module, boardId: t.boardId, sheet: { boardId: t.boardId, sheetId: 'SCH1' } });
      t.store.dispatch({ type: 'assembly.remove', id: t.assembly }, 'test');
      expect(t.call('get_ui_state')).toMatchObject({ schematicSection: 'modules', schematicAssemblyId: null });
    } finally { t.store.flush(); }
  });

  it('rejects an invalid sheet file before replacing a currently open project', () => {
    const t = fixture();
    try {
      const invalid = structuredClone(t.store.project);
      invalid.boards![1].sheets![1].name = '';
      const path = join(t.root, 'invalid-sheet.rsproj');
      const text = JSON.stringify(invalid);
      writeFileSync(path, text);
      const before = t.store.project;
      const file = t.store.filePath;
      expect(() => t.store.openFile(path, 'test')).toThrow('name');
      expect(t.store.project).toBe(before);
      expect(t.store.filePath).toBe(file);
      expect(readFileSync(path, 'utf8')).toBe(text);
    } finally { t.store.flush(); }
  });
});
