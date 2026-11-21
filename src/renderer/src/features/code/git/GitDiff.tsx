import { FileDiff, X } from 'lucide-react';
import { CHANGE_LABEL, patchLines, type VersionDiff, type VersionTarget } from '@/features/project/versioning/model';
import { isCodeFile, type GitSelection } from './GitFiles';
import { useGitRead } from './useGitRead';

export function GitDiff({ selection, target, refresh, connected, close }: {
  selection: GitSelection;
  target: VersionTarget;
  refresh: number;
  connected: boolean;
  close(): void;
}) {
  const { change, commit } = selection;
  const { path, status, binary } = change;
  const result = useGitRead<VersionDiff>('diff', connected && !binary ? {
    ...target, path, commit, ...(isCodeFile(change) ? { scope: 'code' } : {}),
  } : null, refresh, commit ? 0 : 150);
  const diff = result.data;

  return (
    <section className="code-git-diff" aria-label={`Git diff for ${path}`}>
      <header>
        <FileDiff size={16} aria-hidden="true" />
        <strong title={path}>{path}</strong>
        <span className={`code-git-mark ${status}`}>{CHANGE_LABEL[status]}</span>
        <span className="grow" />
        <code title={commit}>{commit ? commit.slice(0, 8) : 'Working changes'}</code>
        <button className="icon-btn sm" type="button" aria-label="Close diff" title="Close diff" onClick={close}><X size={15} /></button>
      </header>
      {!connected && <p role="status">Connecting to Robot Studio…</p>}
      {(binary || diff?.binary) && <p>Binary file. Git stores its full contents.</p>}
      {connected && !binary && !diff && !result.error && <p role="status">Reading diff…</p>}
      {result.error && <p className="code-git-error" role="alert">{result.error}</p>}
      {diff?.truncated && <p>Preview shortened for this large diff.</p>}
      {diff?.patch && (
        <pre className="code-git-patch workspace-dock-scroll" tabIndex={0} aria-label={`Diff for ${path}`}>
          {patchLines(diff.patch).map(({ text, kind }, index) => <span key={index} className={kind}>{text || '\u00a0'}</span>)}
        </pre>
      )}
    </section>
  );
}
