import { z } from 'zod';
import { applyCommand, type Command } from '@core/commands';
import { boardById } from '@core/boards';
import { MAX_WRITE_NETS, MAX_WRITE_PARTS, type SchematicWriteCommand } from '@core/commands/schematicWrite';
import { makeLookup } from '@core/project';
import { boardSheets } from '@core/schematicSheets';
import { reviewSheet, SHEET_RULES, sheetView } from '@core/sheetReview';
import type { Project } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';

/** How many findings a review gives at once; the counts say how many there are in all. */
const SHOWN = 80;

/** How a page reads, as an agent is told it: the findings (errors first), their counts and the page's numbers. */
function reviewOf(project: Project, library: McpContext['store']['libraryLookup'], boardId?: string, sheetId?: string) {
  const board = boardById(project, boardId).id;
  const page = sheetId ?? boardSheets(project, board)[0].id;
  const review = reviewSheet(sheetView(project, makeLookup(project, library), board, page));
  return {
    boardId: board, sheetId: page, counts: review.counts, numbers: review.numbers,
    issues: review.issues.slice(0, SHOWN),
    ...(review.issues.length > SHOWN ? { more: review.issues.length - SHOWN } : {}),
  };
}

const point = z.object({ x: z.number().finite(), y: z.number().finite() }).strict();

/** Writing a page in one step, and reading how a page reads (brief 193): the agent's loop of write, look, mend. */
export function registerSchematicWriteTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('write_schematic_page', {
    description: `Write a schematic page in one step, as one Undo step: parts to remove, parts to add or place, connections, no-connect flags. A new part is { module, key? } — the module id (catalogue, library, a standard choice such as "std.r.0603.10k.1pct" from standard_component, or the project's own) and a key of your own to name its pins in this same call as "KEY.PIN"; a part the project has is { ref } (its designator), put on this page or moved. at is where its symbol stands (sheet units; a new part lands at the free place nearest it). Give no at and the studio places it by what it connects to, once everything is connected: a two-terminal part between two signals lies between their pins, turned along them; one that hangs on one signal (a pull-up, a filter) stands out from that pin, its connected end toward it; a part on supplies alone (a decoupling capacitor) stands by the rail pin of the chip that shares most of its nets — say which chip with near ("IMU" or "U3") when several do; supplies and ground never pull. rotation (0, 90, 180, 270) and mirror for a two-terminal symbol, when you want a turn of your own. nets: { name?, pins: ["U1.21", "PULLUP.1"] } — pins joined, merged into a net they are already on. Actuators and batteries go to their device views, everything else onto boardId's page sheetId (the board's first page when omitted). preview: true works it all out and stores nothing: what would change, and how the page would read. The answer gives the designators the keys got, what was added, moved, removed, connected and placed, and review_schematic_sheet's findings for the page.`,
    write: true,
    input: {
      boardId: z.string().optional(),
      sheetId: z.string().optional(),
      remove: z.array(z.string()).max(MAX_WRITE_PARTS).optional().describe('Designators of parts to take out first'),
      parts: z.array(z.object({
        ref: z.string().optional().describe('A part the project has, by designator'),
        module: z.string().optional().describe('A new part: its module id'),
        key: z.string().optional().describe('What this write calls a new part, to name its pins as KEY.PIN below'),
        name: z.string().max(120).optional(),
        at: point.optional().describe('Where its symbol stands (sheet units); absent: placed by what it connects to'),
        near: z.string().optional().describe('Placed by its connections: the part it belongs by (a designator or a key) — the chip a decoupling capacitor serves'),
        rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
        mirror: z.boolean().optional(),
      }).strict()).max(MAX_WRITE_PARTS).optional(),
      nets: z.array(z.object({ name: z.string().max(64).optional(), pins: z.array(z.string()).min(1).max(400) }).strict()).max(MAX_WRITE_NETS).optional(),
      noConnect: z.array(z.string()).max(2000).optional().describe('Pins "PART.PIN" / "KEY.PIN" to flag "not connected"'),
      preview: z.boolean().optional().describe('Work it out without storing anything'),
    },
  }, ({ preview, ...input }) => {
    const command: SchematicWriteCommand = { type: 'schematic.write', ...input };
    if (preview) {
      const { project, result } = applyCommand(store.project, command, store.libraryLookup);
      return { preview: true, stored: false, ...result, review: reviewOf(project, store.libraryLookup, String(result.boardId), String(result.sheetId)) };
    }
    const result = run(command);
    return { ...result, review: reviewOf(store.project, store.libraryLookup, String(result.boardId), String(result.sheetId)) };
  });

  tool('review_schematic_sheet', {
    description: `How a schematic page reads, as a person would judge it — what you cannot see in get_schematic_sheet's coordinates: ${SHEET_RULES.map((rule) => `${rule.id} (${rule.what})`).join('; ')}. Each finding has its rule, its severity (error, warning, info), a sentence, where it is in sheet units and the parts and nets it names; errors first. numbers: symbols, nets drawn as wires and as labels, crossings, bends and the wires' whole length — compare them between arrangements: lower is easier to read. Run it after drawing a page and mend what it finds (move symbols with write_schematic_page or move_schematic_symbols, draw wires with draw_schematic_wires) until it finds no error or warning. Electrical correctness is KiCad's ERC: run_schematic_erc.`,
    input: { boardId: z.string().optional(), sheetId: z.string().optional() },
  }, ({ boardId, sheetId }) => reviewOf(store.project, store.libraryLookup, boardId, sheetId));
}
