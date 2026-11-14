import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { McpContext, ToolRegistrar } from '../mcp';
import { ProjectStore } from '../store';
import { registerSchematicOverviewTools } from './schematicOverviewTools';

function fixture() {
  const store = new ProjectStore(mkdtempSync(join(tmpdir(), 'robot-overview-layout-')));
  const boardId = String(store.dispatch({ type: 'board.create', name: 'Peripheral' }, 'test').id);
  const handlers = new Map<string, (args: any) => any>();
  const tool: ToolRegistrar = (name, options, handler) => {
    expect(options.write === true).toBe(name === 'set_schematic_overview_layout');
    handlers.set(name, handler);
  };
  registerSchematicOverviewTools(tool, { store } as McpContext, (command) => store.dispatch(command, 'mcp'));
  return { store, boardId, read: () => handlers.get('get_schematic_overview_layout')!({}), set: (args: Record<string, unknown>) => handlers.get('set_schematic_overview_layout')!(args) };
}

it('reads canonical keys, batches positions in one undo step and preserves independent later patches', () => {
  const t = fixture();
  try {
    expect(t.read()).toEqual({ projectId: t.store.project.id, positions: {}, nodeKeys: ['board:PCB1', `board:${t.boardId}`, 'actuators', 'batteries', 'modules'] });
    t.set({ projectId: t.store.project.id, positions: { 'board:PCB1': { x: 500, y: 230 }, actuators: { x: 830, y: 220 } } });
    t.store.undo('test');
    expect(t.read().positions).toEqual({});
    t.store.redo('test');
    t.set({ positions: { batteries: { x: 100, y: 200 } } });
    expect(t.read().positions).toEqual({ 'board:PCB1': { x: 500, y: 230 }, actuators: { x: 830, y: 220 }, batteries: { x: 100, y: 200 } });
    t.set({ positions: {} });
    expect(t.read().positions).toEqual({});
    t.store.undo('test');
    expect(Object.keys(t.read().positions)).toHaveLength(3);
    const queried = t.read();
    queried.positions.actuators.x = 0;
    expect(t.read().positions.actuators.x).toBe(830);
  } finally { t.store.flush(); }
});

it('rejects project switches and deleted boards, with undo restoring the board and its saved position', () => {
  const t = fixture();
  try {
    const projectId = t.store.project.id;
    t.set({ projectId, positions: { [`board:${t.boardId}`]: { x: 410, y: 500 } } });
    t.store.dispatch({ type: 'board.remove', id: t.boardId }, 'test');
    expect(t.read().positions).toEqual({});
    expect(t.read().nodeKeys).not.toContain(`board:${t.boardId}`);
    expect(() => t.set({ projectId, positions: { [`board:${t.boardId}`]: { x: 420, y: 510 }, modules: { x: 550, y: 410 } } })).toThrow(/no longer exists/);
    t.store.undo('test');
    expect(t.read().positions[`board:${t.boardId}`]).toEqual({ x: 410, y: 500 });
    t.store.newProject('Another robot', 'test');
    expect(() => t.set({ projectId, positions: { actuators: { x: 900, y: 210 } } })).toThrow(/different project/);
    expect(t.read().positions).toEqual({});
  } finally { t.store.flush(); }
});

it('rejects a raced same-node drag through MCP while keeping unrelated agent edits', () => {
  const t = fixture();
  try {
    const source = t.read();
    t.set({ positions: { modules: { x: 500, y: 440 } } });
    t.set({ projectId: source.projectId, positions: { actuators: { x: 820, y: 220 } }, expected: { actuators: source.positions.actuators ?? null } });
    const draggedFrom = t.read().positions.actuators;
    t.set({ positions: { actuators: { x: 850, y: 240 } } });
    const before = structuredClone(t.store.project);
    expect(() => t.set({ projectId: source.projectId, positions: { actuators: { x: 880, y: 250 }, modules: { x: 520, y: 450 } }, expected: { actuators: draggedFrom } })).toThrow(/changed since/);
    expect(t.store.project).toEqual(before);
    expect(t.read().positions).toEqual({ actuators: { x: 850, y: 240 }, modules: { x: 500, y: 440 } });
  } finally { t.store.flush(); }
});
