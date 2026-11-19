import { z } from 'zod';
import { boardById, boardLayout, boardOfPart, interBoardNets, partsForBoard, projectBoards } from '@core/boards';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

/** Physical boards own members/layouts; their cable connections derive from shared nets. */
export function registerBoardTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  tool('list_boards', { description: 'Named independent circuit boards, their member parts and PCB sizes, plus unassigned/off-board electrical parts and net bundles between boards. No inferred connector hardware or duplicated nets.' }, () => {
    const p = store.project;
    return {
      boards: projectBoards(p).map((board, index) => {
        const pcb = boardLayout(p, board.id);
        return { id: board.id, name: board.name, description: board.description, primary: index === 0, parts: partsForBoard(p, board.id).map((part) => part.id), width: pcb.width, height: pcb.height, placed: Object.keys(pcb.placements) };
      }),
      unassigned: partsForBoard(p, null).filter((part) => store.lookup(part.moduleId)?.pins?.length).map((part) => part.id),
      connections: interBoardNets(p),
    };
  });
  tool('get_board', { description: 'Read one board sheet, its members, electrical connections and external endpoints. Board membership is distinct from physical footprint placement. Use set_ui_state with boardId and workspace=schematic to open it.', input: { boardId: z.string() } }, ({ boardId }) => {
    const p = store.project;
    const board = boardById(p, boardId);
    const parts = partsForBoard(p, boardId);
    const ids = new Set(parts.map((part) => part.id));
    return { ...board, pcb: boardLayout(p, boardId), parts: parts.map((part) => ({ ...part, module: store.lookup(part.moduleId) })), nets: p.nets.filter((net) => net.nodes.some((pin) => ids.has(pin.partId))).map((net) => ({ ...net, endpoints: net.nodes.map((pin) => ({ ...pin, boardId: boardOfPart(p, pin.partId) })) })) };
  });
  tool('get_board_connections', { description: 'Electrical net bundles linking independent boards and external parts. Endpoints keep original part/pin references; null boardId means off-board/unassigned. This is electrical connectivity, not a fabricated cable or connector BOM.' }, () => interBoardNets(store.project));
  tool('create_board', { description: 'Create an independent named schematic/PCB board. Its layout is separate from every other board. No parts move until assigned. It is measured in the units, and rebuilds its regions the way, the settings in effect say (pcb.units, pcb.regions — get_settings).', write: true, input: { name: z.string().min(1), description: z.string().optional(), width: z.number().optional(), height: z.number().optional() } }, (args) => {
    const settings = ctx.settings?.inEffect(store.project.preferences);
    return run({ type: 'board.create', ...args, ...(settings ? { units: settings['pcb.units'], ...(settings['pcb.regions'] === 'auto' ? { regionRebuild: 'auto' as const } : {}) } : {}) });
  });
  tool('update_board', { description: 'Rename a board or update its description without changing membership or copper.', write: true, input: { boardId: z.string(), name: z.string().optional(), description: z.string().optional() } }, ({ boardId, ...patch }) => run({ type: 'board.update', id: boardId, patch }));
  tool('assign_to_board', { description: 'Assign electrical parts to a board, optionally to a drawing schematicSheetId on that board, or null to make them external. Physical board moves clear affected prior footprint/copper and preserve global wiring. Use assign_to_schematic_sheet for page-only moves that keep copper. One undo restores the change.', write: true, input: { partIds: z.array(z.string()).min(1), boardId: z.string().nullable(), schematicSheetId: z.string().optional() } }, (args) => run({ type: 'board.assign', ...args }));
  tool('remove_board', { description: 'Remove an additional board; keep its parts and wiring as unassigned. The primary legacy board cannot be removed. Undo restores the board.', write: true, input: { boardId: z.string() } }, ({ boardId }) => run({ type: 'board.remove', id: boardId }));
}
