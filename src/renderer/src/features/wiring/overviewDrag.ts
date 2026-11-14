import { MAX_OVERVIEW_COORDINATE, schematicOverviewNodeKeys, type OverviewPosition } from '@core/schematicOverview';
import type { Project } from '@core/types';

export interface OverviewDragSource { projectId: string; key: string; stored: OverviewPosition | null }

export function overviewDragSource(project: Project, key: string): OverviewDragSource {
  const stored = project.schematicOverview?.positions[key];
  return { projectId: project.id, key, stored: stored ? { ...stored } : null };
}

/** Compare the raw override, so moving another node never cancels this independent gesture. */
export function overviewDragConflict(project: Project | null, source: OverviewDragSource): string | null {
  if (!project || project.id !== source.projectId) return 'The project changed. The arrangement move was cancelled.';
  if (!schematicOverviewNodeKeys(project).includes(source.key)) return 'This hardware item was removed. The arrangement move was cancelled.';
  const current = project.schematicOverview?.positions[source.key] ?? null;
  return current?.x === source.stored?.x && current?.y === source.stored?.y ? null : 'This position was changed elsewhere. The arrangement move was cancelled.';
}

export function overviewDragPoint(origin: OverviewPosition, start: OverviewPosition, pointer: OverviewPosition): OverviewPosition {
  const limit = (value: number) => Math.max(-MAX_OVERVIEW_COORDINATE, Math.min(MAX_OVERVIEW_COORDINATE, Math.round(value / 10) * 10));
  return { x: limit(origin.x + pointer.x - start.x), y: limit(origin.y + pointer.y - start.y) };
}
