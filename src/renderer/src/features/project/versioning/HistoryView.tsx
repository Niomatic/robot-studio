import { ChevronDown, FolderOpen, GitBranch } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { layoutGraph } from '@core/versioning/graph';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { ago } from '@/features/home/ago';
import { ChangesView } from './ChangesView';
import { GraphCell } from './CommitGraph';
import type { VersionGraphCommit, VersionStatus, VersionTarget, VersionWrite } from './model';
import { ProviderMark, gitProvider } from './remoteProviders';

const stamp = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
type Page = { commits: VersionGraphCommit[]; more: boolean };
type Ref = { name: string; kind: 'head' | 'branch' | 'remote' };

function commitTime(date: string) {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? stamp.format(timestamp) : date;
}

/** The labels Git clients pin to commits: the local branches, the current one first, and the remote's branch. */
function refsOf(status: VersionStatus): Map<string, Ref[]> {
  const refs = new Map<string, Ref[]>();
  const add = (id: string, ref: Ref) => refs.set(id, [...(refs.get(id) ?? []), ref]);
  for (const { name, head } of status.branches ?? []) add(head, { name, kind: name === status.branch ? 'head' : 'branch' });
  if (status.incoming && status.remote) add(status.incoming, { name: `origin/${status.remote.branch}`, kind: 'remote' });
  for (const list of refs.values()) list.sort((a, b) => Number(b.kind === 'head') - Number(a.kind === 'head'));
  return refs;
}

/** History as a graph (brief 271): every local branch and the remote's, the files of the selected commit by area. */
export function HistoryView({ status, target, connected, refresh, busy, write }: {
  status: VersionStatus;
  target: VersionTarget;
  connected: boolean;
  refresh: number;
  busy: boolean;
  write: VersionWrite;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [graph, setGraph] = useState<Page | { error: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  // The graph follows the branches, not each edit: it is read again when Git reports a change.
  useEffect(() => {
    if (!connected) return;
    let current = true;
    void client.call<Page>('project.version.graph', { projectId: target.projectId, revision: useApp.getState().revision, offset: 0 }).then(
      (page) => { if (current) setGraph(page); },
      (error: Error) => { if (current) setGraph({ error: error.message }); },
    );
    return () => { current = false; };
  }, [connected, refresh, target.projectId]);

  const commits = graph && 'commits' in graph ? graph.commits : [];
  const rows = useMemo(() => layoutGraph(commits), [commits]);
  const lanes = Math.max(1, ...rows.map((row) => row.width));
  const refs = useMemo(() => refsOf(status), [status]);
  const revision = commits.find(({ id }) => id === selected) ?? commits.find(({ id }) => id === status.head) ?? commits[0];
  const provider = status.remote && gitProvider(status.remote.url);

  if (graph && 'error' in graph) return <p className="version-list-empty project-version-error" role="alert">{graph.error}</p>;
  if (!graph) return <p className="version-empty-state" role="status">Reading the commit graph…</p>;
  if (!revision) return <p className="version-empty-state">The first commit will appear here.</p>;

  async function loadOlder() {
    setLoading(true);
    setLoadError('');
    try {
      const page = await client.call<Page>('project.version.graph', { projectId: target.projectId, revision: useApp.getState().revision, offset: commits.length });
      if (active.current) {
        const known = new Set(commits.map(({ id }) => id));
        const older = page.commits.filter(({ id }) => !known.has(id));
        setGraph({ commits: [...commits, ...older], more: page.more && older.length > 0 });
      }
    } catch (error) {
      if (active.current) setLoadError((error as Error).message);
    } finally {
      if (active.current) setLoading(false);
    }
  }

  return (
    <div className="version-history-body git-history">
      <div className="version-commit-list">
        <ol className="project-commits git-graph-list" aria-label="Commit graph">
          {commits.map((commit, index) => (
            <li key={commit.id}>
              <button type="button" aria-pressed={revision.id === commit.id} onClick={() => setSelected(commit.id)}
                title={`${commit.summary}\n${commit.author} · ${commitTime(commit.date)}`}>
                <GraphCell row={rows[index]} lanes={lanes} head={commit.id === status.head} merge={commit.parents.length > 1} />
                <span className="project-commit-copy">
                  <strong>
                    {refs.get(commit.id)?.map((ref) => (
                      <span key={ref.name} className={`git-ref ${ref.kind}`}>
                        {ref.kind === 'remote' && provider ? <ProviderMark provider={provider.id} /> : <GitBranch size={11} aria-hidden="true" />}{ref.name}
                      </span>
                    ))}
                    <span className="git-commit-summary">{commit.summary}</span>
                  </strong>
                  <small><span>{commit.author}</span><time dateTime={commit.date}>{ago(commit.date)}</time></small>
                </span>
                <code>{commit.id.slice(0, 7)}</code>
              </button>
            </li>
          ))}
        </ol>
        {graph.more && (
          <button type="button" className="btn ghost version-more-history" disabled={busy || loading} onClick={() => void loadOlder()}>
            <ChevronDown size={15} aria-hidden="true" /> {loading ? 'Loading commits…' : 'Load older commits'}
          </button>
        )}
        {loadError && <p className="version-list-empty project-version-error" role="alert">{loadError}</p>}
      </div>
      <div className="version-history-selection">
        <div className="git-commit-head">
          <div>
            <h3>{revision.summary}</h3>
            <p>
              <span>{revision.author}</span>
              <time dateTime={revision.date}>{commitTime(revision.date)}</time>
              <code title={revision.id}>{revision.id.slice(0, 10)}</code>
              {revision.parents.length > 1 && <span>Merge of {revision.parents.length} parents</span>}
            </p>
          </div>
          <button type="button" className="btn" disabled={busy} onClick={() => void write('openRevision', { commit: revision.id }, 'Opened a copy of the revision.')}>
            <FolderOpen size={15} aria-hidden="true" /> Open revision as copy
          </button>
        </div>
        <ChangesView key={revision.id} {...target} ready={connected} commit={revision.id} refresh={refresh} />
      </div>
    </div>
  );
}
