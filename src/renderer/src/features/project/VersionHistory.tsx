import { ArrowRight, Check, GitBranch, GitCommitHorizontal, History, Link2, RefreshCw } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { Branches } from '@/features/project/versioning/Branches';
import { ChangesView } from '@/features/project/versioning/ChangesView';
import { HistoryView } from '@/features/project/versioning/HistoryView';
import { RemoteDialogs, RemoteView } from '@/features/project/versioning/RemoteView';
import { GitSetupFlow } from '@/features/project/versioning/GitSetupFlow';
import type { GitDialogKind, VersionStatus, VersionWrite } from '@/features/project/versioning/model';
import './versions.css';

const PAGES = [
  { id: 'commit', title: 'Commit', Icon: GitCommitHorizontal },
  { id: 'history', title: 'History', Icon: History },
  { id: 'remote', title: 'Remote', Icon: Link2 },
] as const;
type GitPage = (typeof PAGES)[number]['id'];

const OPERATION: Record<string, string> = {
  initialize: 'Initializing the local repository…',
  commit: 'Recording the robot project…',
  createBranch: 'Creating a branch…',
  switchBranch: 'Switching branches…',
  push: 'Pushing the reviewed commit…',
  fetch: 'Fetching remote history…',
  pull: 'Syncing the project from origin…',
  openRevision: 'Opening a copy of the revision…',
};

const INITIAL_COMMIT_MESSAGE = 'Initial robot design';

