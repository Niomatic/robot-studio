import { groupCounts } from './groups';
import { joints } from './joints';
import type { ModuleLookup, PartGroup, Project } from './types';

/** A project in a few numbers: enough to recognise it in a list without opening it. */
export interface ProjectSummary {
  name: string;
  description: string;
  parts: number;
  joints: number;
  motions: number;
  /** Electrical connections (nets). */
  connections: number;
  /** Source files of the controllers. */
  codeFiles: number;
  /** How many parts each standard group holds. */
  groups: Record<PartGroup, number>;
}

export const summarizeProject = (project: Project, lookup: ModuleLookup): ProjectSummary => ({
  name: project.name,
  description: project.description,
  parts: project.parts.length,
  joints: joints(project).length,
  motions: project.motions.length,
  connections: project.nets.length,
  codeFiles: project.firmware.length,
  groups: groupCounts(project, lookup),
});
