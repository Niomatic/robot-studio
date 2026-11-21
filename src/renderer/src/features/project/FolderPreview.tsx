import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { workspaceInfo } from '@/app/workspaces';
import { useApp } from '@/state/store';
import { explorerDestination, openExplorerDestination } from './explorerTargets';
import { FileIcon } from './FileIcon';
import { FolderIcon } from './FolderIcon';
import { formatBytes, type FolderNode } from './treeModel';

export function FolderPreview({ folder, onSelect }: { folder: FolderNode; onSelect(path: string): void }) {
  const project = useApp((state) => state.project)!;
  const destination = explorerDestination({ kind: 'folder', path: folder.path, label: folder.label }, project);

  return (
    <div className="file-preview">
      <header className="file-head">
        <span className="file-head-icon"><FolderIcon path={folder.path} size={22} /></span>
        <div className="file-head-text">
          <h1 className="file-title" tabIndex={-1}>{folder.label}</h1>
          <div className="file-sub">
            <span className="file-path mono">{folder.path}</span>
            <span>{folder.count} {folder.count === 1 ? 'file' : 'files'} · {formatBytes(folder.bytes)}</span>
          </div>
        </div>
        {destination && <button className="btn" type="button" onClick={() => openExplorerDestination(destination, useApp.getState())}>
          Open in {workspaceInfo(destination.workspace).label} <ArrowUpRight size={13} aria-hidden="true" />
        </button>}
      </header>
      <div className="file-body workspace-dock-scroll">
        <div className="pv project-folder-preview">
          {folder.what && <p className="pv-lead">{folder.what}</p>}
          <ul className="project-folder-entries">
            {folder.folders.map((child) => <li key={child.path}>
              <button type="button" title={child.path} onClick={() => onSelect(child.path)}>
                <FolderIcon path={child.path} />
                <span className="folder-entry-name">{child.label}</span>
                <span className="folder-entry-details">{child.count} {child.count === 1 ? 'file' : 'files'}</span>
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </li>)}
            {folder.files.map((file) => <li key={file.path}>
              <button type="button" title={file.path} onClick={() => onSelect(file.path)}>
                <FileIcon kind={file.kind} />
                <span className="folder-entry-name">{file.title}</span>
                <span className="folder-entry-details">{file.summary || formatBytes(file.bytes)}</span>
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
