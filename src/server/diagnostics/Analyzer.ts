import type { Issue, ModuleLookup, Project } from '@core/types';

/**
 * One kind of analysis of the design (rule checks, interference, joint sweeps, physics).
 * Diagnostics runs every analyzer after each change and merges what they find.
 */
export interface Analyzer {
  id: string;
  /** `isStale` turns true when the project has changed again: stop early, the result will be thrown away. */
  analyze(project: Project, lookup: ModuleLookup, isStale: () => boolean): Issue[] | Promise<Issue[]>;
}
