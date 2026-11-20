import { AlertTriangle, ListChecks, Loader2, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TaskKindSpec } from '@core/ai/training';
import { useApp } from '@/state/store';
import { Field } from './NewRunDialog';
import type { Tasks } from './useTasks';
import type { TrainerState } from './useTraining';

type Kind = { trainer: TrainerState; kind: TaskKindSpec };

const draftOf = (kind: TaskKindSpec): Record<string, string> => Object.fromEntries(kind.fields.map((f) => [f.key, f.default === undefined ? '' : String(f.default)]));

/**
 * "New learning task" (package AI5): the kinds of task the trainers of this computer write from the robot, as cards; the
 * chosen one's options drawn from what its trainer declares; Create. The trainer's add-on writes the task.
 */
export function NewTaskDialog({ trainers, tasks, onClose, onMade }: { trainers: TrainerState[] | null; tasks: Tasks; onClose(): void; onMade(id: string): void }) {
  const desktop = useApp((s) => !!s.info?.desktop);
  const robot = useApp((s) => s.project?.name ?? 'the robot');
  const kinds: Kind[] = (trainers ?? []).flatMap((trainer) => (trainer.kinds ?? []).map((kind) => ({ trainer, kind })));
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = kinds.find((k) => `${k.trainer.id}/${k.kind.id}` === picked) ?? kinds[0];
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (chosen) setDraft(draftOf(chosen.kind));
    setFailed(null);
  }, [chosen?.trainer.id, chosen?.kind.id]);

  const create = async () => {
    if (!chosen) return;
    setBusy(true);
    setFailed(null);
    const options = Object.fromEntries(
      chosen.kind.fields.flatMap((f) => {
        const text = (draft[f.key] ?? '').trim();
        if (!text) return [];
        return [[f.key, f.kind === 'number' && Number.isFinite(Number(text)) ? Number(text) : text]];
      }),
    );
    const out = await tasks.generate({ trainer: chosen.trainer.id, kind: chosen.kind.id, name: name.trim(), options });
    setBusy(false);
    if ('failed' in out) setFailed(out.failed);
    else onMade(out.id);
  };

  return createPortal(
    <div className="backdrop" onMouseDown={() => !busy && onClose()}>
      <div className="dialog ai-dialog tr-dialog" role="dialog" aria-label="New learning task" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}>
        <div className="dialog-head">
          <h2>New learning task</h2>
          <button className="icon-btn sm" style={{ marginLeft: 'auto' }} aria-label="Close" disabled={busy} onClick={onClose}>
            <X size={15} />
          </button>
        </div>
        <div className="dialog-body tr-new">
          <aside className="tr-trainers">
            <p className="ai-quiet">A task is what a policy is trained on. Its trainer writes it from {robot} as it is designed — its links, joints, feet and servos by name — so nothing is written by hand.</p>
            {!trainers && <Loader2 size={16} className="spin" />}
            {kinds.map((k) => (
              <button key={`${k.trainer.id}/${k.kind.id}`} className={`tr-trainer${k === chosen ? ' on' : ''}`} onClick={() => setPicked(`${k.trainer.id}/${k.kind.id}`)}>
                <b>
                  <ListChecks size={13} /> {k.kind.name}
                </b>
                <span>{k.kind.what}</span>
                <em className={k.trainer.ready ? 'ok' : 'no'}>
                  {k.trainer.name}
                  {k.trainer.ready ? '' : ' · not ready here'}
                </em>
              </button>
            ))}
            {trainers && !kinds.length && <p className="ai-quiet">No trainer of this computer writes learning tasks. Isaac Lab does: add its add-on in Settings → Add-ons.</p>}
          </aside>
          {chosen && (
            <div className="tr-recipe-form">
              <p className="ai-quiet">
                <b>{chosen.kind.name}</b> — written by {chosen.trainer.name}'s add-on into the project's ai/tasks/ folder, the robot's URDF beside it. It is a starting point: read and edit it as code before a long run.
              </p>
              <label className="tr-field">
                <span>Name of the task</span>
                <input className="input" value={name} placeholder={`${robot} ${chosen.kind.name}`} dir="auto" onChange={(e) => setName(e.target.value)} />
              </label>
              {chosen.kind.fields.map((field) => (
                <Field key={field.key} field={field} value={draft[field.key] ?? ''} desktop={desktop} onChange={(next) => setDraft({ ...draft, [field.key]: next })} />
              ))}
              {failed && (
                <p className="ai-finding error">
                  <AlertTriangle size={14} /> {failed}
                </p>
              )}
              <div className="tr-start">
                <small>{busy ? 'Writing the robot and the task — the parts\' shapes are built the first time, which takes a little while.' : 'Nothing is trained yet: a task is trained from its page.'}</small>
                <button className="btn primary" disabled={busy} onClick={() => void create()}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Create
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
