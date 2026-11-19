import { z } from 'zod';
import type { Command } from '@core/commands';
import { blockSummary } from '@core/designBlocks';
import { placeDesignBlock, saveDesignBlock, type DesignBlocks } from '../blocks/DesignBlocks';
import type { McpContext, ToolRegistrar } from '../mcp';

/** Design blocks: a piece of circuit kept on this computer and placed again, in this project or another (brief 166, S3f). */
export function registerDesignBlockTools(tool: ToolRegistrar, ctx: McpContext, blocks: DesignBlocks, run: (command: Command) => Record<string, unknown>): void {
  tool('list_design_blocks', {
    description: 'The design blocks kept on this computer: pieces of circuit saved from a project (save_design_block or the window) to be placed again — in this project or any other — with their connections. Each with its id, name, what it is, when it was saved and from which project, how many parts and connections it holds, the supplies it joins by name, and how many modules it carries (the source project\'s own, which a project need not have).',
    input: {},
  }, () => blocks.list());

  tool('get_design_block', {
    description: 'One design block whole: its parts (designators as they were saved, modules, places relative to its top-left), its connections (pins, names, drawn wires; supplies joined by name) and the modules it carries.',
    input: { id: z.string().min(1) },
  }, ({ id }) => ({ ...blockSummary(blocks.get(id)), block: blocks.get(id) }));

  tool('save_design_block', {
    description: 'Keep symbols of the open project as a design block on this computer, to be placed again in any project: where they stand to each other, the connections among them with their drawn wires, the supplies their pins are on (by name: placed, they join the supply of that name), and a copy of the modules a project may lack (this project\'s own, the person\'s library\'s). A connection to a part that is not saved with them is left out. replace names a block to save over; else its id is made from its name.',
    write: true,
    input: { partIds: z.array(z.string()).min(1).max(500), name: z.string().min(1).max(80), description: z.string().max(1000).optional(), replace: z.string().optional() },
  }, ({ partIds, name, description, replace }) => saveDesignBlock(ctx.store, blocks, { ids: partIds, name, description, replace }));

  tool('place_design_block', {
    description: 'Place a design block on a page of the open project, as one Undo step: its parts get designators of this project, stand to each other as they were saved — the top-left of their symbols at x, y (sheet units), else right of what the page draws — and their connections and drawn wires come with them; a named connection whose name is taken is named anew (NAME_2). A supply pin joins this project\'s net of that name; a lone supply pin with no such net is left unconnected and said (unjoined). The modules it carries are defined here: the same module already here is used, a different one of the same id is kept apart under an id of its own (renamed).',
    write: true,
    input: { id: z.string().min(1), boardId: z.string().optional(), sheetId: z.string().optional(), x: z.number().optional(), y: z.number().optional() },
  }, ({ id, boardId, sheetId, x, y }) => placeDesignBlock(blocks, run, { id, boardId, sheetId, ...(x !== undefined && y !== undefined ? { at: { x, y } } : {}) }));

  tool('remove_design_block', {
    description: 'Delete a design block from this computer\'s blocks. What was placed from it stays in its projects.',
    write: true,
    input: { id: z.string().min(1) },
  }, ({ id }) => blocks.remove(id));
}
