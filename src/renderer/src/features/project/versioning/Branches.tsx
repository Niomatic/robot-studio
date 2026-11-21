import { GitBranch, Plus } from 'lucide-react';
import { useState } from 'react';
import type { VersionStatus, VersionWrite } from './model';

export function Branches({ status, busy, write }: { status: VersionStatus; busy: boolean; write: VersionWrite }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  if (!status.branch) return null;
  const names = [status.branch, ...((status.branches ?? []).map(({ name }) => name).filter((name) => name !== status.branch))];
  const branch = name.trim();

  return (
    <div className="version-branch-controls" aria-label="Branches">
      <GitBranch size={15} aria-hidden="true" />
      <select className="input mono" aria-label="Local branch" value={status.branch} disabled={busy} onChange={(event) => {
        void write('switchBranch', { branch: event.target.value }, 'Switched branch.');
      }}>
        {names.map((branch) => <option key={branch}>{branch}</option>)}
      </select>
      {creating ? (
        <form className="version-branch-form" onSubmit={(event) => {
          event.preventDefault();
          if (busy || !branch || names.includes(branch)) return;
          void write('createBranch', { branch }, 'Created and switched branch.').then((result) => {
            if (!result) return;
            setName('');
            setCreating(false);
          });
        }}>
          <input className="input" aria-label="New branch name" value={name} placeholder="Branch name" autoComplete="off" maxLength={120}
            onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.stopPropagation()} readOnly={busy} autoFocus />
          <button className="btn" type="submit" disabled={busy || !branch || names.includes(branch)}>Create and switch</button>
          <button className="btn ghost" type="button" disabled={busy} onClick={() => setCreating(false)}>Cancel</button>
        </form>
      ) : (
        <button className="btn ghost" type="button" disabled={busy || !status.head} onClick={() => setCreating(true)}>
          <Plus size={14} aria-hidden="true" /> New branch
        </button>
      )}
    </div>
  );
}
