import type { Command, CommandOutcome } from '../commands';
import type { ModuleLookup, Project } from '../types';

/**
 * A part of a module the command brings with it (brief 166, S3d: a symbol of KiCad's libraries made into a module): the module
 * is defined in the project — or replaced, when this project has it already — and the part added, as one Undo step.
 */
export type ModulePartCommand = { type: 'part.addModule'; module: unknown; name?: string; boardId?: string; schematicSheetId?: string; schematic?: { x: number; y: number } };

export function addPartOfModule(project: Project, command: ModulePartCommand, library: ModuleLookup, apply: (project: Project, command: Command, library: ModuleLookup) => CommandOutcome): CommandOutcome {
  const id = (command.module as { id?: unknown } | null)?.id;
  if (typeof id !== 'string') throw new Error('The module the part is of needs its id.');
  const defined = apply(project, { type: 'module.define', module: command.module } as Command, library);
  const added = apply(defined.project, { type: 'part.add', moduleId: id, ...(command.name ? { name: command.name } : {}), ...(command.boardId ? { boardId: command.boardId } : {}), ...(command.schematicSheetId ? { schematicSheetId: command.schematicSheetId } : {}), ...(command.schematic ? { schematic: command.schematic } : {}) } as Command, library);
  return { project: added.project, result: { ...added.result, module: id } };
}

/**
 * A component defined from nothing, or one of the project's own changed (brief 166, S3e): the module is defined — or replaced,
 * its parts following, a pin it no longer has taken off its net — its symbol edit put away (the component says its pins' sides
 * itself now), and a part of it added when `place` says where. One Undo step.
 */
export type ComponentCommand = { type: 'component.define'; module: unknown; place?: { name?: string; boardId?: string; schematicSheetId?: string; schematic?: { x: number; y: number } } };

export function defineComponent(project: Project, command: ComponentCommand, library: ModuleLookup, apply: (project: Project, command: Command, library: ModuleLookup) => CommandOutcome): CommandOutcome {
  const id = (command.module as { id?: unknown } | null)?.id;
  if (typeof id !== 'string') throw new Error('The component\'s module needs its id.');
  const defined = apply(project, { type: 'module.define', module: command.module } as Command, library);
  const plain = defined.project.symbolEdits?.[id] ? apply(defined.project, { type: 'schematic.symbol.set', moduleId: id, pins: null }, library).project : defined.project;
  if (!command.place) return { project: plain, result: { ...defined.result, module: id } };
  const { name, boardId, schematicSheetId, schematic } = command.place;
  const added = apply(plain, { type: 'part.add', moduleId: id, ...(name ? { name } : {}), ...(boardId ? { boardId } : {}), ...(schematicSheetId ? { schematicSheetId } : {}), ...(schematic ? { schematic } : {}) } as Command, library);
  return { project: added.project, result: { ...added.result, module: id, replaced: defined.result.replaced } };
}
