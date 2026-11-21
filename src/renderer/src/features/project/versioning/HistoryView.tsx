import { ChevronDown, FolderOpen, GitCommitHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { client } from '@/state/api';
import { ChangesView } from './ChangesView';
import type { VersionCommit, VersionStatus, VersionTarget, VersionWrite } from './model';

const stamp = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

function commitTime(date: string) {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? stamp.format(timestamp) : date;
}

export function HistoryView({ status, target, connected, refresh, busy, write }: {
  status: VersionStatus;
  target: VersionTarget;
  connected: boolean;
  refresh: number;
  busy: boolean;
  write: VersionWrite;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [older, setOlder] = useState<{ history: VersionCommit[]; more: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const active = useRef(true);
  const first = status.history;
  const list = [...first, ...(older?.history ?? [])];
  const revision = list.find(({ id }) => id === selected) ?? list[0];
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  if (!revision) return <p className="version-empty-state">The first commit will appear here.</p>;

  async function loadOlder() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await client.call<{ history: VersionCommit[]; more: boolean }>('project.version.history', { ...target, offset: list.length });
      if (active.current) {
        const known = new Set(list.map(({ id }) => id));
        const history = result.history.filter(({ id }) => !known.has(id));
        setOlder({ history: [...(older?.history ?? []), ...history], more: result.more && history.length > 0 });
      }
    } catch (error) {
      if (active.current) setLoadError((error as Error).message);
    } finally {
      if (active.current) setLoading(false);
    }
  }

  return (
    <div className="version-history-body">
      <div className="version-commit-list">
        <ol className="project-commits" aria-label="Commit history">
          {list.map((commit) => (
            <li key={commit.id}>
              <button type="button" aria-pressed={revision.id === commit.id} onClick={() => setSelected(commit.id)}>
                <GitCommitHorizontal size={16} aria-hidden="true" />
                <span className="project-commit-copy">
                  <strong>{commit.summary}</strong>
                  <small><span>{commit.author}</span><time dateTime={commit.date}>{commitTime(commit.date)}</time></small>
                </span>
                <code title={commit.id}>{commit.id.slice(0, 8)}</code>
              </button>
            </li>
          ))}
        </ol>
        {(older?.more ?? first.length >= 30) && (
          <button type="button" className="btn ghost version-more-history" disabled={busy || loading} onClick={() => void loadOlder()}>
            <ChevronDown size={15} aria-hidden="true" /> {loading ? 'Loading commits…' : 'Load older commits'}
          </button>
        )}
        {loadError && <p className="version-list-empty project-version-error" role="alert">{loadError}</p>}
      </div>
      <div className="version-history-selection">
        <div className="version-history-actions">
          <span>Commit <code title={revision.id}>{revision.id.slice(0, 8)}</code></span>
          <button type="button" className="btn" disabled={busy} onClick={() => void write('openRevision', { commit: revision.id }, 'Opened a copy of the revision.')}>
            <FolderOpen size={15} aria-hidden="true" /> Open revision as copy
          </button>
        </div>
        <ChangesView key={revision.id} {...target} ready={connected} commit={revision.id} refresh={refresh} />
      </div>
    </div>
  );
}
