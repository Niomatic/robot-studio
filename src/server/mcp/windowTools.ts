import { z } from 'zod';
import { WORKSPACES, type Workspace } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';

/** MCP tools for the user's window: what they are looking at, and a screenshot of it. */
export function registerWindowTools(tool: ToolRegistrar, ctx: McpContext): void {
  const { store } = ctx;

  tool('get_ui_state', { description: 'What the user is looking at: the active workspace, the selected parts, and the sub-assembly the view is drilled into (focus). Use it to resolve "this part" / "the selected one".' }, () => store.ui);

  tool(
    'set_ui_state',
    {
      description: 'Direct the user\'s attention: switch workspace, select parts, and/or drill the view into one sub-assembly (focus; an empty string shows the whole robot again). theme switches the window between dark and light.',
      write: false,
      input: { workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(), selection: z.array(z.string()).optional(), focus: z.string().optional().describe('Sub-assembly id, or "" for the whole robot'), theme: z.enum(['dark', 'light']).optional() },
    },
    (a) => store.setUi({ workspace: a.workspace, selection: a.selection, theme: a.theme, ...(a.focus !== undefined ? { focus: a.focus || null } : {}) }, 'mcp'),
  );

  tool(
    'capture_view',
    {
      description: 'Screenshot of the Robot Studio window, so you can see the 3D assembly, schematic or PCB as the user sees it. Optionally switch workspace first; fit=true frames the whole robot (or the opened sub-assembly) in the 3D view before the shot.',
      input: {
        workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(),
        fit: z.boolean().optional().describe('Frame everything in the 3D view first'),
        width: z.number().int().min(480).max(1920).optional().describe('Image width in px, default 1280'),
      },
    },
    async (a) => {
      if (!ctx.captureScreenshot) throw new Error('Screenshots need the Robot Studio desktop window, which is not available in this session.');
      if (a.workspace) store.setUi({ workspace: a.workspace }, 'mcp');
      if (a.fit) store.requestFit();
      const shot = await ctx.captureScreenshot(a.width ?? 1280, a.workspace);
      return { content: [{ type: 'image', data: shot.data.toString('base64'), mimeType: shot.mimeType }] };
    },
  );
}
