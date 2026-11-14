import { projectBoards } from '@core/boards';
import { resolvedSchematicAppearance, type SchematicAppearance, type SchematicAppearanceGroup, type SchematicAppearanceTarget } from '@core/schematicAppearance';
import type { ModuleLookup, Project } from '@core/types';

export function appearanceOverride(project: Project, target: SchematicAppearanceTarget): SchematicAppearance | undefined {
  return target.kind === 'board' ? projectBoards(project).find((board) => board.id === target.id)?.appearance
    : target.kind === 'part' ? project.parts.find((part) => part.id === target.id)?.schematicAppearance
    : project.schematicAppearance?.[target.id as SchematicAppearanceGroup];
}

/** A local display preview; untouched fields merge from the latest agent-edited project. */
export function appearancePreview(project: Project, lookup: ModuleLookup, target: SchematicAppearanceTarget, patch: SchematicAppearance) {
  const merged = Object.fromEntries(Object.entries({ ...appearanceOverride(project, target), ...patch }).filter(([, value]) => value !== undefined)) as SchematicAppearance;
  const preview = target.kind === 'part' ? { ...project, parts: project.parts.map((part) => part.id === target.id ? { ...part, schematicAppearance: merged } : part) }
    : target.kind === 'board' ? { ...project, boards: projectBoards(project).map((board) => board.id === target.id ? { ...board, appearance: merged } : board) }
    : { ...project, schematicAppearance: { ...project.schematicAppearance, [target.id]: merged } };
  return resolvedSchematicAppearance(preview, lookup, target);
}
