import { ArrowDown, ArrowUp, Box, Cable, FileOutput, FilePlus2, FolderOpen, Image, List, PanelRight, Pencil, Plus, Search, Settings2, Trash2, X } from 'lucide-react';
import { projectBoards } from '@core/boards';
import { boardSheets } from '@core/schematicSheets';
import type { Project } from '@core/types';
import type { MenuItem } from '@/ui/ContextMenu';
import { SchematicIcon } from '@/features/wiring/SchematicIcons';
import type { SchematicAddOptions } from '@/features/wiring/SchematicDialogs';
import type { SchematicAddKind, SchematicManageTarget } from '@/features/wiring/schematicUi';
import type { SchematicAppearanceTarget } from '@core/schematicAppearance';

const ICON = 14;
type Group = 'boards' | 'actuators' | 'batteries' | 'modules';
const ADD: Record<Group, { kind: SchematicAddKind; label: string }> = {
  boards: { kind: 'board', label: 'Add a control board…' }, actuators: { kind: 'actuator', label: 'Add an actuator…' },
  batteries: { kind: 'battery', label: 'Add a battery…' }, modules: { kind: 'module', label: 'Add a module…' },
};
const NAMES: Record<Group, string> = { boards: 'Control boards', actuators: 'Actuators', batteries: 'Batteries', modules: 'Modules' };

/** What the navigator, the page tabs, the System overview and the list pages can do from a right-click (brief 166). */
export interface NavActions {
  add(kind: SchematicAddKind, options?: SchematicAddOptions): void;
  manage(target: SchematicManageTarget): void;
  customize(target: SchematicAppearanceTarget): void;
  exportBoard(boardId: string): void;
  openSheet(boardId: string, sheetId: string): void;
  showList(group: Group, boardId?: string): void;
  showPart(partId: string, group: Group): void;
  details(partId: string): void;
  showIn3D(partId: string): void;
  removeBoard(boardId: string): void;
  removeSheet(boardId: string, sheetId: string): void;
  /** Puts a page at another place in its board's order (counted from 0; the first page stays first). */
  moveSheet(boardId: string, sheetId: string, to: number): void;
  removePart(partId: string): void;
  connect(): void;
  find(): void;
  /** Tabs only: closing the tab, the others, all. */
  closeTab?(): void;
  closeOthers?(): void;
}

/**
 * The menu of what `nav` names — `group:boards`, `board:B1`, `sheet:B1/SCH2`, `part:M1:actuators`, `overview` — or null
 * when it names nothing. Add comes first: what the thing holds is added from it.
 */
