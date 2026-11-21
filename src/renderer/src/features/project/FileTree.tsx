import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { folderOf, MANIFEST_NAME } from '@core/package';
import { useApp } from '@/state/store';
import { ExplorerMenu, type ExplorerContext } from './ExplorerMenu';
import { FileIcon } from './FileIcon';
import { FolderIcon } from './FolderIcon';
import { fileEntry, type ExplorerEntry } from './explorerTargets';
import { formatBytes, type FolderNode } from './treeModel';

interface FileTreeProps {
  root: FolderNode;
  selected: string;
  selectedFolder?: string;
  onSelect(path: string): void;
  active?: boolean;
}

/** Keep the package compact and reveal the folders above any file opened from a preview. */
export function FileTree({ root, selected, selectedFolder, onSelect, active = true }: FileTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [context, setContext] = useState<ExplorerContext | null>(null);
  useEffect(() => { if (!active) setContext(null); }, [active]);
  useEffect(() => {
    setExpanded((current) => {
      const next = new Set(current);
      for (let path = selectedFolder ?? folderOf(selected); path; path = folderOf(path)) next.add(path);
      return next.size === current.size ? current : next;
    });
  }, [selected, selectedFolder]);

  const toggle = (path: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  };
  const choose = (entry: ExplorerEntry) => entry.kind === 'file' ? onSelect(entry.path) : toggle(entry.path);
  const openMenu = (entry: ExplorerEntry, anchor: HTMLElement, x: number, y: number) => {
    const { project, filePath } = useApp.getState();
    if (active && project) setContext({ entry, anchor, x, y, projectId: project.id, filePath });
  };
  const closeMenu = () => {
    const anchor = context?.anchor;
    setContext(null);
    requestAnimationFrame(() => {
      if (anchor?.isConnected && anchor.getClientRects().length && document.activeElement === document.body) anchor.focus();
    });
  };
  const events = (entry: ExplorerEntry) => ({
    onClick: () => choose(entry),
    onContextMenu: (event: MouseEvent<HTMLDivElement>) => {
      event.preventDefault();
      openMenu(entry, event.currentTarget, event.clientX, event.clientY);
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        event.stopPropagation();
        const row = event.currentTarget.getBoundingClientRect();
        openMenu(entry, event.currentTarget, row.left + 10, row.bottom);
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        choose(entry);
      }
    },
  });

  const rows = (node: FolderNode, depth: number): React.ReactNode[] => [
    ...node.files.map((file) => (
      <div key={file.path} role="button" tabIndex={0} aria-current={selected === file.path ? 'true' : undefined}
        className={`tree-item file-row ${selected === file.path ? 'selected' : ''}`} style={{ paddingLeft: 12 + depth * 14 }}
        title={file.summary ? `${file.path} — ${file.summary}` : file.path} {...events(fileEntry(file))}>
        <FileIcon kind={file.kind} />
        <span className="name">{file.path === MANIFEST_NAME ? 'Project overview' : file.title}</span>
        {file.path !== MANIFEST_NAME && <span className="ref">{formatBytes(file.bytes)}</span>}
      </div>
    )),
    ...node.folders.flatMap((folder) => {
      const open = expanded.has(folder.path);
      return [
        <div key={folder.path} role="button" tabIndex={0} aria-expanded={open} aria-current={selectedFolder === folder.path ? 'true' : undefined}
          className={`tree-item folder-row ${selectedFolder === folder.path ? 'selected' : ''}`}
          style={{ paddingLeft: 8 + depth * 14 }} title={folder.what ?? folder.path}
          {...events({ kind: 'folder', path: folder.path, label: folder.label })}>
          {open ? <ChevronDown size={13} className="folder" /> : <ChevronRight size={13} className="folder" />}
          <FolderIcon path={folder.path} />
          <span className="name asm">{folder.label}</span>
          <span className="ref">{folder.count}</span>
        </div>,
        ...(open ? rows(folder, depth + 1) : []),
      ];
    }),
  ];

  return <div className="file-tree">
    {rows(root, 0)}
    {active && context && <ExplorerMenu context={context} close={closeMenu}
      openPreview={() => choose(context.entry)} folderOpen={expanded.has(context.entry.path)} />}
  </div>;
}
