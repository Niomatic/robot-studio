import { z } from 'zod';
import { boardById } from '@core/boards';
import type { Command } from '@core/commands';
import { boardSheets, partsForSchematicSheet, schematicSheetById, schematicSheetOfPart } from '@core/schematicSheets';
import type { McpContext, ToolRegistrar } from '../mcp';

/** Several drawings of one physical PCB, sharing the original parts and global nets. */
export function registerSchematicTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('list_schematic_sheets', { description: 'List the named schematic sheets of one control board, with editedAt: when what the sheet shows last changed (absent when no edit was recorded). Omit boardId for the primary board. A sheet is a drawing page, not another PCB or editable internals of a bought module.', input: { boardId: z.string().optional() } }, ({ boardId }) => {
    const board = boardById(store.project, boardId);
    return { boardId: board.id, sheets: boardSheets(store.project, board.id).map((sheet, index) => ({ ...sheet, primary: index === 0, parts: partsForSchematicSheet(store.project, board.id, sheet.id).map((part) => part.id) })) };
  });
  tool('get_schematic_sheet', { description: 'Read one drawing page with its real parts and global net references, including the physical board and drawing page of remote endpoints. Omitting sheetId reads the first sheet. The PCB is shared by all sheets of its board.', input: { boardId: z.string(), sheetId: z.string().optional() } }, ({ boardId, sheetId }) => {
    const project = store.project;
    const sheet = schematicSheetById(project, boardId, sheetId);
    const parts = partsForSchematicSheet(project, boardId, sheet.id);
    const ids = new Set(parts.map((part) => part.id));
    return { boardId, sheet, parts: parts.map((part) => ({ ...part, module: store.lookup(part.moduleId) })), nets: project.nets.filter((net) => net.nodes.some((node) => ids.has(node.partId))).map((net) => ({ ...net, endpoints: net.nodes.map((node) => ({ ...node, location: schematicSheetOfPart(project, node.partId) })) })) };
  });
  tool('create_schematic_sheet', { description: 'Add a named drawing sheet to an existing control board. It owns drawing membership only; the physical PCB, copper, nets and 3D assembly stay shared.', write: true, input: { boardId: z.string(), name: z.string().min(1).max(120), description: z.string().optional() } }, (args) => run({ type: 'schematic.sheet.create', ...args }));
  tool('update_schematic_sheet', { description: 'Rename a schematic sheet or edit its description while keeping its stable ID and electrical connections.', write: true, input: { boardId: z.string(), sheetId: z.string(), name: z.string().optional(), description: z.string().optional() } }, ({ boardId, sheetId, ...patch }) => run({ type: 'schematic.sheet.update', boardId, id: sheetId, patch }));
  tool('remove_schematic_sheet', { description: 'Remove an additional drawing sheet and return its parts to the first sheet. It keeps their positions, PCB copper, nets and 3D geometry. The first sheet cannot be removed. One undo restores the change.', write: true, input: { boardId: z.string(), sheetId: z.string() } }, ({ boardId, sheetId }) => run({ type: 'schematic.sheet.remove', boardId, id: sheetId }));
  tool('assign_to_schematic_sheet', { description: 'Move parts between drawing sheets of their existing physical board in one undo step. This never changes PCB placement or copper. For a physical board move, use assign_to_board with schematicSheetId.', write: true, input: { boardId: z.string(), sheetId: z.string(), partIds: z.array(z.string()).min(1) } }, (args) => run({ type: 'schematic.sheet.assign', ...args }));
}
