import { ArrowDown, ArrowUp, Check, CloudDownload, ExternalLink, GitBranch, GitCommitHorizontal, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { areaTotals } from '@core/versioning/areas';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { ago } from '@/features/home/ago';
import { AreaBar, AreaIcon, LineCounts, areaInfo } from '@/features/project/versioning/areas';
import type { VersionChange, VersionStatus } from '@/features/project/versioning/model';
import { ProviderMark, gitProvider } from '@/features/project/versioning/remoteProviders';
import './gitMenu.css';

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const hostPath = (url: string) => url.replace(/^(?:https|ssh):\/\//, '').replace(/^[\w.-]+@/, '').replace(/\.git$/, '');

/**
 * Git in the top bar (brief 271): a mark that counts the uncommitted files, and on a click where the project stands —
 * the last commit here, the remote and what is still to push or pull, and the working changes by engineering area.
 * Source Control opens in a window of its own for the rest.
 */
export function GitMenu() {
  const connected = useApp((s) => s.connected);
  const projectId = useApp((s) => s.project!.id);
  const filePath = useApp((s) => s.filePath);
  const revision = useApp((s) => s.revision);
  const openWindow = useApp((s) => s.openWindow);
  const toast = useApp((s) => s.toast);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<VersionStatus | null>(null);
  const [working, setWorking] = useState<VersionChange[] | null>(null);
  const [tick, setTick] = useState(0);
  const [fetching, setFetching] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => client.onPush((event) => {
    if (event.type === 'project-versions') setTick((n) => n + 1);
  }), []);
  useEffect(() => {
    if (!connected) return;
    let current = true;
    void client.call<VersionStatus>('project.version.status').then(
      (next) => { if (current) setStatus(next.projectId === projectId ? next : null); },
      () => { if (current) setStatus(null); },
    );
    return () => { current = false; };
  }, [connected, projectId, filePath, tick, open]);

  const ready = status?.state === 'ready';
  // The count follows the edits a moment after they settle; open, the lines are counted too.
  useEffect(() => {
    if (!connected || !ready) {
      setWorking(null);
      return;
    }
    let current = true;
    const timer = window.setTimeout(() => {
      void client.call<{ changes: VersionChange[] }>('project.version.changes', { projectId, revision: useApp.getState().revision, stats: open }).then(
        ({ changes }) => { if (current) setWorking(changes); },
        () => undefined,
      );
    }, open ? 0 : 1500);
    return () => { current = false; window.clearTimeout(timer); };
  }, [connected, ready, status?.head, projectId, revision, open, tick]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  const files = working?.length ?? 0;
  const ahead = status?.ahead ?? 0;
  const behind = status?.behind ?? 0;
  const remote = status?.remote;
  const provider = remote && gitProvider(remote.url);
  const last = status?.history[0];
  const totals = areaTotals(working ?? []);
  const counted = working?.some((change) => change.added !== undefined);
  const sum = (key: 'added' | 'deleted') => (counted ? totals.reduce((n, total) => n + total[key], 0) : undefined);
  const incoming = status?.incoming && status.history.find(({ id }) => id === status.incoming);
  const title = !status ? 'Git'
    : status.state === 'unavailable' ? 'Git is not installed'
    : status.state === 'disabled' ? 'Git — not set up for this project'
    : [`Git · ${status.branch}`, files && `${plural(files, 'uncommitted file')}`, ahead && `${plural(ahead, 'commit')} to push`, behind && `${behind} to pull`].filter(Boolean).join(' · ');

  const showWindow = () => {
    setOpen(false);
    openWindow({ sourceControl: true });
  };
  async function fetchRemote() {
    setFetching(true);
    try {
      await client.call('project.version.fetch', { projectId, revision: useApp.getState().revision });
      toast('info', 'Fetched the remote branch.');
    } catch (error) {
      toast('error', (error as Error).message);
    } finally {
      setFetching(false);
    }
  }

  return (
    <div className="menu-wrap git-menu" ref={wrap}>
      <button type="button" className={`icon-btn git-btn ${open ? 'on' : ''}`} aria-expanded={open} aria-haspopup="dialog" title={title} onClick={() => setOpen(!open)}>
        <GitBranch size={16} />
        {files > 0 && <span className="git-btn-badge">{files > 99 ? '99+' : files}</span>}
        {!files && (ahead > 0 || behind > 0) && <span className="git-btn-dot" />}
      </button>
      {open && (
        <div className="git-pop" role="dialog" aria-label="Git status">
          <header className="git-pop-head">
            <span className="git-pop-mark"><GitBranch size={17} aria-hidden="true" /></span>
            <div>
              <strong>{ready ? status.branch : 'Git'}</strong>
              <small>{ready ? `${plural(status.branches?.length || 1, 'local branch', 'local branches')}${status.history.length ? '' : ' · no commits yet'}` : 'Version control'}</small>
            </div>
            <button type="button" className="icon-btn sm" title="Refresh" onClick={() => setTick((n) => n + 1)}><RefreshCw size={13} /></button>
          </header>

          {!status && <p className="git-pop-note">Reading Git status…</p>}
          {status?.state === 'unavailable' && <p className="git-pop-note">Install Git, then restart Robot Studio to keep this project’s history.</p>}
          {status?.state === 'disabled' && (
            <p className="git-pop-note">Version history is off for this project. Set up Git to record its mechanics, electronics and code together, commit by commit.</p>
          )}

          {ready && (
            <>
              <section className="git-pop-section">
                <h4>Local</h4>
                {last && status.head ? (
                  <div className="git-pop-row">
                    <GitCommitHorizontal size={15} aria-hidden="true" />
                    <div>
                      <strong title={last.summary}>{last.summary}</strong>
                      <small>{last.author} · committed {ago(last.date)} · <code>{status.head.slice(0, 7)}</code></small>
                    </div>
                  </div>
                ) : <p>No commits yet. The first commit records the whole robot.</p>}
              </section>

              <section className="git-pop-section">
                <h4>Remote</h4>
                {remote && provider ? (
                  <>
                    <div className="git-pop-row">
                      <ProviderMark provider={provider.id} />
                      <div>
                        <strong>{provider.name} · origin/{remote.branch}</strong>
                        <small title={remote.url}>{hostPath(remote.url)}</small>
                      </div>
                    </div>
                    <div className="git-pop-sync">
                      <span className={ahead ? 'out' : ''} title="Commits here that the remote does not have"><ArrowUp size={13} aria-hidden="true" />{ahead} to push</span>
                      <span className={behind ? 'in' : ''} title="Fetched commits this project does not have"><ArrowDown size={13} aria-hidden="true" />{behind} to pull</span>
                      <span className="when">{status.syncedAt ? `Synced ${ago(status.syncedAt)}` : 'Never pushed or fetched'}</span>
                    </div>
                    {status.incoming && (
                      <small className="git-pop-origin">
                        origin at <code>{status.incoming.slice(0, 7)}</code>{incoming ? ` · ${incoming.summary}` : ''}
                        {!ahead && !behind && <> · <Check size={12} aria-hidden="true" /> up to date</>}
                      </small>
                    )}
                    {status.diverged && <p className="git-pop-warn"><TriangleAlert size={13} aria-hidden="true" /> The branches have diverged. Reconcile them before pushing.</p>}
                  </>
                ) : <p>No remote linked. Connect GitHub, GitLab or another Git host in Source Control.</p>}
              </section>

              <section className="git-pop-section">
                <h4>Uncommitted {working && <span>{plural(files, 'file')}</span>}<LineCounts added={sum('added')} deleted={sum('deleted')} /></h4>
                {!working ? <p>Reading changes…</p> : !files ? (
                  <p className="git-pop-clean"><Check size={14} aria-hidden="true" /> Working project is clean</p>
                ) : (
                  <>
                    <AreaBar totals={totals} />
                    <ul className="git-pop-areas">
                      {totals.map((total) => (
                        <li key={total.area} title={areaInfo(total.area).detail}>
                          <AreaIcon area={total.area} />
                          <span>{areaInfo(total.area).label}</span>
                          <LineCounts added={counted ? total.added : undefined} deleted={counted ? total.deleted : undefined} />
                          <span className="n">{plural(total.files, 'file')}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            </>
          )}

          <footer className="git-pop-foot">
            {ready && remote && (
              <button type="button" className="btn" disabled={fetching} onClick={() => void fetchRemote()}>
                <CloudDownload size={14} aria-hidden="true" /> {fetching ? 'Fetching…' : 'Fetch'}
              </button>
            )}
            <button type="button" className="btn primary" disabled={status?.state === 'unavailable'} onClick={showWindow}>
              <ExternalLink size={14} aria-hidden="true" /> {status?.state === 'disabled' ? 'Set up Git' : 'Open Source Control'}
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}
