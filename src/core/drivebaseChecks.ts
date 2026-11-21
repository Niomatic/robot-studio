import { resolveDriveBase } from './drivebase';
import type { Issue, ModuleLookup, Project } from './types';

/** A changed mate or part can invalidate a saved layout, which is kept so it can be repaired. */
export function driveBaseIssues(project: Project, lookup: ModuleLookup): Issue[] {
  try {
    resolveDriveBase(project, lookup);
    return [];
  } catch (err) {
    return [{ severity: 'error', code: 'drive-base.invalid', message: err instanceof Error ? err.message : String(err) }];
  }
}
