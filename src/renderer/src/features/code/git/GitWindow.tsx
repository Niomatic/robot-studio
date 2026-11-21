import { ExternalLink, Files, GitBranch, History, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import type { VersionStatus } from '@/features/project/versioning/model';
import { useCode } from '../ide/codeStore';
import { ToolWindowFrame } from '../ide/ToolWindowFrame';
import type { Saver } from '../useDebouncedSave';
import { GitChanges } from './GitChanges';
import { GitDiff } from './GitDiff';
import type { GitSelection } from './GitFiles';
import { GitHistory } from './GitHistory';
import { useGitRead } from './useGitRead';
import './git.css';

export function GitWindow({ saver, diffHost }: { saver: Saver; diffHost: HTMLDivElement | null }) {
  const projectId = useApp((s) => s.project!.id);
  const revision = useApp((s) => s.revision);
  const connected = useApp((s) => s.connected);
  const [page, setPage] = useState<'changes' | 'history'>('changes');
  const [selection, select] = useState<GitSelection | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [initializing, setInitializing] = useState(false);
  const [initError, setInitError] = useState('');
  const target = { projectId, revision };
  const status = useGitRead<VersionStatus>('status', connected ? {} : null, refresh);
  const repo = status.data?.projectId === projectId ? status.data : undefined;
  const ready = repo?.state === 'ready';

  useEffect(() => client.onPush((event) => {
    if (event.type === 'project-versions') {
      select(null);
      setRefresh((n) => n + 1);
    }
  }), []);
  useEffect(() => useCode.subscribe((next, prev) => {
    if (next.active !== prev.active || next.recent !== prev.recent) select(null);
  }), []);

  async function initialize() {
    setInitError('');
    setInitializing(true);
    try {
      const state = useApp.getState();
      if (state.project?.id !== projectId) throw new Error('The project changed. Reopen Git to continue.');
      await client.call('project.version.initialize', { projectId, revision: state.revision });
      setRefresh((n) => n + 1);
    } catch (error) {
      setInitError((error as Error).message);
    } finally {
      setInitializing(false);
    }
  }

  return (
    <ToolWindowFrame id="git" head={
      <button className="icon-btn sm code-git-refresh" type="button" aria-label="Refresh Git" title="Refresh Git" disabled={!connected || initializing}
        onClick={() => { setInitError(''); setRefresh((n) => n + 1); }}><RefreshCw size={14} /></button>
    }>
      <div className="code-git">
        {ready && (
          <>
            <div className="code-git-branch">
              <GitBranch size={14} aria-hidden="true" /><strong title={repo.branch}>{repo.branch}</strong>
              <span className="grow" />
              <button className="icon-btn sm" type="button" aria-label="Open Project Git" title="Manage branches and remotes in Project → Git"
                onClick={() => { useApp.setState({ projectTab: 'git' }); useApp.getState().setWorkspace('project'); }}><ExternalLink size={13} /></button>
            </div>
            <nav className="code-git-tabs" aria-label="Code Git views">
              <button type="button" aria-pressed={page === 'changes'} onClick={() => { setPage('changes'); if (page !== 'changes') select(null); }}><Files size={14} /> Changes</button>
              <button type="button" aria-pressed={page === 'history'} onClick={() => { setPage('history'); if (page !== 'history') select(null); }}><History size={14} /> History</button>
            </nav>
            {page === 'changes'
              ? <GitChanges {...{ target, refresh, saver, select }} selected={selection} />
              : <GitHistory {...{ target, refresh, select }} selected={selection} />}
          </>
        )}
        {!connected && <p role="status">Connecting to Robot Studio…</p>}
        {connected && !repo && !status.error && <p role="status">Reading Git status…</p>}
        {status.error && <p className="code-git-error" role="alert">{status.error}</p>}
        {initError && <p className="code-git-error" role="alert">{initError}</p>}
        {repo?.state === 'unavailable' && <p>Install Git, then restart Robot Studio to enable source control.</p>}
        {repo?.state === 'disabled' && (
          <div className="code-git-setup">
            <GitBranch size={24} aria-hidden="true" />
            <h3>Enable source control</h3>
            <p>Use one Git repository for the robot project and its code.</p>
            <button className="btn primary" type="button" disabled={initializing} onClick={() => void initialize()}>
              {initializing ? 'Initializing…' : 'Initialize Git'}
            </button>
          </div>
        )}
      </div>
      {selection && diffHost && ready && createPortal(<GitDiff {...{ selection, target, refresh, connected }} close={() => select(null)} />, diffHost)}
    </ToolWindowFrame>
  );
}
