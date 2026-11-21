import { File, FileCode } from 'lucide-react';
import { CHANGE_LABEL, type VersionChange } from '@/features/project/versioning/model';

export interface GitSelection {
  change: VersionChange;
  commit?: string;
}

export const isCodeFile = ({ path }: VersionChange) => path.startsWith('code/');

export function GitFiles({ files, selected, onSelect }: {
  files: VersionChange[];
  selected?: string;
  onSelect(change: VersionChange): void;
}) {
  return (
    <ul className="code-git-files">
      {files.map((change) => {
        const { path, status, binary } = change;
        const slash = path.lastIndexOf('/');
        const Icon = binary || !isCodeFile(change) ? File : FileCode;
        return (
          <li key={path}>
            <button className="code-git-file" type="button" title={path} aria-pressed={path === selected} onClick={() => onSelect(change)}>
              <Icon size={15} aria-hidden="true" />
              <span className="code-git-file-label">
                <strong>{path.slice(slash + 1)}</strong>
                {slash >= 0 && <small>{path.slice(0, slash)}</small>}
              </span>
              <span className={`code-git-mark ${status}`} title={CHANGE_LABEL[status]} aria-label={CHANGE_LABEL[status]}>{CHANGE_LABEL[status][0]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
