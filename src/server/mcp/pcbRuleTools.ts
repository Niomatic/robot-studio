import { z } from 'zod';
import { boardById, boardLayout, projectForBoard } from '@core/boards';
import type { Command } from '@core/commands';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
import { describeScopedRule } from '@core/pcbScopedRules';
import type { McpContext, ToolRegistrar } from '../mcp';

const point = z.tuple([z.number(), z.number()]);
const layers = z.array(z.enum(PCB_COPPER_LAYERS)).min(1);
const rule = z.object({
  id: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/).describe('Stable id, e.g. "HV_AREA". Setting a rule of an existing id replaces it.'),
  name: z.string().min(1).max(80).describe('What it is for, in words: "Mains side clearance".'),
  scope: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('nets'), nets: z.array(z.string()).min(1).max(256).describe('Net ids (list_nets / get_pcb).') }).strict(),
    z.object({ kind: z.literal('classes'), a: z.string(), b: z.string() }).strict().describe('Between copper of net class a and net class b (ids of the board\'s net classes; a == b is within one class).'),
    z.object({ kind: z.literal('layers'), layers }).strict(),
    z.object({ kind: z.literal('area'), polygon: z.array(point).min(3).max(256).describe('Board mm, origin top-left, +Y down.'), layers: layers.optional().describe('Copper layers the area covers; all when left out.') }).strict(),
  ]),
  clearance: z.number().min(.05).max(10).optional().describe('The least copper-to-copper clearance in the scope, mm; at least the board\'s own.'),
  trackWidth: z.object({ min: z.number().min(.05).max(10).optional(), max: z.number().min(.05).max(10).optional() }).strict().optional().describe('Track width in the scope, mm; a least width at least the board\'s own.'),
  disabled: z.boolean().optional().describe('Kept but not in effect.'),
}).strict();

/** Scoped design rules (brief 159): an agent scopes a clearance or a track width to nets, two net classes, layers or an area. */
export function registerPcbRuleTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  tool('get_pcb_scoped_rules', {
    description: 'Read a board\'s scoped design rules — each with its scope (nets, two net classes, copper layers, or an area of the board) and what it asks there — in words and as data.',
    input: { boardId: z.string().optional() },
  }, (args) => {
    const boardId = boardById(ctx.store.project, args.boardId).id, pcb = boardLayout(ctx.store.project, boardId), nets = projectForBoard(ctx.store.project, boardId).nets;
    const netName = (id: string) => nets.find((net) => net.id === id)?.name ?? id, className = (id: string) => pcb.netClasses?.classes.find((item) => item.id === id)?.name ?? id;
    return { boardId, rules: (pcb.scopedRules ?? []).map((item) => ({ ...item, what: describeScopedRule(item, netName, className) })) };
  });
  tool('set_pcb_scoped_rule', {
    description: 'Add a scoped design rule to a board, or replace the one of its id, as Altium scopes a rule: to some nets, between two net classes, to copper layers, or to an area of the board (Altium\'s room — say a high-voltage side that needs 1.5 mm). It gives a clearance, a track width (least, largest) or both, and it tightens: a clearance or least width under the board\'s own is refused — loosen with a net class instead. KiCad enforces it: its rule check, its pour filler (pours keep the wider clearance) and the check every routed edit goes through; an area is written into the KiCad board as a named rule area. Later rules win over net classes. expected: the rule as read (null: it must be new). One Undo step.',
    write: true, input: { ...scope, rule, expected: z.unknown().optional() },
  }, (args) => run({ type: 'pcb.rule.set', ...args } as Command));
  tool('remove_pcb_scoped_rules', {
    description: 'Take scoped design rules off a board by id. One Undo step.',
    write: true, input: { ...scope, ids: z.array(z.string()).min(1) },
  }, (args) => run({ type: 'pcb.rule.remove', ...args } as Command));
}

const cutout = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('rect'), at: point.describe('Centre'), size: point.describe('Width and height, mm'), radius: z.number().min(0).optional().describe('Corner radius, mm') }).strict(),
  z.object({ kind: z.literal('circle'), at: point, diameter: z.number().min(.3) }).strict(),
  z.object({ kind: z.literal('polygon'), points: z.array(point).min(3).max(256) }).strict(),
]);

/** The board's outline (brief 161): the cut a board house routes, KiCad's Edge.Cuts — as a person draws it in its layer. */
export function registerPcbOutlineTools(tool: ToolRegistrar, run: (command: Command) => Record<string, unknown>): void {
  tool('set_pcb_outline', {
    description: 'Set a board\'s outline — the cut a board house routes (KiCad Edge.Cuts) — as one Undo step. Either a rectangle of the board\'s size with its corners rounded alike ({ corner } with optional cutouts), or an outline of its own: { points } in order (3–1024), each corner rounded by its own radius ({ radii }: one per point, 0 sharp; neighbouring corners must fit the side between them), with cutouts (slots, round windows, polygons) inside it. Points may be anywhere: the board\'s box becomes the box of the points, and when that box does not start at the board\'s origin everything on the board — parts, copper, regions, holes, silkscreen, cutouts, rule areas — moves with the outline, so nothing moves on it (the answer gives the shift). A shape that leaves a mounting hole or a graphic off the board is refused. outline null: the plain rectangle again. expected: the outline as read (get_pcb_configuration), null when it had none. The regions go out of date: fill_pcb_zones after.',
    write: true,
    input: {
      projectId: z.string().optional(), boardId: z.string().optional(),
      outline: z.union([
        z.object({ points: z.array(point).min(3).max(1024).describe('Corners in order, board mm (origin top-left, +Y down)'), radii: z.array(z.number().min(0)).optional(), cutouts: z.array(cutout).max(64).optional() }).strict(),
        z.object({ corner: z.number().min(0).optional().describe('Radius every corner of the rectangle is rounded to, mm'), cutouts: z.array(cutout).max(64).optional() }).strict(),
        z.null(),
      ]),
      expected: z.unknown().optional(),
    },
  }, (args) => run({ type: 'pcb.outline.set', ...args } as Command));
}
