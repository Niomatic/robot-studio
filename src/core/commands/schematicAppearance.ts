import { boardById, projectBoards } from '../boards';
import { resolvedSchematicAppearance, schematicAppearanceGroup, validateSchematicAppearance, type SchematicAppearance, type SchematicAppearanceTarget } from '../schematicAppearance';
import type { ModuleLookup, Project } from '../types';

export type SchematicAppearanceCommand = { type: 'schematic.appearance.set'; target: SchematicAppearanceTarget; appearance: SchematicAppearance | null };

/** Display-only overrides share command history with every other project edit. */
export function applySchematicAppearanceCommand(project: Project, command: SchematicAppearanceCommand, lookup: ModuleLookup): Record<string, unknown> {
  const group = schematicAppearanceGroup(project, lookup, command.target);
  const appearance = command.appearance === null ? null : validateSchematicAppearance(command.appearance);
  if (appearance?.title !== undefined && command.target.kind !== 'part') throw new Error('A title belongs to a part on a sheet; a board and a group are titled by their names.');
  if (command.target.kind === 'board') {
    if (appearance && !project.boards?.length) project.boards = projectBoards(project).map((board) => ({ ...board }));
    const board = boardById(project, command.target.id);
    if (appearance) board.appearance = appearance; else delete board.appearance;
  } else if (command.target.kind === 'part') {
    const part = project.parts.find((part) => part.id === command.target.id)!;
    if (appearance) part.schematicAppearance = appearance; else delete part.schematicAppearance;
  } else if (appearance) project.schematicAppearance = { ...project.schematicAppearance, [group]: appearance };
  else if (project.schematicAppearance) {
    delete project.schematicAppearance[group];
    if (!Object.keys(project.schematicAppearance).length) delete project.schematicAppearance;
  }
  const resolved = resolvedSchematicAppearance(project, lookup, command.target);
  return { target: { ...command.target }, customized: appearance !== null, icon: resolved.icon, color: resolved.color ?? null, hasImage: !!resolved.imageDataUrl };
}