export function navigatorMenu(project: Project, nav: string, act: NavActions): { title: string; items: MenuItem[] } | null {
  const [kind, rest = ''] = nav.split(/:(.*)/s);
  const tab: MenuItem[] = act.closeTab ? ['separator', { label: 'Close', icon: <X size={ICON} />, run: act.closeTab }, ...(act.closeOthers ? [{ label: 'Close the others', icon: <X size={ICON} />, run: act.closeOthers }] : [])] : [];
  if (kind === 'overview') return { title: 'System overview', items: [
    ...(Object.keys(ADD) as Group[]).map((group): MenuItem => ({ label: ADD[group].label, icon: <SchematicIcon kind={ADD[group].kind} size={ICON} />, run: () => act.add(ADD[group].kind) })),
    'separator',
    { label: 'Connect pins…', icon: <Cable size={ICON} />, run: act.connect },
    { label: 'Find…', hint: 'Ctrl+F', icon: <Search size={ICON} />, run: act.find },
  ] };
  if (kind === 'group' && rest in ADD) {
    const group = rest as Group;
    return { title: NAMES[group], items: [
      { label: ADD[group].label, icon: <Plus size={ICON} />, run: () => act.add(ADD[group].kind) },
      { label: 'Show the list', icon: <List size={ICON} />, run: () => act.showList(group) },
      ...(group !== 'boards' ? [{ label: 'Picture of the group…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'group', id: group }) }] : []),
    ] };
  }
  const boards = projectBoards(project);
  if (kind === 'board') {
    const board = boards.find((item) => item.id === rest);
    if (!board) return null;
    const first = board.id === boards[0].id, sheets = boardSheets(project, board.id);
    return { title: board.name, items: [
      { label: 'Open', icon: <FolderOpen size={ICON} />, run: () => act.openSheet(board.id, sheets[0].id) },
      { label: 'Show its pages', icon: <List size={ICON} />, run: () => act.showList('boards', board.id) },
      'separator',
      { label: 'Add a page…', icon: <FilePlus2 size={ICON} />, run: () => act.add('sheet', { boardId: board.id }) },
      { label: 'Add a component…', icon: <SchematicIcon kind="component" size={ICON} />, run: () => act.add('component', { boardId: board.id, sheetId: sheets[0].id }) },
      { label: 'Add a module…', icon: <SchematicIcon kind="module" size={ICON} />, run: () => act.add('module', { boardId: board.id, sheetId: sheets[0].id }) },
      'separator',
      { label: 'Rename…', icon: <Pencil size={ICON} />, run: () => act.manage({ kind: 'board', boardId: board.id }) },
      { label: 'Picture…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'board', id: board.id }) },
      { label: 'Export…', icon: <FileOutput size={ICON} />, run: () => act.exportBoard(board.id) },
      'separator',
      { label: 'Remove the board', detail: first ? 'The first board holds the robot\'s main PCB: it stays' : 'Its parts stay in the robot, on no board', disabled: first, icon: <Trash2 size={ICON} />, run: () => act.removeBoard(board.id) },
      ...tab,
    ] };
  }
  if (kind === 'sheet') {
    const [boardId, sheetId] = rest.split('/');
    const board = boards.find((item) => item.id === boardId), sheets = board ? boardSheets(project, board.id) : [];
    const sheet = sheets.find((item) => item.id === sheetId);
    if (!board || !sheet) return null;
    const first = sheet.id === sheets[0].id, index = sheets.indexOf(sheet);
    return { title: `${board.name} / ${sheet.name}`, items: [
      { label: 'Open', icon: <FolderOpen size={ICON} />, run: () => act.openSheet(board.id, sheet.id) },
      'separator',
      { label: 'Add a component…', icon: <SchematicIcon kind="component" size={ICON} />, run: () => act.add('component', { boardId: board.id, sheetId: sheet.id }) },
      { label: 'Add a module…', icon: <SchematicIcon kind="module" size={ICON} />, run: () => act.add('module', { boardId: board.id, sheetId: sheet.id }) },
      { label: 'New page of this board…', icon: <FilePlus2 size={ICON} />, run: () => act.add('sheet', { boardId: board.id }) },
      'separator',
      { label: 'Rename…', icon: <Pencil size={ICON} />, run: () => act.manage({ kind: 'sheet', boardId: board.id, sheetId: sheet.id }) },
      { label: 'Move up', icon: <ArrowUp size={ICON} />, disabled: index <= 1, run: () => act.moveSheet(board.id, sheet.id, index - 1) },
      { label: 'Move down', icon: <ArrowDown size={ICON} />, disabled: first || index === sheets.length - 1, run: () => act.moveSheet(board.id, sheet.id, index + 1) },
      { label: 'Delete the page', detail: first ? 'A board keeps its first page' : `Its parts go to ${sheets[0].name}; nothing is taken out of the robot`, disabled: first, icon: <Trash2 size={ICON} />, run: () => act.removeSheet(board.id, sheet.id) },
      ...tab,
    ] };
  }
  if (kind === 'part') {
    const [partId, group] = rest.split(':') as [string, Group];
    const part = project.parts.find((item) => item.id === partId);
    if (!part) return null;
    return { title: `${part.id} · ${part.name}`, items: [
      { label: 'Show', icon: <FolderOpen size={ICON} />, run: () => act.showPart(part.id, group) },
      { label: 'Details', hint: 'D', icon: <PanelRight size={ICON} />, run: () => act.details(part.id) },
      { label: 'Manage…', icon: <Settings2 size={ICON} />, run: () => act.manage({ kind: 'part', partId: part.id }) },
      { label: 'Picture and title…', icon: <Image size={ICON} />, run: () => act.customize({ kind: 'part', id: part.id }) },
      { label: 'Show in 3D', icon: <Box size={ICON} />, run: () => act.showIn3D(part.id) },
      'separator',
      { label: 'Delete', detail: 'From the robot: the sheet, the PCB and 3D', icon: <Trash2 size={ICON} />, run: () => act.removePart(part.id) },
      ...tab,
    ] };
  }
  return null;
}
