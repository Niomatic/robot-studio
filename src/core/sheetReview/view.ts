import { sheetNets, sheetSymbols } from '../schematicDrawing';
import { projectForSchematicScope } from '../schematicScope';
import { schematicSheetById } from '../schematicSheets';
import type { ModuleLookup, Project } from '../types';
import type { SheetView } from './types';

/** A page as the window draws it — every pin shown, nothing being dragged —, worked out once for all the rules. */
export function sheetView(project: Project, lookup: ModuleLookup, boardId: string, sheetId: string): SheetView {
  const page = schematicSheetById(project, boardId, sheetId);
  const symbols = sheetSymbols(projectForSchematicScope(project, lookup, { kind: 'board', boardId, sheetId }), lookup, true, null);
  return { boardId, sheetId, symbols, nets: sheetNets(project, lookup, symbols, page.buses), frame: page.frame ?? null };
}
