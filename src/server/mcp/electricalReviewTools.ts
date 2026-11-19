import { z } from 'zod';
import { ELECTRICAL_RULES, reviewElectrical } from '@core/electricalReview';
import type { McpContext, ToolRegistrar } from '../mcp';

/** How many findings the review gives at once; the counts say how many there are in all. */
const SHOWN = 100;

/** The electrical review (brief 196, B): what the design means electrically, worked out by the software, for the agent to decide on. */
export function registerElectricalReviewTools(tool: ToolRegistrar, ctx: McpContext): void {
  tool('review_electrical', {
    description: `The electrical review of the whole design — what KiCad's ERC (run_schematic_erc) does not judge, worked out from the modules' data: ${ELECTRICAL_RULES.map((rule) => `${rule.id} (${rule.what})`).join('; ')}. Each finding has its rule, its severity (error, warning, info — a note where the data is assumed, not stated: a part's logic level taken from its supply, a pull-up a bought module may carry), a sentence, and the parts, pins and nets it is about; errors first. rails: every supply rail with its voltage, where that comes from (a supply output on it, or its name) and what gives it — the voltages the design runs on. Run it with the ERC before a schematic is called done, and decide on each finding: mend it, or say why it stands.`,
    input: { rule: z.string().optional().describe('Only this rule\'s findings') },
  }, ({ rule }) => {
    const review = reviewElectrical(ctx.store.project, ctx.store.lookup, rule ? ELECTRICAL_RULES.filter((item) => item.id === rule) : ELECTRICAL_RULES);
    if (rule && !ELECTRICAL_RULES.some((item) => item.id === rule)) throw new Error(`No rule ${rule}: ${ELECTRICAL_RULES.map((item) => item.id).join(', ')}.`);
    return { counts: review.counts, issues: review.issues.slice(0, SHOWN), ...(review.issues.length > SHOWN ? { more: review.issues.length - SHOWN } : {}), rails: review.rails };
  });
}
