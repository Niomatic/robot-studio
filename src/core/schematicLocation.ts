import { electricalRole, type SchematicSection } from './electricalRole';
import { schematicSheetOfPart } from './schematicSheets';
import type { ModuleLookup, Project } from './types';

export interface PartSchematicLocation { section: SchematicSection; boardId?: string; sheetId?: string; assemblyId?: string | null }

/** Canonical destination for following a real pin across sheets and device groups. */
export function schematicPartLocation(project: Project, lookup: ModuleLookup, id: string): PartSchematicLocation | null {
  const part = project.parts.find((part) => part.id === id);
  if (!part) return null;
  const role = electricalRole(lookup(part.moduleId));
  if (role === 'actuator') return { section: 'actuators', assemblyId: null };
  if (role === 'battery') return { section: 'batteries', assemblyId: null };
  const page = schematicSheetOfPart(project, id);
  if (page) return { section: 'boards', boardId: page.boardId, sheetId: page.sheetId, assemblyId: null };
  return role === 'module' ? { section: 'modules', assemblyId: null } : null;
}
