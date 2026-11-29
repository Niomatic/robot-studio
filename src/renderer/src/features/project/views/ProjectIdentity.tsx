import { ArrowUpRight, Check, Pencil } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import type { ProjectCommand } from '@core/commands/project';
import type { Projection } from '@core/types';
import { dispatch, useApp } from '@/state/store';

interface Metadata {
  name: string;
  description: string;
  projection: Projection;
  fixedBase: boolean;
}

const projectionLabel = { first: 'First-angle', third: 'Third-angle' };
const dateFormatter = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const day = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
};

export function ProjectIdentity() {
  const project = useApp((s) => s.project)!;
  const filePath = useApp((s) => s.filePath);
  const connected = useApp((s) => s.connected);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const [draft, setDraft] = useState<Metadata | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const before = useRef<Metadata>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { name, description, projection = 'first', createdAt, updatedAt } = project;
  const fixedBase = project.fixedBase === true;

  const start = () => {
    before.current = { name, description, projection, fixedBase };
    setDraft(before.current);
    setError('');
  };
  const close = () => {
    setDraft(null);
    requestAnimationFrame(() => edit.current?.focus());
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || !before.current || busy || !connected) return;
    const nextName = draft.name.trim();
    if (!nextName) {
      titleField.current?.setCustomValidity('Enter a project title.');
      titleField.current?.reportValidity();
      return;
    }
    // Leave edits to other fields made by a teammate or agent while the form was open intact.
    const baseline = before.current;
    const command: ProjectCommand = { type: 'project.meta' };
    if (nextName !== baseline.name) command.name = nextName;
    if (draft.description !== baseline.description) command.description = draft.description.trim();
    if (draft.projection !== baseline.projection) command.projection = draft.projection;
    if (draft.fixedBase !== baseline.fixedBase) command.fixedBase = draft.fixedBase;
    if (command.name === undefined && command.description === undefined && command.projection === undefined && command.fixedBase === undefined) {
      close();
      return;
    }
    const current = useApp.getState();
    if (current.project?.id !== project.id || current.filePath !== filePath) return;
    setBusy(true);
    setError('');
    const result = await dispatch(command, filePath);
    setBusy(false);
    if (result) close();
    else setError('The project details could not be saved.');
  };

  return (
    <div className="project-overview-identity">
      {draft ? (
        <form className="project-overview-form" aria-label="Edit project details" onSubmit={(event) => void save(event)} onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}>
          <label htmlFor={`${id}-title`}>Project title</label>
          <input id={`${id}-title`} ref={titleField} className="input" value={draft.name} autoFocus required disabled={busy} onChange={(event) => {
            event.currentTarget.setCustomValidity('');
            setDraft({ ...draft, name: event.currentTarget.value });
          }} />
          <label htmlFor={`${id}-description`}>Description</label>
          <textarea id={`${id}-description`} className="input" value={draft.description} rows={5} disabled={busy}
            onChange={(event) => setDraft({ ...draft, description: event.currentTarget.value })} />
          <label htmlFor={`${id}-projection`}>Drawing projection</label>
          <select id={`${id}-projection`} className="input" value={draft.projection} disabled={busy}
            onChange={(event) => setDraft({ ...draft, projection: event.currentTarget.value as Projection })}>
            <option value="first">First-angle</option>
            <option value="third">Third-angle</option>
          </select>
          <label htmlFor={`${id}-base`}>Base</label>
          <select id={`${id}-base`} className="input" value={draft.fixedBase ? 'fixed' : 'free'} disabled={busy}
            onChange={(event) => setDraft({ ...draft, fixedBase: event.currentTarget.value === 'fixed' })}>
            <option value="free">Stands free</option>
            <option value="fixed">Fixed to the world</option>
          </select>
          <div className="project-overview-actions">
            <button className="btn primary" type="submit" disabled={busy || !connected}><Check size={15} aria-hidden="true" /> {busy ? 'Saving…' : 'Save changes'}</button>
            <button className="btn" type="button" disabled={busy} onClick={close}>Cancel</button>
          </div>
          {error && <p className="project-overview-error" role="alert">{error}</p>}
        </form>
      ) : (
        <>
          <h2>{name}</h2>
          <p className="project-overview-description">{description || 'Add a description'}</p>
          <div className="project-overview-actions">
            <button ref={edit} className="btn primary" type="button" disabled={!connected} onClick={start}><Pencil size={15} aria-hidden="true" /> Edit details</button>
            <button className="btn" type="button" onClick={() => setWorkspace('assembly')}><ArrowUpRight size={15} aria-hidden="true" /> Open in Robot</button>
          </div>
          <dl className="project-overview-facts">
            <div><dt>Created</dt><dd>{day(createdAt)}</dd></div>
            <div><dt>Last changed</dt><dd>{day(updatedAt)}</dd></div>
            <div><dt>Drawing projection</dt><dd>{projectionLabel[projection]}</dd></div>
            <div><dt>Base</dt><dd>{fixedBase ? 'Fixed to the world' : 'Stands free'}</dd></div>
          </dl>
        </>
      )}
    </div>
  );
}
