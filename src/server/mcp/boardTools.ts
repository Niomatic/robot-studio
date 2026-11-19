import { z } from 'zod';
import { boardPart, robotBoards, storedBoardModule } from '@core/boardModule';
import { boardById, boardLayout, boardOfPart, interBoardNets, partsForBoard, projectBoards } from '@core/boards';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

/** Physical boards own members/layouts; their cable connections derive from shared nets. */
export function registerBoardTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  const vec3 = z.tuple([z.number(), z.number(), z.number()]);
  tool('list_boards', { description: 'Named independent circuit boards, their member parts and PCB sizes, plus unassigned/off-board electrical parts and net bundles between boards. Each board says where it is in the robot: `robot.partId` is the part that is this board in 3D (null = not placed there yet: place_board_in_robot) and `robot.inSync` whether that part is as the PCB is now. No inferred connector hardware or duplicated nets.' }, () => {
    const p = store.project, robot = new Map(robotBoards(p, store.lookup).map((item) => [item.boardId, { partId: item.partId, inSync: item.inSync }]));
    return {
      boards: projectBoards(p).map((board, index) => {
        const pcb = boardLayout(p, board.id);
        return { id: board.id, name: board.name, description: board.description, primary: index === 0, parts: partsForBoard(p, board.id).map((part) => part.id), width: pcb.width, height: pcb.height, placed: Object.keys(pcb.placements), robot: robot.get(board.id) };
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
  tool('place_board_in_robot', {
    description: 'Put a circuit board of the project into the 3D assembly of the robot. The board is ONE module made from its PCB — outline, stack thickness, every drill, a mounting point at each mounting hole (ports hole_<ID>_bottom: what the board stands on; hole_<ID>_top: what stands on the board; hole_<ID>_screw: a screw from above) and a site for each component placed on the PCB (site_<PART>). It is never modelled or edited by hand: change the board with the PCB tools and it follows. Every component placed on the PCB is seated on the board where the PCB has it and held there (it moves with the board). Frame of the board: origin at the middle of its outline box, +X right and +Y up seen from the top, z = 0 its bottom face. A board is in the robot once. `replace` names a part that was modelled by hand as this board (same size, same frame): it becomes the board where it stands, keeping its id, pose, wires and the mates whose mounting points are still there. Returns partId and the port ids; mount it with mate_parts onto its hole ports.',
    write: true,
    input: { boardId: z.string().optional().describe('Default: the primary board.'), assemblyId: z.string().optional(), name: z.string().optional(), position: vec3.optional(), rotation: vec3.optional(), replace: z.string().optional().describe('A part modelled by hand as this board, to become it.') },
  }, async (args) => {
    if (!ctx.boardRobot) throw new Error('This server has no board service.');
    return ctx.boardRobot.place(args, 'agent');
  });
  tool('sync_board_3d', {
    description: 'Bring the boards that are in the robot up to their PCBs now: the solid built again from outline, stack, holes and placements, what stands on a moved hole moved with it, every placed component seated where the PCB has it. The studio does this by itself in the background once nobody works in the PCB place (never while a PCB is being edited there), so call it only to have it at once — before capture_view of the robot, check_wiring or an interference check after PCB changes. Copper, pours, silkscreen and vias never change the 3D board. It is no Undo step of its own.',
    write: true,
  }, async () => {
    if (!ctx.boardRobot) throw new Error('This server has no board service.');
    const done = await ctx.boardRobot.sync();
    const p = store.project;
    return { updated: done.boards, boards: robotBoards(p, store.lookup).filter((board) => board.partId).map((board) => ({ ...board, moduleId: storedBoardModule(p, board.boardId)?.id, ports: storedBoardModule(p, board.boardId)?.ports?.map((port) => port.id), position: boardPart(p, board.boardId)?.position })) };
  });
  tool('remove_board', { description: 'Remove an additional board; keep its parts and wiring as unassigned. The primary legacy board cannot be removed. Undo restores the board.', write: true, input: { boardId: z.string() } }, ({ boardId }) => run({ type: 'board.remove', id: boardId }));
}
