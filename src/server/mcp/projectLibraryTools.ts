import { z } from 'zod';
import type { Command } from '@core/commands';
import { resolvedFootprint } from '@core/pcbFootprint';
import type { ModuleDef } from '@core/types';
import type { McpContext, ToolRegistrar } from '../mcp';
import { moduleSchema } from './schemas';

/**
 * The project's own library, for agents (brief 170): the modules this project defines (define_module scope "project") and the
 * person's library on this computer (scope "library") — listed with what uses them, changed field by field, and taken away.
 */
export function registerProjectLibraryTools(tool: ToolRegistrar, ctx: McpContext, run: (command: Command) => Record<string, unknown>): void {
  const { store } = ctx;
  const usedBy = (id: string) => store.project.parts.filter((part) => part.moduleId === id).map((part) => part.id);
  const describe = (def: ModuleDef, scope: 'project' | 'library') => {
    const footprint = def.pins?.length ? resolvedFootprint(def) : null;
    return {
      id: def.id, name: def.name, scope, category: def.category, ...(def.subcategory ? { subcategory: def.subcategory } : {}),
      pins: def.pins?.length ?? 0, ports: def.ports?.length ?? 0, made: !!def.manufacturing,
      ...(footprint ? { footprint: { name: footprint.name ?? null, pads: footprint.pads.length, sourced: footprint.verified, silk: (footprint.silk?.length ?? 0) + (footprint.silkMarks?.length ?? 0) } } : {}),
      usedBy: usedBy(def.id),
    };
  };

  tool('list_project_modules', {
    description: 'The project\'s own library: every module this project defines (define_module scope "project" — the parts designed for it, custom boards and breakouts, made parts) and the user library on this computer (scope "library"), each with its pins and ports, whether it is made here, its footprint (pads, whether it is sourced, how many silkscreen items it carries) and the parts that use it. get_module gives one whole; update_module changes one; remove_module takes one away. The catalogue and the standard libraries are search_catalog\'s.',
    input: { scope: z.enum(['project', 'library', 'all']).optional().describe('Default "all"') },
  }, ({ scope = 'all' }) => ({
    ...(scope !== 'library' ? { project: store.project.customModules.map((def) => describe(def, 'project')) } : {}),
    ...(scope !== 'project' ? { library: store.library.map((def) => describe(def, 'library')) } : {}),
  }));

  tool('update_module', {
    description: 'Change a module of the project\'s own library (or of the user library) field by field: each field given replaces that field of the module as it is — footprint, pins, ports, specs, description, geometry, schematicSymbol … — and the whole is checked again as define_module checks it. Parts that use it follow at once: a pin or port it no longer has is taken off its nets and mates. Read it first with get_module. The catalogue\'s and the standard libraries\' modules are not editable: define one of your own instead.',
    write: true,
    input: { moduleId: z.string().min(1), changes: moduleSchema.omit({ id: true }).partial().describe('The fields to replace, as define_module takes them') },
  }, ({ moduleId, changes }) => {
    const own = store.project.customModules.find((def) => def.id === moduleId), library = store.library.find((def) => def.id === moduleId);
    if (!own && !library) throw new Error(store.lookup(moduleId) ? `"${moduleId}" is a catalogue or standard-library module: it cannot be edited. Define a module of your own (define_module) and swap_part_module the parts to it.` : `"${moduleId}" is not in the project's library. list_project_modules lists it.`);
    const { source: _source, ...current } = (own ?? library)!;
    const next = { ...current, ...changes, id: moduleId };
    if (own) return { ...run({ type: 'module.define', module: next }), scope: 'project' };
    const def = store.defineLibraryModule(next);
    return { id: def.id, scope: 'library', usedBy: usedBy(def.id) };
  });

  tool('remove_module', {
    description: 'Take a module out of the project\'s own library (or out of the user library). Refused while parts of this project use it — remove_parts them, or swap_part_module them to another module, first. One Undo step for a project module; a user-library module\'s file is deleted.',
    write: true,
    input: { moduleId: z.string().min(1) },
  }, ({ moduleId }) => {
    if (store.project.customModules.some((def) => def.id === moduleId)) return { ...run({ type: 'module.remove', id: moduleId }), scope: 'project' };
    if (store.library.some((def) => def.id === moduleId)) {
      const users = usedBy(moduleId);
      if (users.length) throw new Error(`Module "${moduleId}" is used by ${users.join(', ')}. Remove those parts first.`);
      store.removeLibraryModule(moduleId);
      return { removed: moduleId, scope: 'library' };
    }
    throw new Error(store.lookup(moduleId) ? `"${moduleId}" is a catalogue or standard-library module: only the project's own modules can be removed.` : `"${moduleId}" is not in the project's library.`);
  });
}
