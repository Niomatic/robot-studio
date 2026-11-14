import { z } from 'zod';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for the projects opened lately: the Home page's list. Opening one is `open_project` (packageTools). */
export function registerRecentTools(tool: ToolRegistrar, ctx: McpContext): void {
  const recent = () => {
    if (!ctx.recent) throw new Error('This server keeps no list of recent projects.');
    return ctx.recent;
  };

  tool(
    'list_recent_projects',
    { description: 'The projects opened lately in Robot Studio, newest first — what the Home page lists: the path of each manifest (give it to open_project), name, description, counts of parts, joints and motions, when it was opened and changed, and whether it is still there.' },
    () =>
      recent()
        .list()
        .map(({ thumbnail, ...p }) => ({ ...p, thumbnail: !!thumbnail })),
  );

  tool(
    'forget_recent_project',
    { description: 'Take a project off the list of recent projects. Its files stay where they are.', write: true, input: { path: z.string() } },
    (a) => recent().forget(a.path),
  );
}
