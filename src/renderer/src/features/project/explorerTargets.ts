import { projectBoards } from '@core/boards';
import type { Project, Workspace } from '@core/types';
import type { CodeTarget } from '@core/windows';
import type { useApp } from '@/state/store';
import type { PackageFile } from './treeModel';

export type ExplorerEntry =
  | { kind: 'file'; path: string; label: string; file: PackageFile }
  | { kind: 'folder'; path: string; label: string };

export const fileEntry = (file: PackageFile): ExplorerEntry => ({ kind: 'file', path: file.path, label: file.title, file });

type Destination =
  | { kind: 'workspace'; workspace: Workspace }
  | { kind: 'code'; workspace: 'code'; target: CodeTarget }
  | { kind: 'pcb'; workspace: 'pcb'; boardId: string }
  | { kind: 'schematic-board'; workspace: 'schematic'; boardId: string }
  | { kind: 'schematic-part'; workspace: 'schematic'; partId: string };

const filePlaces = new Map<string, Workspace>([
  ['assembly', 'assembly'], ['mates', 'assembly'], ['wires', 'assembly'], ['motion', 'motion'],
  ['nets', 'schematic'], ['schematic', 'schematic'], ['pcb', 'pcb'], ['targets', 'build'],
  ['code', 'code'], ['controls', 'controls'], ['connections', 'controls'], ['extensions', 'build'],
  ['extension-file', 'build'], ['guide', 'build'], ['guide-image', 'build'],
  ['ai', 'ai'], ['model-file', 'ai'], ['custom', 'mechanical'], ['library', 'mechanical'],
]);

const folderPlaces = new Map<string, Workspace>([
  ['mechanical', 'assembly'], ['electrical', 'schematic'], ['code', 'code'], ['controls', 'controls'],
  ['extensions', 'build'], ['guides', 'build'], ['ai', 'ai'], ['custom', 'mechanical'], ['library', 'mechanical'],
]);

const under = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);
const place = (workspace?: Workspace): Destination | undefined => workspace ? { kind: 'workspace', workspace } : undefined;

/** Use manifest identities for specific items. A folder opens the place shared by its files. */
export function explorerDestination(entry: ExplorerEntry, project: Project): Destination | undefined {
  if (entry.kind === 'folder') {
    if (under(entry.path, 'mechanical/motions')) return place('motion');
    if (under(entry.path, 'electrical/pcb')) return place('pcb');
    return place(folderPlaces.get(entry.path.split('/')[0]));
  }
  const file = entry.file;
  if (file.kind === 'code' && file.controller && file.file) {
    return { kind: 'code', workspace: 'code', target: { partId: file.controller, path: file.file, line: 1 } };
  }
  if (file.path === 'electrical/pcb/board.json') return { kind: 'pcb', workspace: 'pcb', boardId: projectBoards(project)[0].id };
  if (file.path === 'mechanical/assembly-steps.json') return place('build');
  if (file.kind === 'picture' && under(file.path, 'electrical/schematic')) {
    const [owner, id] = file.id?.split(':') ?? [];
    if (owner === 'part' && project.parts.some((part) => part.id === id)) return { kind: 'schematic-part', workspace: 'schematic', partId: id };
    if (owner === 'board' && projectBoards(project).some((board) => board.id === id)) return { kind: 'schematic-board', workspace: 'schematic', boardId: id };
    return place('schematic');
  }
  if (file.kind === 'picture' && under(file.path, 'extensions')) return place('build');
  return file.kind === 'data' && under(file.path, 'electrical') ? place('schematic') : place(filePlaces.get(file.kind));
}

type Navigation = Pick<ReturnType<typeof useApp.getState>, 'setWorkspace' | 'openCode' | 'openPcb' | 'openSchematic' | 'revealOnSchematic'>;

export function openExplorerDestination(destination: Destination, navigation: Navigation): void {
  switch (destination.kind) {
    case 'code': return navigation.openCode(destination.target);
    case 'pcb': return navigation.openPcb(destination.boardId);
    case 'schematic-board': return navigation.openSchematic(destination.boardId);
    case 'schematic-part': return navigation.revealOnSchematic(destination.partId);
    case 'workspace': return navigation.setWorkspace(destination.workspace);
  }
}
