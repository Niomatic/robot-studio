import { z } from 'zod';
import type { Command } from '@core/commands';
import { boardById, boardLayout } from '@core/boards';
import { clearanceHoles } from '@core/library/fasteners';
import { pcbConfiguration, type PcbMountingHole } from '@core/pcbConfiguration';
import type { McpContext, ToolRegistrar } from '../mcp';
import { vec2 } from './schemas';

/**
 * A board's mounting holes one at a time (brief 170), as the window's Add mounting hole dialog makes them: sized for a screw by
 * ISO 273 (medium clearance, from the fastener library's thread table) or to a diameter, guarded by the holes as they were.
 */
export function registerPcbHoleTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  const holesOf = (boardId?: string) => { const id = boardById(ctx.store.project, boardId).id; return { id, holes: pcbConfiguration(boardLayout(ctx.store.project, id)).holes }; };

  tool('set_pcb_mounting_hole', {
    description: 'Add a non-plated mounting hole to a board, or move or resize one (by its id). Size it for a screw — screw "M3" gives ISO 273\'s medium clearance hole, 3.4 mm — or give its diameter. Board mm from the top-left corner, +Y down; it must lie on the board. Copper keeps its clearance from it (KiCad checks it); a keepout round it keeps the pours off (set_pcb_keepout). One guarded Undo step.',
    write: true,
    input: { ...scope, id: z.string().min(1).max(64).optional().describe('An existing hole to move or resize; left out, a new one (MH1, MH2 …)'), at: vec2, screw: z.string().optional().describe('M1.6 … M10: the ISO 273 medium clearance hole for it'), diameter: z.number().min(.3).max(50).optional() },
  }, ({ projectId, boardId, id, at, screw, diameter }) => {
    const board = holesOf(boardId);
    let size = diameter;
    if (screw !== undefined) {
      const row = clearanceHoles().find((item) => item.thread.toUpperCase() === screw.trim().toUpperCase());
      if (!row) throw new Error(`No ISO 273 clearance hole for "${screw}": give one of ${clearanceHoles().filter((item) => item.medium <= 13).map((item) => item.thread).join(', ')}, or a diameter.`);
      size = row.medium;
    }
    const before = id ? board.holes.find((hole) => hole.id === id) : undefined;
    if (id && !before) throw new Error(`Board ${board.id} has no mounting hole ${id}. get_pcb_configuration lists its holes.`);
    if (size === undefined && !before) throw new Error('Give the hole a screw (M3) or a diameter.');
    let made = id;
    if (!made) { let n = 1; while (board.holes.some((hole) => hole.id === `MH${n}`)) n++; made = `MH${n}`; }
    const hole: PcbMountingHole = { id: made, at, diameter: size ?? before!.diameter };
    const holes = before ? board.holes.map((item) => (item.id === made ? hole : item)) : [...board.holes, hole];
    run({ type: 'pcb.configure', ...(projectId ? { projectId } : {}), boardId: board.id, configuration: { holes }, expected: { holes: board.holes } } as Command);
    return { boardId: board.id, hole, added: !before };
  });

  tool('remove_pcb_mounting_holes', {
    description: 'Take mounting holes off a board by their ids (get_pcb_configuration lists them). One guarded Undo step.',
    write: true,
    input: { ...scope, ids: z.array(z.string().min(1)).min(1).max(128) },
  }, ({ projectId, boardId, ids }) => {
    const board = holesOf(boardId), missing = ids.filter((id) => !board.holes.some((hole) => hole.id === id));
    if (missing.length) throw new Error(`Board ${board.id} has no mounting hole ${missing.join(', ')}.`);
    run({ type: 'pcb.configure', ...(projectId ? { projectId } : {}), boardId: board.id, configuration: { holes: board.holes.filter((hole) => !ids.includes(hole.id)) }, expected: { holes: board.holes } } as Command);
    return { boardId: board.id, removed: ids };
  });
}
