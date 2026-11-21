import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useApp } from '@/state/store';
import { ExplorerMenu, type ExplorerContext } from './ExplorerMenu';
import { FileIcon } from './FileIcon';
import { FolderIcon } from './FolderIcon';
import { fileEntry, type ExplorerEntry } from './explorerTargets';
import { formatBytes, type FolderNode } from './treeModel';

interface FileTreeProps {
  root: FolderNode;
  selected: string;
  onSelect(path: string): void;
  active?: boolean;
}

/** The package as folders and files. The library starts folded: it is long, and the same for every robot that uses the parts. */
export function FileTree({ root, selected, onSelect, active = true }: FileTreeProps) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set(['library']));
  const [context, setContext] = useState<ExplorerContext | null>(null);
  useEffect(() => { if (!active) setContext(null); }, [active]);
  const toggle = (path: string) => {
    const next = new Set(closed);
    if (!next.delete(path)) next.add(path);
    setClosed(next);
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
        <span className="name">{file.title}</span>
        <span className="ref">{formatBytes(file.bytes)}</span>
      </div>
    )),
    ...node.folders.flatMap((folder) => {
      const open = !closed.has(folder.path);
      return [
        <div key={folder.path} role="button" tabIndex={0} aria-expanded={open} className="tree-item folder-row"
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
      openPreview={() => choose(context.entry)} folderOpen={!closed.has(context.entry.path)} />}
  </div>;
}
