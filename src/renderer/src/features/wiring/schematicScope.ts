import { isInside } from '@core/assembly';
import { boardById } from '@core/boards';
import { electricalRole } from '@core/electricalRole';
import { symbolLayout } from '@core/schematic';
import { projectForSchematicSheet, schematicSheetById } from '@core/schematicSheets';
import type { ModuleLookup, Project } from '@core/types';

export type SchematicScope = { kind: 'board'; boardId: string; sheetId: string }
  | { kind: 'actuators' | 'batteries' | 'modules'; assemblyId?: string | null };

export const scopeKey = (scope: SchematicScope): string => scope.kind === 'board'
  ? `${scope.boardId}/${scope.sheetId}` : `${scope.kind}/${scope.kind === 'actuators' ? 'all' : scope.assemblyId ?? 'all'}`;

/** Drawing projections keep original part/pin IDs and the global graph as their source. */
export function projectForSchematicScope(project: Project, lookup: ModuleLookup, scope: SchematicScope): Project {
  if (!validSchematicScope(project, scope)) return { ...project, parts: [], nets: [] };
  const local = scope.kind === 'board' ? projectForSchematicSheet(project, scope.boardId, scope.sheetId) : project;
  const wanted = scope.kind === 'actuators' ? 'actuator' : scope.kind === 'batteries' ? 'battery' : 'module';
  let parts = local.parts.filter((part) => {
    const role = electricalRole(lookup(part.moduleId));
    return scope.kind === 'board' ? role === 'component' || role === 'module' : role === wanted && (scope.kind === 'actuators' || isInside(project, part, scope.assemblyId ?? null));
  });
  // Device inventories are read-only projections: sheet coordinates stay owned by the board page.
  if (scope.kind !== 'board') {
    const layouts = parts.map((part) => symbolLayout(lookup(part.moduleId)!));
    const columnWidth = Math.max(240, ...layouts.map((layout) => layout.bounds.x1 - layout.bounds.x0)) + 120;
    let rowY = 60;
    parts = parts.map((part, index) => {
      const bounds = layouts[index].bounds;
      if (index && index % 2 === 0) {
        rowY += Math.max(...layouts.slice(index - 2, index).map((layout) => layout.bounds.y1 - layout.bounds.y0)) + 24;
      }
      return { ...part, schematic: { x: 80 + index % 2 * columnWidth - bounds.x0, y: rowY - bounds.y0 } };
    });
  }
  const ids = new Set(parts.map((part) => part.id));
  return { ...local, parts, nets: project.nets.map((net) => ({ ...net, nodes: net.nodes.filter((pin) => ids.has(pin.partId)) })).filter((net) => net.nodes.length) };
}

export function validSchematicScope(project: Project, scope: SchematicScope): boolean {
  if (scope.kind !== 'board') return scope.kind === 'actuators' || !scope.assemblyId || project.assemblies.some((assembly) => assembly.id === scope.assemblyId);
  try { return !!boardById(project, scope.boardId) && !!schematicSheetById(project, scope.boardId, scope.sheetId); } catch { return false; }
}
