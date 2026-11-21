import { File, Folder, FolderOpen, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { extensionPath } from '@core/extensions';
import type { Extension } from '@core/types';
import { formatBytes } from '@/features/project/treeModel';
import { useApp } from '@/state/store';
import type { Tools } from '../useExtensions';
import './toolDetails.css';

export function ToolDetails({ extension, tools, actions }: { extension: Extension; tools: Tools; actions?: ReactNode }) {
  const desktop = useApp((s) => s.info?.desktop);
  const facts = tools.state?.items[extension.id];
  const missing = new Set(facts?.missing);
  const fileCount = extension.files.length;
  const hasFilesOnDisk = !!facts && fileCount > missing.size;

  return (
    <div className="ba-tool-details">
      {extension.description && <p className="ba-tool-description" dir="auto">{extension.description}</p>}
      {actions && <div className="ba-tool-more-actions">{actions}</div>}
      <div className="ba-tool-files">
        <div className="ba-tool-files-head">
          <Folder size={16} aria-hidden="true" />
          <div className="ba-tool-file-location">
            <strong>Project files</strong>
            <span className="mono" title={tools.state?.folder}>{extensionPath(extension.id)}/</span>
          </div>
          <span className="ba-tool-file-count">
            {fileCount} {fileCount === 1 ? 'file' : 'files'}{facts ? ` · ${formatBytes(facts.bytes)}` : ''}
          </span>
          {desktop && (
            <button className="btn sm ghost" type="button" disabled={!hasFilesOnDisk} onClick={() => tools.reveal(extension.id)}>
              <FolderOpen size={14} aria-hidden="true" /> Show folder
            </button>
          )}
        </div>
        {fileCount > 0 && (
          <ul aria-label="Tool files" className="ba-tool-file-list">
            {extension.files.map((file) => (
              <li key={file}>
                <File size={14} aria-hidden="true" />
                <span className="mono">{file}</span>
                {missing.has(file) && <span className="ba-tool-file-missing"><TriangleAlert size={13} aria-hidden="true" /> Missing</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
