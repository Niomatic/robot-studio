import { FileText, FolderOpen } from 'lucide-react';
import { workspaceInfo } from '@/app/workspaces';
import { request, useApp } from '@/state/store';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { explorerDestination, openExplorerDestination, type ExplorerEntry } from './explorerTargets';

export interface ExplorerContext {
  entry: ExplorerEntry;
  anchor: HTMLElement;
  x: number;
  y: number;
  projectId: string;
  filePath: string;
}

export function ExplorerMenu({ context, close, openPreview, folderOpen }: {
  context: ExplorerContext;
  close(): void;
  openPreview(): void;
  folderOpen: boolean;
}) {
  const { entry, projectId, filePath, x, y } = context;
  const project = useApp((state) => state.project);
  const currentFile = useApp((state) => state.filePath);
  const desktop = useApp((state) => state.info?.desktop);
  if (!project || project.id !== projectId || currentFile !== filePath) return null;

  const destination = explorerDestination(entry, project);
  const items: MenuItem[] = [];
  if (destination) {
    const { icon: Icon, label } = workspaceInfo(destination.workspace);
    items.push({
      label: `Open in ${label}`, icon: <Icon size={15} />,
      run: () => {
        const state = useApp.getState();
        if (state.project?.id === projectId && state.filePath === filePath) openExplorerDestination(destination, state);
      },
    });
  } else {
    items.push({
      label: entry.kind === 'file' ? 'Open preview' : folderOpen ? 'Collapse folder' : 'Expand folder',
      icon: entry.kind === 'file' ? <FileText size={15} /> : <FolderOpen size={15} />,
      run: openPreview,
    });
  }
  items.push('separator', {
    label: entry.kind === 'file' ? 'Show in Windows Explorer' : 'Open in Windows Explorer',
    icon: <FolderOpen size={15} />,
    disabled: !desktop,
    detail: desktop ? undefined : 'Requires the desktop app',
    run: () => {
      const state = useApp.getState();
      if (state.project?.id !== projectId || state.filePath !== filePath) return;
      void request('project.revealEntry', { projectId, revision: state.revision, path: entry.path, kind: entry.kind });
    },
  });
  return <ContextMenu {...{ x, y, items, close }} title={entry.label} />;
}
