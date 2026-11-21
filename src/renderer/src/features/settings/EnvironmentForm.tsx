import { useEffect, useState, type FormEvent } from 'react';
import type { PythonEnvironment } from '@core/pythonEnvironment';
import { request, useApp } from '@/state/store';
import type { SystemInterpreters } from '@/state/pythonEnvironments';

export type EnvironmentAction =
  | { kind: 'add' }
  | { kind: 'rename' | 'install' | 'remove'; environment: PythonEnvironment };

export function EnvironmentForm({ action, onClose }: { action: EnvironmentAction; onClose(): void }) {
  const environment = action.kind === 'add' ? undefined : action.environment;
  const [name, setName] = useState(action.kind === 'rename' ? action.environment.name : '');
  const [kind, setKind] = useState<PythonEnvironment['kind']>('managed');
  const [path, setPath] = useState('');
  const [base, setBase] = useState('');
  const [packageSpec, setPackageSpec] = useState('');
  const [system, setSystem] = useState<SystemInterpreters | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useApp((s) => s.toast);

  useEffect(() => {
    if (action.kind !== 'add') return;
    let current = true;
    void request<SystemInterpreters>('python.systemInterpreters').then((answer) => {
      if (current) setSystem(answer ?? { list: [], chosen: null });
    });
    return () => { current = false; };
  }, [action.kind]);

  const bases = system?.list.filter((item) => item.source !== 'added') ?? [];
  const basePath = base || bases.find((item) => item.path === system?.chosen?.path)?.path || bases[0]?.path || '';
  const valid = action.kind === 'add'
    ? !!name.trim() && !!(kind === 'managed' ? basePath : path.trim())
    : action.kind === 'rename'
      ? !!name.trim() && name.trim() !== environment?.name
      : action.kind === 'install' ? !!packageSpec.trim() : true;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    let done: unknown;
    if (action.kind === 'add') {
      done = await request<PythonEnvironment>(kind === 'managed' ? 'python.environmentCreate' : 'python.environmentRegister', {
        name: name.trim(), path: kind === 'managed' ? basePath : path.trim(),
      });
    } else if (action.kind === 'rename') {
      done = await request('python.environmentRename', { id: action.environment.id, name: name.trim() });
    } else if (action.kind === 'remove') {
      done = await request('python.environmentRemove', { id: action.environment.id });
    } else {
      done = await request('python.environmentInstall', { id: action.environment.id, packageSpec: packageSpec.trim(), confirmed: true });
      if (done) toast('info', `Installed ${packageSpec.trim()} in ${action.environment.name}.`);
    }
    setBusy(false);
    if (done) onClose();
  };

  const heading = action.kind === 'add' ? 'Add environment'
    : action.kind === 'rename' ? `Rename ${action.environment.name}`
      : action.kind === 'install' ? `Install package in ${action.environment.name}`
        : `Remove ${action.environment.name}?`;
  const submitLabel = action.kind === 'add' ? (kind === 'managed' ? 'Create environment' : 'Add environment')
    : action.kind === 'rename' ? 'Save name'
      : action.kind === 'install' ? 'Download and install' : 'Remove environment';

  return (
    <form className="set-row stack env-form" aria-label={heading} onSubmit={(event) => void submit(event)}>
      <h4>{heading}</h4>
      <fieldset disabled={busy}>
        {(action.kind === 'add' || action.kind === 'rename') && (
          <label>Name<input className="input" autoFocus required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Robotics" /></label>
        )}
        {action.kind === 'add' && (
          <>
            <label>Setup
              <select className="input" value={kind} onChange={(event) => setKind(event.target.value as PythonEnvironment['kind'])}>
                <option value="managed">Create a managed environment</option>
                <option value="existing">Use an existing Python</option>
              </select>
            </label>
            {kind === 'managed' ? (
              <label>Base Python
                <select className="input" disabled={!bases.length} value={basePath} onChange={(event) => setBase(event.target.value)}>
                  {!bases.length && <option value="">{system ? 'No system Python detected' : 'Looking for Python…'}</option>}
                  {bases.map((item) => <option key={item.path} value={item.path}>Python {item.version} · {item.path}</option>)}
                </select>
              </label>
            ) : (
              <label>Python executable
                <input className="input mono" list="env-discovered-python" required value={path} onChange={(event) => setPath(event.target.value)} placeholder="Full path to Python" spellCheck={false} />
                <datalist id="env-discovered-python">{system?.list.map((item) => <option key={item.path} value={item.path}>Python {item.version}</option>)}</datalist>
              </label>
            )}
            <p className="set-detail">{kind === 'managed'
              ? 'Robot Studio creates a virtual environment from an installed Python. Install packages here once and reuse them across projects.'
              : 'Use an interpreter or virtual environment you already manage.'}</p>
          </>
        )}
        {action.kind === 'install' && (
          <>
            <label>Package
              <input className="input mono" autoFocus required spellCheck={false} value={packageSpec} onChange={(event) => setPackageSpec(event.target.value)} placeholder="e.g. numpy==2.2.0" />
            </label>
            <p className="set-detail">Enter a package name or an exact version. The PyPI download and installation apply to every project using {action.environment.name}.</p>
          </>
        )}
        {action.kind === 'remove' && (
          <>
            <p className="set-detail">Projects using {action.environment.name} will show it as unavailable. Choose another environment or add this interpreter again and select it.</p>
            <p className="set-detail">The interpreter and its packages stay at <code>{action.environment.interpreter}</code>.</p>
          </>
        )}
      </fieldset>
      <div className="env-actions">
        <button className="btn sm" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className={`btn sm ${action.kind === 'remove' ? 'danger' : 'primary'}`} type="submit" disabled={!valid || busy}>{busy ? 'Working…' : submitLabel}</button>
      </div>
    </form>
  );
}
