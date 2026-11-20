import { AlertTriangle, Check, FolderOpen, Loader2, Play, Plus, Puzzle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { offersOfTrainers } from '@core/addons';
import type { TrainerField } from '@core/ai/training';
import { request, useApp } from '@/state/store';
import type { Training, TrainerState } from './useTraining';

type Draft = Record<string, string>;

const draftOf = (trainer: TrainerState): Draft => Object.fromEntries(trainer.fields.map((f) => [f.key, f.default === undefined ? '' : String(f.default)]));

/** One field of a recipe or of a task's options, drawn from what its trainer declares. A "task" field offers `tasks`: the project's learning tasks for that trainer. */
export function Field({ field, value, onChange, desktop, tasks = [] }: { field: TrainerField; value: string; onChange(next: string): void; desktop: boolean; tasks?: { id: string; name: string }[] }) {
  const choose = async () => {
    const out = await request<{ folder?: string }>('settings.chooseFolder', { title: field.label });
    if (out?.folder) onChange(out.folder);
  };
  return (
    <label className="tr-field">
      <span>
        {field.label}
        {field.required && <i title="Needed"> *</i>}
        {field.unit && <small> · {field.unit}</small>}
      </span>
      {field.kind === 'task' ? (
        <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{tasks.length ? '— none: a project of your own below' : 'This project has no learning task for it yet (New task)'}</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      ) : field.kind === 'choice' ? (
        <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
          {!field.required && field.default === undefined && <option value="">—</option>}
          {field.choices!.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      ) : (
        <div className="tr-input">
          <input className="input" value={value} inputMode={field.kind === 'number' ? 'decimal' : undefined} placeholder={field.kind === 'folder' ? 'The full path of a folder of this computer' : field.kind === 'number' && field.min !== undefined ? `${field.min} to ${field.max ?? '∞'}` : undefined} dir="auto" onChange={(e) => onChange(e.target.value)} />
          {field.kind === 'folder' && desktop && (
            <button type="button" className="btn" onClick={() => void choose()}>
              <FolderOpen size={13} /> Choose…
            </button>
          )}
        </div>
      )}
      {field.hint && <small>{field.hint}</small>}
    </label>
  );
}

/** "New training run": the trainers as cards, the chosen one's recipe drawn from its declaration, and Start. */
export function NewRunDialog({ training, onClose, onStarted, initial }: { training: Training; onClose(): void; onStarted(id: string): void; initial?: { trainer: string; task: string; name?: string } }) {
  const addons = useApp((s) => s.addons);
  const projectTasks = useApp((s) => s.project?.aiTasks);
  const desktop = useApp((s) => !!s.info?.desktop);
  const trainers = training.trainers;
  const [picked, setPicked] = useState<string | null>(initial?.trainer ?? null);
  const trainer = trainers?.find((t) => t.id === picked) ?? trainers?.find((t) => t.ready) ?? trainers?.[0];
  const [draft, setDraft] = useState<Draft>({});
  const [name, setName] = useState(initial?.name ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    // A run of a task the person picked: its field of kind "task" names it.
    if (trainer) setDraft({ ...draftOf(trainer), ...(initial?.trainer === trainer.id ? Object.fromEntries(trainer.fields.filter((f) => f.kind === 'task').map((f) => [f.key, initial.task])) : {}) });
    setFailed(null);
  }, [trainer?.id]);
  const offers = addons ? offersOfTrainers(addons) : [];

  const start = async () => {
    if (!trainer) return;
    setBusy('start');
    setFailed(null);
    const recipe = Object.fromEntries(
      trainer.fields.flatMap((f) => {
        const text = (draft[f.key] ?? '').trim();
        if (!text) return [];
        return [[f.key, f.kind === 'number' && Number.isFinite(Number(text)) ? Number(text) : text]];
      }),
    );
    const out = await training.start({ name: name.trim() || `${trainer.name} run`, trainer: trainer.id, recipe });
    setBusy(null);
    if ('failed' in out) setFailed(out.failed);
    else onStarted(out.id);
  };
  const add = async (source: string, id: string) => {
    setBusy(id);
    await request('addons.install', { source, id });
    setBusy(null);
  };

  return createPortal(
    <div className="backdrop" onMouseDown={onClose}>
      <div className="dialog ai-dialog tr-dialog" role="dialog" aria-label="New training run" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="dialog-head">
          <h2>New training run</h2>
          <button className="icon-btn sm" style={{ marginLeft: 'auto' }} aria-label="Close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="dialog-body tr-new">
          <aside className="tr-trainers">
            <p className="ai-quiet">Robot Studio trains nothing itself: it runs a trainer's programs, follows them, and brings the model a run makes into the AI place.</p>
            {!trainers && <Loader2 size={16} className="spin" />}
            {trainers?.map((t) => (
              <button key={t.id} className={`tr-trainer${t.id === trainer?.id ? ' on' : ''}`} onClick={() => setPicked(t.id)}>
                <b>
                  {t.name}
                  {t.version && <small> {t.version}</small>}
                </b>
                <span>{t.what}</span>
                <em className={t.ready ? 'ok' : 'no'}>{t.ready ? <><Check size={12} /> Ready here</> : <><AlertTriangle size={12} /> Not ready here</>}</em>
              </button>
            ))}
            {offers.map((offer) => (
              <div key={offer.id} className="tr-trainer offer">
                <b>
                  <Puzzle size={13} /> {offer.provides.trainers!.map((t) => t.name).join(', ')}
                </b>
                <span>{offer.description}</span>
                <button className="btn" disabled={busy !== null} onClick={() => void add(offer.source, offer.id)}>
                  {busy === offer.id ? <Loader2 size={13} className="spin" /> : <Plus size={13} />} Add the add-on
                </button>
              </div>
            ))}
          </aside>
          {trainer && (
            <div className="tr-recipe-form">
              <p className="ai-quiet">
                <b>{trainer.name}</b> — {trainer.makes}
              </p>
              {!trainer.ready && trainer.problem && (
                <p className="ai-finding">
                  <AlertTriangle size={14} /> {trainer.problem}
                </p>
              )}
              <label className="tr-field">
                <span>Name of the run</span>
                <input className="input" value={name} placeholder={`${trainer.name} run`} dir="auto" onChange={(e) => setName(e.target.value)} />
              </label>
              {trainer.fields.map((field) => (
                <Field key={field.key} field={field} value={draft[field.key] ?? ''} desktop={desktop} tasks={(projectTasks ?? []).filter((t) => t.trainer === trainer.id)} onChange={(next) => setDraft({ ...draft, [field.key]: next })} />
              ))}
              {failed && (
                <p className="ai-finding error">
                  <AlertTriangle size={14} /> {failed}
                </p>
              )}
              <div className="tr-start">
                <small>It runs in the background; you can close this and follow it in the list of runs. Keep a first run small.</small>
                <button className="btn primary" disabled={!trainer.ready || busy !== null} onClick={() => void start()}>
                  {busy === 'start' ? <Loader2 size={14} className="spin" /> : <Play size={14} />} Start
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