export function VersionHistory({ id, projectId, filePath, active }: { id: string; projectId: string; filePath: string; active: boolean }) {
  const connected = useApp((s) => s.connected);
  const revision = useApp((s) => s.revision);
  const projectName = useApp((s) => s.project?.name);
  const [page, setPage] = useState<GitPage>('commit');
  const [status, setStatus] = useState<VersionStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [actionError, setActionError] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dialog, setDialog] = useState<GitDialogKind | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState('');
  const [workingCount, setWorkingCount] = useState<number | null>(null);
  const [focusFirstCommit, setFocusFirstCommit] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const messageId = useId();

  useEffect(() => active ? client.onPush((event) => {
    if (event.type === 'project-versions') setRefresh((n) => n + 1);
  }) : undefined, [active]);
  useEffect(() => { if (!active) setDialog(null); }, [active]);

  useEffect(() => {
    if (!connected || !active) return;
    let current = true;
    setLoading(true);
    setStatusError('');
    void client.call<VersionStatus>('project.version.status').then(
      (next) => {
        if (!current) return;
        if (next.projectId === projectId) setStatus(next);
        else setStatusError('The project changed. Refresh Source Control.');
        setLoading(false);
      },
      (error: Error) => {
        if (!current) return;
        setStatusError(error.message);
        setLoading(false);
      },
    );
    return () => { current = false; };
  }, [active, connected, projectId, filePath, refresh]);

  const busy = !connected || loading || pending !== null;
  const writesBlocked = busy || !!statusError;
  const ready = status?.state === 'ready';
  const available = !!status && status.state !== 'unavailable';
  const firstCommit = ready && !status.head;
  const commitMessage = message ?? (firstCommit ? INITIAL_COMMIT_MESSAGE : '');
  const isCurrent = () => {
    const state = useApp.getState();
    return panel.current && state.project?.id === projectId && state.filePath === filePath;
  };
  const selectPage = (next: GitPage) => {
    setPage(next);
    setActionError('');
    setNotice('');
  };
  const gitPageKeys = (event: KeyboardEvent<HTMLButtonElement>, from: GitPage) => {
    const visible = PAGES.filter(({ id: name }) => name !== 'history' || status?.head);
    const index = visible.findIndex(({ id: name }) => name === from);
    let next: GitPage;
    if (event.key === 'Home') next = visible[0].id;
    else if (event.key === 'End') next = visible[visible.length - 1].id;
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
      next = visible[(index + step + visible.length) % visible.length].id;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    selectPage(next);
    document.getElementById(`${id}-${next}-tab`)?.focus();
  };

  const write: VersionWrite = async <T,>(method: string, args?: Record<string, unknown>, success?: string, onError?: (message: string) => void) => {
    if (writesBlocked || !isCurrent()) return null;
    setPending(method);
    setActionError('');
    setNotice('');
    try {
      const result = await client.call<T>(`project.version.${method}`, { projectId, revision: useApp.getState().revision, ...args });
      if (isCurrent()) {
        if (success) setNotice(success);
        if (method === 'remote') setPage('remote');
        setRefresh((n) => n + 1);
      } else if (success) {
        useApp.getState().toast('info', success);
      }
      return { result };
    } catch (error) {
      if (isCurrent()) {
        const explanation = (error as Error).message;
        if (onError) onError(explanation);
        else setActionError(explanation);
      }
      return null;
    } finally {
      if (isCurrent()) setPending(null);
    }
  };

  async function commit() {
    const trimmed = commitMessage.trim();
    if (!trimmed) return;
    const response = await write<{ id: string; created: boolean }>('commit', { message: trimmed });
    if (!response || !isCurrent()) return;
    const { id, created } = response.result;
    if (created) setMessage(null);
    setNotice(created
      ? firstCommit ? `Local setup complete · First commit ${id.slice(0, 8)}` : `Committed as ${id.slice(0, 8)}.`
      : 'Working project has no changes to commit.');
  }

  const target = { projectId, revision };
  const commitForm = (
    <form className={`project-checkpoint${firstCommit ? '' : ' git-commit-card'}`} onSubmit={(event) => { event.preventDefault(); void commit(); }}>
      {!firstCommit && (
        <div className="git-commit-description">
          <div className="git-inline-icon"><GitCommitHorizontal size={17} aria-hidden="true" /></div>
          <div><h3>Commit working changes</h3><p>Include all current changes to the robot package.</p></div>
        </div>
      )}
      <label htmlFor={messageId}>Commit message</label>
      <div className="project-checkpoint-input">
        <input className="input" id={messageId} value={commitMessage} maxLength={240} placeholder="Describe the design change" autoComplete="off" required
          autoFocus={firstCommit && focusFirstCommit && active} readOnly={pending !== null}
          onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => event.stopPropagation()} />
        <button className="btn primary" type="submit" disabled={writesBlocked || !commitMessage.trim() || (firstCommit && workingCount === null)}>
          <GitCommitHorizontal size={15} aria-hidden="true" /> {firstCommit ? 'Create first commit' : 'Commit all'}
        </button>
      </div>
    </form>
  );

  return (
    <>
      <aside className="project-side" aria-label="Git navigation">
        <div className="project-scroll workspace-dock-scroll">
          <h2 className="project-side-label">Source control</h2>
          <nav className="version-navigation" role="tablist" aria-label="Git views" aria-orientation="vertical">
            {PAGES.map(({ id: name, title, Icon }) => (
              <button type="button" key={name} role="tab" id={`${id}-${name}-tab`} aria-controls={`${id}-views`}
                aria-selected={name === page} tabIndex={name === page ? 0 : -1}
                disabled={!available || (name === 'history' && !status.head)}
                onClick={() => selectPage(name)} onKeyDown={(event) => gitPageKeys(event, name)}>
                <Icon size={14} aria-hidden="true" /> {name === 'commit' && status?.state === 'disabled' ? 'Git setup' : title}
              </button>
            ))}
          </nav>
        </div>
      </aside>
      <section className="project-versions file-preview project-sheet" id={id} ref={panel} aria-label={projectName ? `Git for ${projectName}` : 'Git'}>
        <header className="file-head version-toolbar">
          <span className="project-mark"><GitBranch size={19} aria-hidden="true" /></span>
          <div className="file-head-text"><h1 className="file-title">Source control</h1></div>
          <div className="version-toolbar-actions">
            {ready && <Branches {...{ status, write }} busy={writesBlocked} />}
            <button className="btn ghost" type="button" disabled={busy} onClick={() => {
              setActionError('');
              setRefresh((n) => n + 1);
            }}><RefreshCw size={13} aria-hidden="true" /> Refresh</button>
          </div>
        </header>
        <div className="file-body workspace-dock-scroll" id={`${id}-views`} role="tabpanel" aria-labelledby={`${id}-${page}-tab`}>
          <div className="project-versions-body">
            {!connected && <p role="status">Connecting to Robot Studio…</p>}
            {connected && loading && !status && <p role="status">Loading Git status…</p>}
            {(statusError || actionError) && <p className="project-version-error version-feedback" role="alert">{statusError || actionError}</p>}
            {((pending && !dialog) || notice) && (
              <p className={`version-feedback${!pending ? ' git-feedback-success' : ''}`} role="status">
                {!pending && <Check size={15} aria-hidden="true" />}{pending ? OPERATION[pending] ?? 'Running Git operation…' : notice}
              </p>
            )}
            {status?.state === 'unavailable' && <p>Install Git, then restart Robot Studio to enable Source Control.</p>}
            {status?.state === 'disabled' && page !== 'history' && (
              <GitSetupFlow status={status} title={page === 'remote' ? 'Set up Git to connect a remote' : 'Start version history'}
                description={page === 'remote'
                  ? 'Initialize a local Git repository for this robot so you can link it to a Git host.'
                  : 'Keep the assembly, electronics, firmware and assets together in one Git history.'}>
                <button className="btn primary" type="button" disabled={writesBlocked} onClick={() => {
                  setFocusFirstCommit(page === 'commit');
                  void write('initialize');
                }}><GitBranch size={16} aria-hidden="true" /> Initialize Git <ArrowRight size={15} aria-hidden="true" /></button>
              </GitSetupFlow>
            )}
            {ready && page === 'remote' && (status.remote ? (
              <RemoteView {...{ status, write, setDialog }} busy={writesBlocked} reviewFirstCommit={() => {
                setFocusFirstCommit(true);
                selectPage('commit');
              }} />
            ) : (
              <GitSetupFlow status={status} title={firstCommit ? 'Connect a Git remote' : 'Your local history is ready'}
                description={firstCommit
                  ? 'You can connect a Git host now. Create a local commit before publishing.'
                  : 'Keep saving versions on this computer, or connect a Git host to publish and sync your project.'}>
                <button className="btn primary" type="button" disabled={writesBlocked} onClick={() => setDialog('connect')}>
                  <Link2 size={16} aria-hidden="true" /> Connect remote <ArrowRight size={15} aria-hidden="true" />
                </button>
              </GitSetupFlow>
            ))}
            {ready && page === 'commit' && firstCommit && (
              <GitSetupFlow status={status} title="Save the first robot version"
                description="Review the files below and add a commit message. This version captures the complete robot project.">
                {commitForm}
              </GitSetupFlow>
            )}
            {ready && page === 'commit' && (
              <>
                {!firstCommit && status.head && workingCount === 0 && (
                  <section className="git-publish-next">
                    <div className="git-inline-icon git-clean-mark"><Check size={19} aria-hidden="true" /></div>
                    <div className="git-clean-copy">
                      <h3>Working project is clean</h3>
                      <p>Latest commit <code title={status.head}>{status.head.slice(0, 8)}</code>
                        {status.history[0]?.summary ? ` · ${status.history[0].summary}` : ''}
                      </p>
                    </div>
                    <button className="btn" type="button" disabled={writesBlocked}
                      onClick={() => status.remote ? setPage('remote') : setDialog('connect')}>
                      <Link2 size={15} aria-hidden="true" /> {status.remote ? 'Review remote' : 'Connect remote'}
                    </button>
                  </section>
                )}
                {!firstCommit && !!workingCount && commitForm}
                <ChangesView {...target} ready={connected && active} head={status.head} refresh={refresh} onWorkingCount={setWorkingCount} />
              </>
            )}
            {ready && status.head && page === 'history' && <HistoryView key={JSON.stringify([status.branch, status.head])}
              {...{ status, target, refresh, write }} connected={connected && active} busy={writesBlocked} />}
          </div>
        </div>
        {active && status && dialog && <RemoteDialogs {...{ status, write, dialog, setDialog, target }} busy={writesBlocked} />}
      </section>
    </>
  );
}
