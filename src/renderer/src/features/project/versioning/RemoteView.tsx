import { ArrowDownToLine, ArrowUpFromLine, CircleCheck, Download, FolderOpen, GitCommitHorizontal, Link2 } from 'lucide-react';
import { PublishDialog, publishLabel } from './PublishDialog';
import { RemoteDialog } from './RemoteDialog';
import type { GitDialogKind, VersionStatus, VersionTarget, VersionWrite } from './model';
import { ProviderMark, gitProvider, gitTransport } from './remoteProviders';
import './remote.css';

interface RemoteActions {
  status: VersionStatus;
  busy: boolean;
  write: VersionWrite;
  setDialog(mode: GitDialogKind | null): void;
}

export function RemoteView({ status, busy, write, setDialog, reviewFirstCommit }: RemoteActions & { reviewFirstCommit(): void }) {
  const { remote, head, incoming, ahead, behind, diverged } = status;
  if (!remote) return null;
  const provider = gitProvider(remote.url);
  const transport = gitTransport(remote.url);
  const publishState = !head ? 'First commit needed'
    : !incoming ? 'Ready to publish'
    : ahead || behind ? `${ahead ?? 0} ahead · ${behind ?? 0} behind`
    : 'Up to date';
  return (
    <section className="git-remote-view git-remote-card" aria-label="Connected Git remote">
      <div className="git-remote-card-heading">
        <span className="git-remote-mark"><ProviderMark provider={provider.id} /></span>
        <div><h3>{provider.name} · origin</h3><p><code>{remote.url}</code></p></div>
        <span className="git-remote-linked"><CircleCheck size={13} aria-hidden="true" /> Linked</span>
      </div>
      <dl className="git-remote-detail">
        <div><dt>Branch</dt><dd><code>{remote.branch}</code></dd></div>
        <div><dt>Connection</dt><dd>{transport?.toUpperCase()}</dd></div>
        <div><dt>Publication</dt><dd>{publishState}</dd></div>
      </dl>
      {diverged && <p className="git-remote-warning">The branches have diverged. Reconcile them in Git, or open the incoming revision as a copy.</p>}
      <div className="git-remote-actions">
        {head ? (
          <button type="button" className="btn primary" disabled={busy || !!diverged} onClick={() => setDialog('publish')}>
            <ArrowUpFromLine size={15} aria-hidden="true" /> {publishLabel(status)}
          </button>
        ) : (
          <button type="button" className="btn primary" disabled={busy} onClick={reviewFirstCommit}>
            <GitCommitHorizontal size={15} aria-hidden="true" /> Review first commit
          </button>
        )}
        <button type="button" className="btn" disabled={busy} onClick={() => void write('fetch', undefined, 'Remote history fetched.')}>
          <Download size={15} aria-hidden="true" /> Fetch
        </button>
        <button type="button" className="btn" disabled={busy || !head || !!diverged} onClick={() => void write('pull', undefined, 'Project synced from origin.')}>
          <ArrowDownToLine size={15} aria-hidden="true" /> Pull
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setDialog('connect')}>
          <Link2 size={14} aria-hidden="true" /> Edit connection
        </button>
        {incoming && !!behind && <button type="button" className="btn ghost" disabled={busy}
          onClick={() => void write('openRevision', { commit: incoming }, 'Opened a copy of the incoming revision.')}>
          <FolderOpen size={15} aria-hidden="true" /> Open incoming as copy
        </button>}
      </div>
    </section>
  );
}

export function RemoteDialogs({ dialog, status, target, busy, write, setDialog }: RemoteActions & {
  dialog: GitDialogKind | null;
  target: VersionTarget;
}) {
  const close = () => setDialog(null);
  if (dialog === 'publish' && status.remote && status.head) {
    return <PublishDialog status={{ ...status, remote: status.remote, head: status.head }} {...{ target, busy, write, close }} />;
  }
  if (dialog === 'connect') {
    return <RemoteDialog initial={status.remote} branchName={status.branch} clone={false} {...{ target, busy, write, close }} />;
  }
  return null;
}
