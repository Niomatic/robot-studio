import { z } from 'zod';
import { projectForBoard } from '@core/boards';
import { pcbPads } from '@core/pcb';
import { drcGroups, drcRule } from '@core/pcbDrc';
import { violationCopper } from '@core/pcbDrcCopper';
import type { DrcService } from '../board/DrcService';
import type { McpContext, ToolRegistrar } from '../mcp';
import { settleWithin } from './settle';

/** KiCad's design-rule check of a board, kept per board, read in the board's millimetres (brief 158). */
export function registerDrcTools(tool: ToolRegistrar, drc: DrcService, ctx: McpContext): void {
  const scope = { projectId: z.string().optional(), boardId: z.string().optional() };
  const summary = (boardId?: string, limit = 200) => {
    const result = drc.get(boardId);
    if (!result) return { checked: false, note: 'This board has not been checked yet. Call run_pcb_drc.' };
    const shown = result.violations.filter((violation) => !violation.excluded);
    // The board's own copper each violation names, by id (brief 170): what remove_pcb_traces, set_pcb_copper_size or a move takes.
    const project = projectForBoard(ctx.store.project, result.boardId), pads = pcbPads(project, ctx.store.lookup);
    const copperOf = (violation: typeof shown[number]) => {
      const { traces, vias, pads: padKeys } = violationCopper(project, pads, violation);
      return traces.length || vias.length || padKeys.length ? { copper: { ...(traces.length ? { traces } : {}), ...(vias.length ? { vias } : {}), ...(padKeys.length ? { pads: padKeys } : {}) } } : {};
    };
    return {
      checked: true, boardId: result.boardId, stale: result.stale, ranAt: new Date(result.ranAt).toISOString(), ms: result.ms, rebuiltRegions: result.rebuilt,
      errors: shown.filter((violation) => violation.severity === 'error').length, warnings: shown.filter((violation) => violation.severity === 'warning').length,
      rules: drcGroups(shown).map((group) => ({ rule: group.rule, label: drcRule(group.rule).label, severity: group.severity, count: group.violations.length })),
      violations: shown.slice(0, limit).map((violation) => { const { id, rule, severity, message, nets, parts, items } = violation; return { id, rule, severity, message, nets, parts, items, ...copperOf(violation) }; }),
      ...(shown.length > limit ? { more: shown.length - limit } : {}),
      ...(result.stale ? { note: 'The board changed since this check: run_pcb_drc again before trusting it.' } : {}),
    };
  };
  tool('run_pcb_drc', {
    description: 'Run KiCad 10\'s design-rule check on a board (brief 158): clearances, shorts, unconnected pads, widths, holes, annular rings, board edge, courtyards, keepouts, silkscreen and mask, with the board\'s net classes and rules. As KiCad does before its check, regions that are out of date are rebuilt first (and that fill is stored), so the copper checked is the copper the board shows. The result is kept per board and shown to the person in the PCB place\'s Rule check panel and on the board itself, where every violating item is marked. Answers with the summary when it finishes within about 45 s; else poll get_pcb_drc. Item positions are in board mm, +Y down.',
    write: true, input: { ...scope, limit: z.number().int().min(1).max(2000).optional() },
  }, async (args) => {
    const done = await settleWithin(drc.run(args, 'mcp'), 'The design-rule check', 'get_pcb_drc');
    return 'pending' in done ? done : summary(args.boardId, args.limit);
  });
  tool('get_pcb_drc', {
    description: 'Read the last design-rule check of a board: counts by severity and by rule, and each violation with its rule, message, nets, parts and items (each item with KiCad\'s description, its kind and where it is, in board mm), and copper: the ids of the board\'s own tracks and vias and the pads (PART.PAD) it names — what remove_pcb_traces, set_pcb_copper_size or moving the part takes. stale says the board changed since; run_pcb_drc again then. Excluded findings are left out.',
    input: { ...scope, limit: z.number().int().min(1).max(2000).optional() },
  }, (args) => summary(args.boardId, args.limit));
}
