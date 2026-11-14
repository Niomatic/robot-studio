import { z } from 'zod';
import { partsIn } from '@core/assembly';
import type { Command } from '@core/commands';
import { countIssues } from '@core/diagnostics';
import { groupOf } from '@core/groups';
import type { McpContext, ToolRegistrar } from '../mcp';
import { SAMPLES } from '../samples/SampleService';

/** MCP tools for the project as a whole: overview, name, new and sample projects, undo / redo. */
export function registerProjectTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('get_project', { description: 'Overview of the live project: parts with poses, nets, mates, PCB and firmware summary, and open issues. Call this first.' }, () => {
    const p = store.project;
    const lookup = store.lookup;
    return {
      name: p.name,
      description: p.description,
      file: store.filePath,
      assemblies: p.assemblies.map((a) => ({ id: a.id, name: a.name, parent: a.parentId ?? null, parts: partsIn(p, a.id).length })),
      parts: p.parts.map((part) => {
        const def = lookup(part.moduleId);
        return { id: part.id, name: part.name, module: part.moduleId, category: def?.category, group: groupOf(part, def), assembly: part.assemblyId ?? null, position: part.position, rotation: part.rotation };
      }),
      nets: p.nets.map((n) => ({ name: n.name, pins: n.nodes.map((nd) => `${nd.partId}.${nd.pinId}`) })),
      mates: p.mates.map((m) => ({ id: m.id, a: `${m.a.partId}.${m.a.portId}`, b: `${m.b.partId}.${m.b.portId}`, offset: m.offset, flip: m.flip, angle: m.angle, ...(m.joint ? { joint: m.joint } : {}) })),
      pcb: { width: p.pcb.width, height: p.pcb.height, placed: Object.keys(p.pcb.placements), traces: p.pcb.traces.length, vias: p.pcb.vias.length },
      firmware: p.firmware.map((f) => `${f.partId}:${f.path}`),
      customModules: p.customModules.map((m) => m.id),
      issues: { ...countIssues(ctx.diagnostics.state.issues), ...(ctx.diagnostics.state.pending ? { pending: true } : {}) },
    };
  });

  tool(
    'set_project_info',
    { description: 'Rename the project or set its description.', write: true, input: { name: z.string().optional(), description: z.string().optional() } },
    (a) => run({ type: 'project.meta', name: a.name, description: a.description }),
  );

  tool(
    'new_project',
    { description: 'Start an empty project in a new file. The current project stays saved on disk and can be reopened by the user.', write: true, input: { name: z.string().optional() } },
    (a) => ({ file: store.newProject(a.name, 'mcp'), name: store.project.name }),
  );

  tool(
    'open_sample',
    {
      description: `Open a sample robot as a new project (the current project stays saved on disk). Samples: ${SAMPLES.map((s) => `"${s.id}" — ${s.description}`).join(' ')} It is rebuilt from scratch each time, which takes a few seconds.`,
      write: true,
      input: { sample: z.string().optional().describe('Default "hexapod"') },
    },
    (a) => ctx.samples.open(a.sample ?? 'hexapod', 'mcp'),
  );

  tool('undo', { description: 'Undo the last change to the project (yours or the user\'s).', write: true }, () => ({ undone: store.undo('mcp') }));
  tool('redo', { description: 'Redo the last undone change.', write: true }, () => ({ redone: store.redo('mcp') }));
}
