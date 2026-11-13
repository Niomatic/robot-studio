import { z } from 'zod';
import { childAssemblies, partsIn } from '@core/assembly';
import { buildBom, totalMass } from '@core/checks';
import type { Command } from '@core/commands';
import type { McpContext, ToolRegistrar } from '../mcp';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** MCP tools for the robot → sub-assembly → part hierarchy. */
export function registerAssemblyTools(tool: ToolRegistrar, ctx: McpContext, run: (cmd: Command) => Record<string, unknown>): void {
  const { store } = ctx;

  tool('list_assemblies', { description: 'The robot as a tree: its sub-assemblies (nested), the parts directly in each, and each one\'s mass including what is nested inside. Parts listed at the top belong to no sub-assembly.' }, () => {
    const p = store.project;
    const level = (parentId: string | undefined): unknown[] =>
      childAssemblies(p, parentId).map((a) => ({
        id: a.id,
        name: a.name,
        ...(a.description ? { description: a.description } : {}),
        parts: partsIn(p, a.id, false).map((x) => x.id),
        mass_g: totalMass(buildBom(p, store.lookup, a.id)),
        children: level(a.id),
      }));
    return { robot: p.name, parts: p.parts.filter((x) => !x.assemblyId).map((x) => x.id), children: level(undefined) };
  });

  tool(
    'create_assembly',
    {
      description: 'Create a sub-assembly (e.g. "Body", "Leg 1", "Gripper"). Give parentId to nest it, and partIds to move existing parts into it in the same step.',
      write: true,
      input: { name: z.string(), parentId: z.string().optional(), partIds: z.array(z.string()).optional() },
    },
    (a) => run({ type: 'assembly.create', name: a.name, parentId: a.parentId, partIds: a.partIds }),
  );

  tool(
    'update_assembly',
    {
      description: 'Rename or describe a sub-assembly, or move it under another one (parentId "" moves it to the robot\'s top level).',
      write: true,
      input: { assemblyId: z.string(), name: z.string().optional(), description: z.string().optional(), parentId: z.string().optional() },
    },
    (a) => run({ type: 'assembly.update', id: a.assemblyId, name: a.name, description: a.description, ...(a.parentId !== undefined ? { parentId: a.parentId || null } : {}) }),
  );

  tool(
    'move_to_assembly',
    { description: 'Put parts into a sub-assembly (assemblyId "" puts them directly under the robot). Their positions do not change.', write: true, input: { partIds: z.array(z.string()).min(1), assemblyId: z.string() } },
    (a) => run({ type: 'assembly.assign', partIds: a.partIds, assemblyId: a.assemblyId || null }),
  );

  tool(
    'transform_assembly',
    {
      description:
        'Move a whole sub-assembly rigidly: rotate (Euler XYZ degrees) about pivot, then translate (mm). pivot defaults to the centre of its bounding box; pass the robot centre to arrange copies around the body, e.g. rotate=[0,0,60] pivot=[0,0,0] for the next leg of a hexapod.',
      write: true,
      input: { assemblyId: z.string(), translate: vec3.optional(), rotate: vec3.optional(), pivot: vec3.optional() },
    },
    (a) => run({ type: 'assembly.transform', id: a.assemblyId, translate: a.translate, rotate: a.rotate, pivot: a.pivot }),
  );

  tool(
    'duplicate_assembly',
    {
      description:
        'Deep-copy a sub-assembly: its nested sub-assemblies, parts and firmware, plus the mates and nets that lie entirely inside it (wiring to parts outside is not copied). Returns the maps from old to new ids. Without translate the copy is placed beside the original.',
      write: true,
      input: { assemblyId: z.string(), translate: vec3.optional().describe('Offset of the copy, mm'), name: z.string().optional() },
    },
    (a) => run({ type: 'assembly.duplicate', id: a.assemblyId, translate: a.translate, name: a.name }),
  );

  tool(
    'remove_assembly',
    {
      description: 'Remove a sub-assembly. By default it is dissolved: its parts and nested sub-assemblies move up one level and nothing is deleted. deleteParts=true deletes everything inside it.',
      write: true,
      input: { assemblyId: z.string(), deleteParts: z.boolean().optional() },
    },
    (a) => run({ type: 'assembly.remove', id: a.assemblyId, deleteParts: a.deleteParts }),
  );
}
