import { Box, ChevronDown, CircleAlert, CircleCheck, Download, Plus } from 'lucide-react';
import { Fragment, useState } from 'react';
import { pythonEnvironmentDetail, selectProjectEnvironment, useProjectEnvironmentId, usePythonEnvironments } from '@/state/pythonEnvironments';
import { useApp } from '@/state/store';
import { EnvironmentForm, type EnvironmentAction } from './EnvironmentForm';
import './environments.css';

export function EnvironmentsPage() {
  const { state, failed } = usePythonEnvironments();
  const projectName = useApp((s) => s.project?.name);
  const filePath = useApp((s) => s.filePath);
  const selected = useProjectEnvironmentId();
  const [openActionsId, setOpenActionsId] = useState<string | null>(null);
  const [action, setAction] = useState<EnvironmentAction | null>(null);
  const environments = state?.environments ?? [];
  const current = environments.find((item) => item.id === selected);
  const unavailable = !!state && !!selected && !current?.available;
  const closeAction = () => setAction(null);

  return (
    <div className="environments-page">
      {projectName && (
        <section className="set-group">
          <h3>Project runtime</h3>
          <div className="set-row env-runtime">
            <div className="set-head">
              <div className="set-label">{projectName}</div>
              <div className="set-detail">Runs local Python files and apps with this environment.</div>
              {unavailable && <div className="tool-card-error">Choose another environment, or add the Python interpreter again and select it.</div>}
            </div>
            <select
              className="input"
              aria-label="Project environment"
              value={selected}
              disabled={!state}
              onChange={(event) => void selectProjectEnvironment(event.target.value, filePath)}
            >
              <option value="">System Python</option>
              {selected && !current && <option value={selected}>{state ? 'Environment unavailable' : 'Checking environment…'}</option>}
              {environments.map((item) => <option key={item.id} value={item.id} disabled={!item.available && item.id !== selected}>{item.name}{item.available ? (item.version ? ` · Python ${item.version}` : '') : ' · unavailable'}</option>)}
            </select>
          </div>
        </section>
      )}
      <section className="set-group">
        <div className="env-section-head">
          <h3>On this computer</h3>
          <button className="btn sm primary" onClick={() => setAction({ kind: 'add' })}><Plus size={14} /> Add environment</button>
        </div>
        {action?.kind === 'add' && <EnvironmentForm key="add" action={action} onClose={closeAction} />}
        {!state && <p className="set-detail" role="status">{failed ? 'Could not load environments. Reopen this page to try again.' : 'Looking for environments…'}</p>}
        {state && !environments.length && <p className="set-detail">Add a shared environment to reuse Python and its packages across projects.</p>}
        {environments.map((item) => (
          <Fragment key={item.id}>
            <article className={`tool-card ${item.available ? 'here' : 'missing'}`}>
              <span className="tool-card-icon"><Box size={18} /></span>
              <div className="tool-card-text">
                <div className="tool-card-name">{item.name}</div>
                <div className="tool-card-does">{pythonEnvironmentDetail(item)}</div>
                <div className="tool-card-path" title={item.interpreter}>{item.interpreter}</div>
              </div>
              <div className="env-card-side">
                <span className={`tool-card-state ${item.available ? 'here' : 'missing'}`}>
                  {item.available ? <CircleCheck size={14} /> : <CircleAlert size={14} />}
                  {item.available ? 'Ready' : 'Unavailable'}
                </span>
                <div className="env-actions">
                  {item.kind === 'managed' && item.available && (
                    <button className="btn sm" onClick={() => setAction({ kind: 'install', environment: item })} aria-label={`Install package in ${item.name}`}><Download size={13} /> Install package</button>
                  )}
                  <button className="btn sm" aria-label={`Manage ${item.name}`} aria-expanded={openActionsId === item.id} onClick={() => setOpenActionsId(openActionsId === item.id ? null : item.id)}>Manage <ChevronDown size={13} /></button>
                </div>
              </div>
              {openActionsId === item.id && (
                <div className="env-actions env-manage">
                  <button className="btn sm" onClick={() => setAction({ kind: 'rename', environment: item })}>Rename</button>
                  <button className="btn sm danger" onClick={() => setAction({ kind: 'remove', environment: item })}>Remove…</button>
                </div>
              )}
            </article>
            {action && action.kind !== 'add' && action.environment.id === item.id && (
              <EnvironmentForm key={`${action.kind}:${item.id}`} action={action} onClose={closeAction} />
            )}
          </Fragment>
        ))}
      </section>
    </div>
  );
}
