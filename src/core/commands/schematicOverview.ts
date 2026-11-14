import { MAX_OVERVIEW_POSITIONS, schematicOverviewNodeKeys, schematicOverviewPositions, validateOverviewPositionsPatch, type OverviewPositionsPatch } from '../schematicOverview';
import type { Project } from '../types';

export type OverviewLayoutCommand = { type: 'overview.layout.set'; positions: OverviewPositionsPatch; projectId?: string; expected?: OverviewPositionsPatch };

/** Nonempty patches change only named nodes, so independent agent/UI moves do not overwrite each other. */
export function applyOverviewLayoutCommand(project: Project, command: OverviewLayoutCommand): Record<string, unknown> {
  if (command.projectId !== undefined && command.projectId !== project.id) throw new Error('The overview belongs to a different project. Read the current project before arranging it.');
  const patch = validateOverviewPositionsPatch(project, command.positions);
  const expected = command.expected === undefined ? {} : validateOverviewPositionsPatch(project, command.expected);
  if (Object.keys(expected).some((key) => !Object.hasOwn(patch, key))) throw new Error('Overview expected positions may name only targets in the positions patch.');
  const positions = Object.keys(patch).length ? schematicOverviewPositions(project) : {};
  for (const [key, at] of Object.entries(expected)) {
    const current = positions[key] ?? null;
    if (at === null ? current !== null : !current || current.x !== at.x || current.y !== at.y) throw new Error(`Overview target "${key}" changed since its position was read. Read the layout and retry.`);
  }
  for (const [key, at] of Object.entries(patch)) {
    if (at === null) delete positions[key];
    else positions[key] = at;
  }
  if (Object.keys(positions).length > MAX_OVERVIEW_POSITIONS) throw new Error(`An overview can store at most ${MAX_OVERVIEW_POSITIONS} custom positions.`);
  if (Object.keys(positions).length) project.schematicOverview = { positions };
  else delete project.schematicOverview;
  return { projectId: project.id, positions, nodeKeys: schematicOverviewNodeKeys(project) };
}
