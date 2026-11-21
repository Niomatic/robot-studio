import { CircleAlert, CircleCheck, Download, KeyRound, Link2, LockKeyhole } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { GitModal } from './GitModal';
import type { VersionRemote, VersionRemoteTest, VersionTarget, VersionWrite } from './model';
import { GIT_PROVIDERS, ProviderMark, gitProvider, gitTransport, type GitTransport } from './remoteProviders';

export function RemoteDialog({ initial, branchName, target, clone, busy, write, close }: {
  initial?: VersionRemote;
  branchName?: string;
  target: VersionTarget;
  clone: boolean;
  busy: boolean;
  write: VersionWrite;
  close(): void;
}) {
  const [url, setUrl] = useState(initial?.url ?? '');
  const [branch, setBranch] = useState(initial?.branch ?? branchName ?? 'main');
  const [provider, setProvider] = useState(initial ? gitProvider(initial.url) : GIT_PROVIDERS[0]);
  const [transport, setTransport] = useState<GitTransport>(gitTransport(initial?.url ?? '') ?? 'https');
  const [checked, setChecked] = useState<VersionRemoteTest | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [pending, setPending] = useState<'check' | 'save' | null>(null);
  const [error, setError] = useState('');
  const active = useRef(false);
  const id = useId();
  const next = { url: url.trim(), branch: branch.trim() };
  const ready = !busy && pending === null;
  const projectName = useApp((state) => state.project?.name);
  const signInHint = transport === 'https' ? 'Git Credential Manager opens sign-in when the repository requires it.' : 'OpenSSH uses your configured key and the server’s trusted host entry.';

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  function reset() {
    setChecked(null);
    setError('');
    setCheckFailed(false);
  }

  async function submit(save: boolean, offline = false) {
    if (!ready) return;
    if (!next.url || !next.branch || gitTransport(next.url) !== transport) {
      setError('Enter a repository URL that matches the connection method and a branch name.');
      return;
    }
    setError('');
    setCheckFailed(false);
    let testing = false;
    try {
      let result = checked;
      if (!offline && (!result || !save)) {
        testing = true;
        setPending('check');
        const state = useApp.getState();
        if (state.project?.id !== target.projectId) return;
        result = await client.call<VersionRemoteTest>('project.version.testRemote', {
          projectId: target.projectId, revision: state.revision, ...next,
        });
        if (!active.current || useApp.getState().project?.id !== target.projectId) return;
        testing = false;
        setChecked(result);
      }
      if (!save) return;
      if (clone && !result?.branchExists) {
        setError(result?.empty ? 'The repository has no branches to clone.' : 'Choose an existing branch to clone.');
        return;
      }
      setPending('save');
      const success = clone ? 'Opened the cloned robot project.' : offline ? 'Origin saved for later.' : 'Origin connected.';
      const saved = await write(clone ? 'clone' : 'remote', { ...(result?.remote ?? next) }, success, setError);
      if (active.current && saved) close();
    } catch (failure) {
      if (active.current) {
        setChecked(null);
        setError((failure as Error).message);
        setCheckFailed(testing);
      }
    } finally {
      if (active.current) setPending(null);
    }
  }

  return (
    <GitModal title={clone ? 'Clone a robot project' : 'Connect a Git remote'}
      description={clone ? 'Choose a repository and branch to open as a separate project.' : `Link a repository to ${projectName ?? 'this robot project'}.`}
      icon={clone ? Download : Link2} close={close} locked={pending === 'save'}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(true); }}>
        <div className="git-modal-body">
          <div className="git-provider-grid" role="group" aria-label="Git hosting provider">
            {GIT_PROVIDERS.map((option) => (
              <button key={option.id} type="button" aria-pressed={option.id === provider.id} disabled={!ready}
                onClick={() => {
                  if (option.id === provider.id) return;
                  setProvider(option);
                  if (next.url && gitProvider(next.url).id !== option.id) setUrl('');
                  reset();
                }}>
                <ProviderMark provider={option.id} /><span>{option.name}</span>
              </button>
            ))}
          </div>
          <div className="git-method-grid" role="group" aria-label="Connection method">
            <button type="button" aria-pressed={transport === 'https'} disabled={!ready} onClick={() => { setTransport('https'); reset(); }}>
              <LockKeyhole size={16} aria-hidden="true" /><span><strong>HTTPS</strong><small>Sign in with Git Credential Manager</small></span>
            </button>
            <button type="button" aria-pressed={transport === 'ssh'} disabled={!ready} onClick={() => { setTransport('ssh'); reset(); }}>
              <KeyRound size={16} aria-hidden="true" /><span><strong>SSH</strong><small>Use your configured SSH key</small></span>
            </button>
          </div>
          <div className="git-remote-fields">
            <label htmlFor={`${id}-url`}>Repository URL
              <input className="input mono" id={`${id}-url`} data-autofocus value={url} placeholder={provider[transport]}
                required autoComplete="off" spellCheck={false} maxLength={2048} readOnly={!ready} onChange={(event) => {
                  const value = event.target.value;
                  setUrl(value);
                  const detected = gitTransport(value);
                  if (detected) {
                    setTransport(detected);
                    setProvider(gitProvider(value));
                  }
                  reset();
                }} />
            </label>
            <label htmlFor={`${id}-branch`}>Branch
              <input className="input mono" id={`${id}-branch`} value={branch} required autoComplete="off" spellCheck={false}
                maxLength={120} readOnly={!ready} onChange={(event) => { setBranch(event.target.value); reset(); }} />
            </label>
          </div>
          {error && <div className="git-check-output error" role="alert"><CircleAlert size={16} aria-hidden="true" />{error}</div>}
          {pending && <div className="git-check-output pending" role="status">
            {pending === 'save' ? clone ? 'Cloning the robot project…' : 'Saving origin…'
              : transport === 'https' ? 'Checking repository access. Complete Git Credential Manager sign-in if prompted…' : 'Checking repository access with OpenSSH…'}
          </div>}
          {!pending && checked && <div className="git-check-output success" role="status">
            <CircleCheck size={16} aria-hidden="true" />
            <div>
              <strong>Repository is reachable.</strong>
              {checked.empty ? <p>The repository has no branches yet.</p>
                : checked.branchExists ? <p>Branch <code>{checked.remote.branch}</code> is available.</p>
                : <p>Branch <code>{checked.remote.branch}</code> is not present on the remote.</p>}
              {!checked.branchExists && checked.defaultBranch && <button type="button" className="btn ghost"
                disabled={!ready} onClick={() => { setBranch(checked.defaultBranch!); reset(); }}>Use {checked.defaultBranch}</button>}
            </div>
          </div>}
          {!pending && !checked && !error && <p className="git-check-output" role="status">{signInHint}</p>}
        </div>
        <footer className="git-modal-footer">
          <button className="btn ghost" type="button" disabled={pending === 'save'} onClick={close}>Cancel</button>
          {checkFailed && !clone && <button className="btn ghost" type="button" disabled={!ready}
            onClick={() => void submit(true, true)}>Save address for later</button>}
          <button className="btn" type="button" disabled={!ready || !next.url || !next.branch} onClick={() => void submit(false)}>Test connection</button>
          <button className="btn primary" type="submit" disabled={!ready || !next.url || !next.branch}>{clone ? 'Clone project' : 'Connect remote'}</button>
        </footer>
      </form>
    </GitModal>
  );
}
