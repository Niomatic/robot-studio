import { ArrowUpFromLine, CircleAlert, CircleCheck, GitCommitHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { GitModal } from './GitModal';
import type { VersionRemote, VersionRemoteTest, VersionStatus, VersionTarget, VersionWrite } from './model';

export function publishLabel(status: VersionStatus) {
  if (status.incoming) return 'Push';
  return status.history.length === 1 ? 'Publish first commit' : 'Publish branch';
}

export function PublishDialog({ status, target, busy, write, close }: {
  status: VersionStatus & { remote: VersionRemote; head: string };
  target: VersionTarget;
  busy: boolean;
  write: VersionWrite;
  close(): void;
}) {
  const [preview] = useState(() => ({
    url: status.remote.url, branch: status.remote.branch, head: status.head,
    summary: status.history.find((commit) => commit.id === status.head)?.summary,
    title: status.incoming ? 'Push commit' : publishLabel(status),
  }));
  const [error, setError] = useState('');
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState<'check' | 'push' | null>(null);
  const active = useRef(false);
  const stale = preview.url !== status.remote.url || preview.branch !== status.remote.branch || preview.head !== status.head;
  const ready = !busy && !pending && !stale && !status.diverged;
  const payload = { url: preview.url, branch: preview.branch, head: preview.head };

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function testPush() {
    if (!ready) return;
    setPending('check');
    setError('');
    setChecked(false);
    try {
      const state = useApp.getState();
      if (state.project?.id !== target.projectId) return;
      const result = await client.call<VersionRemoteTest>('project.version.testRemote', {
        projectId: target.projectId, revision: state.revision, ...payload,
      });
      if (active.current) setChecked(result.pushChecked === true);
    } catch (failure) {
      if (active.current) setError((failure as Error).message);
    } finally {
      if (active.current) setPending(null);
    }
  }

  async function publish() {
    if (!ready) return;
    setPending('push');
    setError('');
    try {
      const result = await write('push', payload, 'Commit pushed to origin.', setError);
      if (active.current && result) close();
    } finally {
      if (active.current) setPending(null);
    }
  }

  return (
    <GitModal title={preview.title}
      description="Review the Git destination before publishing." icon={ArrowUpFromLine} close={close} locked={pending === 'push'}>
      <form onSubmit={(event) => { event.preventDefault(); void publish(); }}>
        <div className="git-modal-body">
          <section className="git-publish-review">
            <h3><GitCommitHorizontal size={17} aria-hidden="true" />{preview.summary ?? 'Robot project commit'}</h3>
            <p>This publishes the committed robot project and its Git history.</p>
            <dl className="git-publish-destination">
              <div><dt>Repository</dt><dd><code>{preview.url}</code></dd></div>
              <div><dt>Branch</dt><dd><code>{preview.branch}</code></dd></div>
              <div><dt>Commit</dt><dd><code>{preview.head}</code></dd></div>
            </dl>
          </section>
          {(error || stale || status.diverged) && <div className="git-check-output error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            {stale ? 'The destination or commit changed. Reopen the push review.' : status.diverged ? 'The local and remote branches have diverged.' : error}
          </div>}
          {pending && <div className="git-check-output pending" role="status">
            {pending === 'push' ? 'Publishing the reviewed commit…' : 'Checking push access. Complete Git sign-in if prompted…'}
          </div>}
          {!pending && !stale && checked && <div className="git-check-output success" role="status">
            <CircleCheck size={16} aria-hidden="true" />Git’s dry run completed. No refs were updated.
          </div>}
        </div>
        <footer className="git-modal-footer">
          <button type="button" className="btn ghost" data-autofocus disabled={pending === 'push'} onClick={close}>Cancel</button>
          <button type="button" className="btn" disabled={!ready} onClick={() => void testPush()}>Check push access</button>
          <button type="submit" className="btn primary" disabled={!ready}>Push commit</button>
        </footer>
      </form>
    </GitModal>
  );
}
