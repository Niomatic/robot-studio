import { ChevronDown, ChevronRight, GitCommitHorizontal } from 'lucide-react';
import { useState } from 'react';
import type { VersionChange, VersionCommit, VersionTarget } from '@/features/project/versioning/model';
import { client } from '@/state/api';
import { GitFiles, type GitSelection } from './GitFiles';
import { useGitRead } from './useGitRead';

interface Page { history: VersionCommit[]; more: boolean }
const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export function GitHistory({ target, refresh, selected, select }: {
  target: VersionTarget;
  refresh: number;
  selected: GitSelection | null;
  select(selection: GitSelection | null): void;
}) {
  const [commit, setCommit] = useState<string>();
  const [older, setOlder] = useState<Page>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const first = useGitRead<Page>('history', { ...target, scope: 'code', offset: 0 }, refresh);
  const list = [...(first.data?.history ?? []), ...(older?.history ?? [])];
  const files = useGitRead<{ changes: VersionChange[] }>('changes', commit ? { ...target, scope: 'code', commit } : null, refresh);

  async function loadOlder() {
    setPending(true);
    setError('');
    try {
      const page = await client.call<Page>('project.version.history', { ...target, scope: 'code', offset: list.length });
      const known = new Set(list.map(({ id }) => id));
      const history = page.history.filter(({ id }) => !known.has(id));
      setOlder({ history: [...(older?.history ?? []), ...history], more: page.more && history.length > 0 });
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="code-git-list">
      <h3>Commits that changed Code</h3>
      {!first.data && !first.error && <p role="status">Reading history…</p>}
      {first.error && <p className="code-git-error" role="alert">{first.error}</p>}
      {first.data && !list.length && <p>No code commits on this branch.</p>}
      <ol className="code-git-files" aria-label="Code commit history">
        {list.map(({ id, summary, author, date: at }) => {
          const expanded = commit === id;
          const Chevron = expanded ? ChevronDown : ChevronRight;
          const timestamp = Date.parse(at);
          return (
            <li key={id}>
              <button className="code-git-file code-git-revision" type="button" aria-expanded={expanded} title={`${id}\n${summary}`} onClick={() => { setCommit(expanded ? undefined : id); select(null); }}>
                <Chevron size={13} aria-hidden="true" />
                <GitCommitHorizontal size={15} aria-hidden="true" />
                <span className="code-git-file-label">
                  <strong>{summary}</strong>
                  <small>{author} · {Number.isFinite(timestamp) ? date.format(timestamp) : at}</small>
                </span>
                <code>{id.slice(0, 7)}</code>
              </button>
              {expanded && (
                <div className="code-git-revision-files">
                  {!files.data && !files.error && <p role="status">Reading commit files…</p>}
                  {files.error && <p className="code-git-error" role="alert">{files.error}</p>}
                  {files.data && <GitFiles files={files.data.changes} selected={selected?.change.path} onSelect={(change) => select({ change, commit: id })} />}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {first.data && (older?.more ?? first.data.more) && (
        <button className="btn ghost code-git-older" type="button" disabled={pending} onClick={() => void loadOlder()}>
          {pending ? 'Loading commits…' : 'Load older commits'}
        </button>
      )}
      {error && <p className="code-git-error" role="alert">{error}</p>}
    </div>
  );
}
