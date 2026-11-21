import { GitCommitHorizontal, ListChecks } from 'lucide-react';
import { useState } from 'react';
import type { VersionChange, VersionTarget } from '@/features/project/versioning/model';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import type { Saver } from '../useDebouncedSave';
import { GitFiles, isCodeFile, type GitSelection } from './GitFiles';
import { useGitRead } from './useGitRead';

interface WorkingChanges {
  changes: VersionChange[];
  branch: string;
  head: string | null;
}

export function GitChanges({ target, refresh, saver, selected, select }: {
  target: VersionTarget;
  refresh: number;
  saver: Saver;
  selected: GitSelection | null;
  select(selection: GitSelection | null): void;
}) {
  const [review, setReview] = useState<{ revision: number; refresh: number }>();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const reviewed = review?.revision === target.revision && review.refresh === refresh;
  const working = useGitRead<WorkingChanges>('changes', { ...target, scope: 'code' }, refresh, 150);
  const all = useGitRead<WorkingChanges>('changes', reviewed ? target : null, refresh);
  const files = all.data?.changes.filter(isCodeFile) ?? working.data?.changes;
  const others = all.data?.changes.filter((change) => !isCodeFile(change));
  const picked = selected?.commit ? undefined : selected?.change.path;
  const inspect = (change: VersionChange) => select({ change });

  async function saveEditor() {
    if (!await saver.settle()) throw new Error('An editor change could not be saved. Check the editor and review the files again.');
    const latest = useApp.getState();
    if (latest.project?.id !== target.projectId || !latest.connected) throw new Error('The project changed. Reopen Git to review the current project.');
    return latest.revision;
  }

  async function reviewProject() {
    setPending(true);
    setError('');
    try {
      setReview({ revision: await saveEditor(), refresh });
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function commitProject() {
    if (!reviewed || !all.data?.changes.length || !message.trim()) return;
    const { branch, head } = all.data;
    setPending(true);
    setError('');
    try {
      if (await saveEditor() !== target.revision) throw new Error('The project changed. Review the updated files before committing.');
      const result = await client.call<{ id: string; created: boolean }>('project.version.commit', {
        ...target, message: message.trim(), expected: { branch, head },
      });
      setReview(undefined);
      select(null);
      if (result.created) setMessage('');
      useApp.getState().toast('info', result.created ? `Project committed as ${result.id.slice(0, 8)}.` : 'The project has no changes to commit.');
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="code-git-list">
        <h3>Code changes {files && <span>{files.length}</span>}</h3>
        {!files && !working.error && <p role="status">Reading changes…</p>}
        {!files && working.error && <p className="code-git-error" role="alert">{working.error}</p>}
        {files && !files.length && <p>No uncommitted code changes.</p>}
        {files && <GitFiles files={files} selected={picked} onSelect={inspect} />}
        {reviewed && (
          <>
            <h3>Other project files {others && <span>{others.length}</span>}</h3>
            {all.error && <p className="code-git-error" role="alert">{all.error}</p>}
            {!others && !all.error && <p role="status">Reading all project files…</p>}
            {others && !others.length && <p>No changes outside Code.</p>}
            {others && <GitFiles files={others} selected={picked} onSelect={inspect} />}
          </>
        )}
      </div>
      <form className="code-git-commit" onSubmit={(event) => { event.preventDefault(); void commitProject(); }}>
        <p>Commits include the entire robot project.</p>
        {review && !reviewed && <p role="status">The project changed. Review the files again.</p>}
        {error && <p className="code-git-error" role="alert">{error}</p>}
        {!reviewed ? (
          <button className="btn" type="button" disabled={pending} onClick={() => void reviewProject()}>
            <ListChecks size={15} /> Review project commit
          </button>
        ) : all.data && !all.data.changes.length ? (
          <p role="status">The project is clean.</p>
        ) : (
          <>
            <input className="input" aria-label="Commit message" name="message" maxLength={240} placeholder="Commit message" autoComplete="off" required
              value={message} readOnly={pending} onChange={(event) => setMessage(event.target.value)} />
            <button className="btn primary" type="submit" disabled={pending || !all.data?.changes.length || !message.trim()}>
              <GitCommitHorizontal size={15} /> {pending ? 'Committing…' : 'Commit project'}
            </button>
          </>
        )}
      </form>
    </>
  );
}
