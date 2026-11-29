import { z } from 'zod';
import { isHistoryScope } from '@core/history';
import { partsIn } from '@core/assembly';
import type { Command } from '@core/commands';
import { countIssues } from '@core/diagnostics';
import { groupOf } from '@core/groups';
import { boardOfPart, projectBoards } from '@core/boards';
import { electricalRole } from '@core/electricalRole';
import { boardSheets, schematicSheetOfPart } from '@core/schematicSheets';
import { MAX_PROJECT_COVER_BYTES, projectCoverDataUrl } from '@core/projectCover';
import { summarizeProject } from '@core/projectSummary';
import type { McpContext, ToolRegistrar } from '../mcp';
import { pictureFile } from './schematicAppearanceTools';

/** MCP tools for the project as a whole: overview, name, new and sample projects, undo / redo. */
export function registerProjectTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('get_project_summary', { description: 'Read the current project name, description preview, design counts, part groups and issue counts without listing individual objects.' }, () => {
    const p = store.project;
    const summary = summarizeProject(p, store.lookup);
    return {
      ...summary,
      description: summary.description.slice(0, 500),
      descriptionTruncated: summary.description.length > 500,
      boards: projectBoards(p).length,
      issues: { ...countIssues(ctx.diagnostics.state.issues), pending: ctx.diagnostics.state.pending },
    };
  });

  tool('get_project', { description: 'Overview of the live project: parts with poses, nets, mates, PCB and firmware summary, and open issues. Call this first.' }, () => {
    const p = store.project;
    const lookup = store.lookup;
    return {
      name: p.name,
      description: p.description,
      projection: p.projection ?? 'first',
      hasCustomCover: p.coverImageDataUrl !== undefined,
      file: store.filePath,
      assemblies: p.assemblies.map((a) => ({ id: a.id, name: a.name, parent: a.parentId ?? null, parts: partsIn(p, a.id).length })),
      boards: projectBoards(p).map((board) => ({ id: board.id, name: board.name, sheets: boardSheets(p, board.id) })),
      parts: p.parts.map((part) => {
        const def = lookup(part.moduleId);
        return { id: part.id, name: part.name, module: part.moduleId, category: def?.category, group: groupOf(part, def), electricalRole: electricalRole(def), boardId: boardOfPart(p, part.id), schematicSheet: schematicSheetOfPart(p, part.id), assembly: part.assemblyId ?? null, position: part.position, rotation: part.rotation };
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
    {
      description: 'Rename the project, set its description, choose the projection method of its manufacturing drawings: "first" (first-angle, ISO — the default) or "third" (third-angle, ASME), or fasten the robot to the world: fixedBase true for a machine bolted to a bench or an arm on a table — physics then holds its base where it is built instead of letting it stand and fall.',
      write: true,
      input: { name: z.string().optional(), description: z.string().optional(), projection: z.enum(['first', 'third']).optional(), fixedBase: z.boolean().optional() },
    },
    (a) => run({ type: 'project.meta', name: a.name, description: a.description, projection: a.projection, fixedBase: a.fixedBase }),
  );

  tool('get_project_cover', {
    description: 'Read whether Project Overview uses a custom cover or the default project image. The custom bitmap is included only when requested.',
    input: { includeImageData: z.boolean().optional() },
  }, ({ includeImageData }) => {
    const imageDataUrl = store.project.coverImageDataUrl;
    return { hasCustomCover: imageDataUrl !== undefined, ...(includeImageData ? { imageDataUrl: imageDataUrl ?? null } : {}) };
  });
  tool('set_project_cover', {
    description: 'Replace the Project Overview cover with a PNG, JPEG or WebP of at most 768 KiB and 2048 pixels per side. Supply an absolute imageFile path on this computer or an embedded imageDataUrl. Send imageDataUrl:null to restore the default. The custom cover is saved inside the project package.',
    write: true,
    privateArgs: ['imageFile', 'imageDataUrl'],
    input: { imageFile: z.string().optional(), imageDataUrl: z.string().nullable().optional() },
  }, ({ imageFile, imageDataUrl }) => {
    if ((imageFile === undefined) === (imageDataUrl === undefined)) throw new Error('Provide exactly one of imageFile or imageDataUrl.');
    return run({ type: 'project.cover.set', imageDataUrl: imageFile === undefined ? imageDataUrl! : pictureFile(imageFile, MAX_PROJECT_COVER_BYTES, projectCoverDataUrl) });
  });

  tool(
    'new_project',
    { description: 'Start an empty project in a new file. The current project stays saved on disk and can be reopened by the user.', write: true, input: { name: z.string().optional() } },
    (a) => ({ file: store.newProject(a.name, 'mcp', ctx.settings?.inEffect()), name: store.project.name }),
  );

  tool(
    'open_sample',
    {
      description: `Open a copy of a sample robot as a new project (the current project stays saved on disk). Samples: ${ctx.samples.list().map((s) => `"${s.id}" — ${s.description}`).join(' ') || 'none are installed.'}`,
      write: true,
      input: { sample: z.string().optional().describe('The id of a sample; the first one when absent') },
    },
    (a) => ctx.samples.open(a.sample, 'mcp'),
  );

  // Each place keeps its own history (brief 191); without a place, the latest change of any.
  const scopeInput = { scope: z.string().optional().describe('Whose history: assembly (the Robot place), motion, schematic, pcb, code, mechanical (Parts), project, build, edit:assembly:<id> / edit:part:<id> (an editor of its own), or edit:drawing:<moduleId> (the drawing of a made part). Left out: the latest change of any place') };
  const scopeOf = (scope?: string) => { if (scope !== undefined && !isHistoryScope(scope)) throw new Error(`"${scope}" is no place\'s history: assembly, motion, schematic, pcb, code, ai, mechanical, project, build, edit:assembly:<id>, edit:part:<id> or edit:drawing:<moduleId>.`); return scope; };
  tool('undo', { description: 'Undo the last change to the project (yours or the user\'s). Each place keeps its own history: name scope for the last change of one place; only what that change touched goes back, and it is refused, with the place in the way, when another place changed the same thing since.', write: true, input: scopeInput }, ({ scope }) => ({ undone: store.undo('mcp', scopeOf(scope)) }));
  tool('redo', { description: 'Redo the last undone change — of one place when scope is named, else the last undone of any.', write: true, input: scopeInput }, ({ scope }) => ({ redone: store.redo('mcp', scopeOf(scope)) }));
}
