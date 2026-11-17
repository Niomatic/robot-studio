import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for the server's background work (brief 154): what runs, how far it is, and stopping what may be stopped. */
export function registerJobTools(tool: ToolRegistrar, ctx: McpContext): void {
  const jobs = () => {
    if (!ctx.jobs) throw new Error('This server keeps no list of background jobs.');
    return ctx.jobs;
  };

  tool(
    'list_background_jobs',
    { description: 'The work the studio is doing in the background right now — copper pours being filled by KiCad, a copper edit being checked, the design being analysed after a change — as the window shows it at its foot: id, key (one piece of work; a newer job of the same key replaces the older), label, what it is doing now (detail), progress 0–1 or null while unknown, when it started, and whether it can be stopped. Empty when the studio is idle. Results of a job reach you through the tool that started it, never through this list.' },
    () => jobs().list,
  );

  tool(
    'cancel_background_job',
    { description: 'Stop a background job by its id (from list_background_jobs). Only a job marked cancellable can be stopped — a copper pour fill, for example; an edit that is being checked before it is stored finishes or is refused by its checks. Stopping it stores nothing.', write: true, input: { id: z.number().int().positive() } },
    (a) => ({ cancelled: jobs().cancel(a.id) }),
  );
}
