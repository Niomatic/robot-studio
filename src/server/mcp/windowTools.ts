import { z } from 'zod';
import { WORKSPACES, type Workspace } from '@core/types';
import { SCHEMATIC_LISTS, SCHEMATIC_SECTIONS } from '@core/electricalRole';
import { PCB_COPPER_LAYERS } from '@core/pcbConfiguration';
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
      input: { workspace: z.enum(WORKSPACES as [Workspace, ...Workspace[]]).optional(), boardId: z.string().nullable().optional().describe('Physical control board ID, null for overview; legacy unassigned opens Modules'), schematicSection: z.enum(SCHEMATIC_SECTIONS).optional(), schematicSheetId: z.string().nullable().optional().describe('Drawing sheet of boardId; null selects its first sheet'), schematicList: z.enum(SCHEMATIC_LISTS).nullable().optional().describe('A list page in place of a drawing: "group" lists the members of schematicSection (the control boards, or the actuators / batteries / modules), "board" lists the sheets of boardId with when each was last edited; null shows the drawing. Naming a section, board, sheet or assembly without it leaves the list'), schematicAssemblyId: z.string().nullable().optional().describe('Optional assembly filter for Batteries or Modules; Actuators always share one canvas'), pcbView: z.object({ mode: z.enum(['2d', '3d']).optional(), activeLayer: z.enum(PCB_COPPER_LAYERS).optional(), hiddenLayers: z.array(z.enum(PCB_COPPER_LAYERS)).max(6).optional(), showRatsnest: z.boolean().optional(), showReferences: z.boolean().optional(), showComponents: z.boolean().optional(), showCopper: z.boolean().optional(), showHoles: z.boolean().optional(), showPadLabels: z.boolean().optional(), singleLayer: z.boolean().optional(), focusedNetId: z.string().nullable().optional().describe('Highlight a net on this physical board; null clears focus'), xray: z.boolean().optional(), view: z.enum(['isometric', 'top', 'bottom']).optional() }).strict().optional(), selection: z.array(z.string()).optional(), focus: z.string().optional().describe('Sub-assembly id, or "" for the whole robot'), theme: z.enum(['dark', 'light']).optional() },
    },
    (a) => store.setUi({ ...a, ...(a.focus !== undefined ? { focus: a.focus || null } : {}) }, 'mcp'),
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
