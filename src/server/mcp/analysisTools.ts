import { z } from 'zod';
import { buildBom, totalMass } from '@core/checks';
import { countIssues } from '@core/diagnostics';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools that judge the design: open issues, their history, and the bill of materials. */
export function registerAnalysisTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool(
    'run_checks',
    {
      description:
        'Everything that is wrong with the design right now. Electrical: supply voltage vs pin limits, unpowered or ungrounded parts, conflicting outputs. Mechanical: shaft/bore fit of mates; real interference — parts whose solids occupy the same space, with the shared volume in mm³ and where it is (assembly.interference); joints that hit something inside their travel (joint.collision), found by moving every joint through its range; and physics — the robot is stood up in a simulation: does it fall (physics.falls), is a servo overloaded (physics.overload). Also unplaced PCB parts. "pending" means the analysis was still running: call again.',
    },
    async () => {
      const settled = await ctx.diagnostics.settled(40_000, true);
      const { issues } = ctx.diagnostics.state;
      return { ok: settled && !issues.some((i) => i.severity === 'error'), ...(settled ? {} : { pending: true }), count: issues.length, issues };
    },
  );

  tool(
    'get_diagnostic_log',
    {
      description: 'The log of design issues over time: for each change to the project (by you = "mcp", or by the user = "ui") which issues appeared and which were resolved. Use it to see what a series of edits broke or fixed.',
      input: { limit: z.number().int().min(1).max(200).optional().describe('Most recent entries to return, default 30') },
    },
    (a) => ({ pending: ctx.diagnostics.state.pending, open: countIssues(ctx.diagnostics.state.issues), log: ctx.diagnostics.state.log.slice(-(a.limit ?? 30)) }),
  );

  tool(
    'get_bom',
    {
      description: 'Bill of materials: standard parts to BUY and custom parts to MAKE (with process and material), with quantities, reference designators and mass. Give assemblyId for one sub-assembly only.',
      input: { assemblyId: z.string().optional() },
    },
    (a) => {
      if (a.assemblyId !== undefined && !store.project.assemblies.some((x) => x.id === a.assemblyId)) throw new Error(`Sub-assembly "${a.assemblyId}" does not exist.`);
      const lines = buildBom(store.project, store.lookup, a.assemblyId ?? null);
      const of = (sourcing: 'buy' | 'make') => lines.filter((l) => l.sourcing === sourcing);
      return { buy: of('buy'), make: of('make'), parts: lines.reduce((n, l) => n + l.quantity, 0), total_mass_g: totalMass(lines) };
    },
  );
}
