import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { FileIcon } from './FileIcon';
import { FolderIcon } from './FolderIcon';
import { formatBytes, type FolderNode } from './treeModel';

interface FileTreeProps {
  root: FolderNode;
  selected: string;
  onSelect(path: string): void;
}

/** The package as folders and files. The library starts folded: it is long, and the same for every robot that uses the parts. */
export function FileTree({ root, selected, onSelect }: FileTreeProps) {
  const [closed, setClosed] = useState<Set<string>>(() => new Set(['library']));
  const toggle = (path: string) => {
    const next = new Set(closed);
    if (!next.delete(path)) next.add(path);
    setClosed(next);
  };

  const rows = (node: FolderNode, depth: number): React.ReactNode[] => [
    ...node.files.map((file) => (
      <div key={file.path} className={`tree-item file-row ${selected === file.path ? 'selected' : ''}`} style={{ paddingLeft: 12 + depth * 14 }} title={file.summary ? `${file.path} — ${file.summary}` : file.path} onClick={() => onSelect(file.path)}>
        <FileIcon kind={file.kind} />
        <span className="name">{file.title}</span>
        <span className="ref">{formatBytes(file.bytes)}</span>
      </div>
    )),
    ...node.folders.flatMap((folder) => {
      const open = !closed.has(folder.path);
      return [
        <div key={folder.path} className="tree-item folder-row" style={{ paddingLeft: 8 + depth * 14 }} title={folder.what ?? folder.path} onClick={() => toggle(folder.path)}>
          {open ? <ChevronDown size={13} className="folder" /> : <ChevronRight size={13} className="folder" />}
          <FolderIcon path={folder.path} />
          <span className="name asm">{folder.label}</span>
          <span className="ref">{folder.count}</span>
        </div>,
        ...(open ? rows(folder, depth + 1) : []),
      ];
    }),
  ];

  return <div className="file-tree">{rows(root, 0)}</div>;
}
