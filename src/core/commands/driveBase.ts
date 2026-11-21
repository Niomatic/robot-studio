import { normalizeDriveBase, resolveDriveBase, type DriveBase } from '../drivebase';
import type { ModuleLookup, Project } from '../types';

export type DriveBaseCommand = { type: 'driveBase.set'; base: DriveBase | null };

export function setDriveBase(project: Project, cmd: DriveBaseCommand, lookup: ModuleLookup): Record<string, unknown> {
  if (cmd.base === null) {
    delete project.driveBase;
    return { base: null };
  }
  if (!cmd.base) throw new Error('Provide the drive base or null to clear it.');
  project.driveBase = normalizeDriveBase(cmd.base);
  resolveDriveBase(project, lookup);
  return { base: project.driveBase };
}
