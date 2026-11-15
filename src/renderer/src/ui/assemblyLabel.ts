import { assemblyPath } from '@core/assembly';

/** "Robot › Leg 1 › Foot": where a sub-assembly sits, for pickers, crumbs and the head of a thing's details. */
export const assemblyLabel = (project: Parameters<typeof assemblyPath>[0], id: string): string =>
  assemblyPath(project, id)
    .map((a) => a.name)
    .join(' › ');
