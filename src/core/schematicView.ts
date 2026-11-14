import { projectBoards } from './boards';
import { isSchematicSection, SCHEMATIC_LISTS, type SchematicList } from './electricalRole';
import { boardSheets } from './schematicSheets';
import type { Project, UiState } from './types';

export type SchematicNavigation = Required<Pick<UiState, 'boardId' | 'schematicSection' | 'schematicSheetId' | 'schematicAssemblyId' | 'schematicList'>>;

/** Shared by MCP/server and renderer; deleted pages or assemblies never leave a stale view. */
export function schematicNavigation(project: Project, current: Partial<UiState>, patch: Partial<UiState> = {}): SchematicNavigation {
  const requestedBoard = patch.boardId === undefined ? current.boardId : patch.boardId;
  const validBoard = projectBoards(project).some((board) => board.id === requestedBoard);
  let boardId = validBoard ? requestedBoard! : null;
  const legacySection = requestedBoard === 'unassigned' ? 'modules' : boardId ? 'boards' : 'overview';
  let schematicSection = isSchematicSection(patch.schematicSection) ? patch.schematicSection
    : patch.boardId !== undefined ? legacySection : isSchematicSection(current.schematicSection) ? current.schematicSection : legacySection;
  if (schematicSection === 'boards' && !boardId) {
    if (patch.schematicSection === 'boards') boardId = projectBoards(project)[0].id;
    else schematicSection = 'overview';
  }
  const changedBoard = boardId !== current.boardId;
  const requestedSheet = patch.schematicSheetId === undefined ? changedBoard ? null : current.schematicSheetId : patch.schematicSheetId;
  const sheets = boardId ? boardSheets(project, boardId) : [];
  const schematicSheetId = sheets.find((sheet) => sheet.id === requestedSheet)?.id ?? sheets[0]?.id ?? null;
  const requestedAssembly = patch.schematicAssemblyId === undefined ? schematicSection !== current.schematicSection ? null : current.schematicAssemblyId : patch.schematicAssemblyId;
  const schematicAssemblyId = schematicSection !== 'actuators' && project.assemblies.some((assembly) => assembly.id === requestedAssembly) ? requestedAssembly! : null;
  return { boardId, schematicSection, schematicSheetId, schematicAssemblyId, schematicList: schematicList(current, patch, schematicSection) };
}

/** Going anywhere else in the navigator leaves a list page; a list fits only where it has something to list. */
function schematicList(current: Partial<UiState>, patch: Partial<UiState>, section: string): SchematicList | null {
  const moved = patch.schematicSection !== undefined || patch.boardId !== undefined || patch.schematicSheetId !== undefined || patch.schematicAssemblyId !== undefined;
  const requested = patch.schematicList !== undefined ? patch.schematicList : moved ? null : current.schematicList;
  if (!SCHEMATIC_LISTS.includes(requested as SchematicList) || section === 'overview') return null;
  return requested === 'board' && section !== 'boards' ? null : requested as SchematicList;
}
