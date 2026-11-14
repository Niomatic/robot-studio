import { z } from 'zod';
import type { Command } from '@core/commands';
import { GROUP_INFO, PART_GROUPS, groupCounts, groupOf } from '@core/groups';
import type { GroupView, PartGroup } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';

const group = z.enum(PART_GROUPS as [PartGroup, ...PartGroup[]]);

/** MCP tools for the five standard groups every robot is organised in. */
export function registerGroupTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool(
    'list_groups',
    {
      description:
        'The five standard groups every robot is organised in — structure, motion, electronics, wiring (and piping), cover: what each is, the rule that decides whether a part belongs in it, how many parts it holds and how the window shows it. With "group", also the parts in that group. A part is in the group of its module unless set_part_group says otherwise.',
      input: { group: group.optional().describe('Also list the parts of this group') },
    },
    (a) => {
      const counts = groupCounts(store.project, store.lookup);
      return {
        groups: PART_GROUPS.map((id) => ({ id, ...GROUP_INFO[id], parts: counts[id], view: store.ui.groups[id] ?? 'shown' })),
        ...(a.group ? { parts: store.project.parts.filter((p) => groupOf(p, store.lookup(p.moduleId)) === a.group).map((p) => ({ id: p.id, name: p.name, module: p.moduleId })) } : {}),
      };
    },
  );

  tool(
    'set_part_group',
    {
      description:
        'Put parts into one of the standard groups when the group of their module is not right for them — a printed shell that only covers the body is a "cover", not "structure"; a made circuit board is "electronics". Pass group: null to give parts back the group of their module. To make every part of a custom module belong to a group, give the module "group" in define_module instead.',
      write: true,
      input: { parts: z.array(z.string()).min(1), group: group.nullable() },
    },
    (a) => run({ type: 'part.group', ids: a.parts, group: a.group }),
  );

  tool(
    'show_group',
    {
      description: 'How the window shows a group in the 3D view: "shown" (the default), "faded" (see-through, and clicks pass through it) or "hidden". Use it to look inside the robot — hide the covers, fade the structure — before capture_view. It changes the view only, never the design.',
      input: { group, view: z.enum(['shown', 'faded', 'hidden']) },
    },
    (a) => store.setUi({ groups: { [a.group]: a.view as GroupView } }, 'mcp').groups,
  );
}
