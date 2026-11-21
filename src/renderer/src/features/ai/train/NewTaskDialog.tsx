import { AlertTriangle, FileCode2, ListChecks, Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeRecipe } from '@core/ai/training';
import { useApp } from '@/state/store';
import { TrainingField } from './TrainingField';
import type { Tasks } from './useTasks';
import type { TrainerState } from './useTraining';

type TaskSetupProps = {
  trainers: TrainerState[] | null;
  tasks: Tasks;
  trainerId?: string;
  onMade(id: string): void;
  onBusy?(busy: boolean): void;
};

/** A trainer's task template and supported options, in the wizard or from the task library. */
export function TaskSetup({ trainers, tasks, trainerId, onMade, onBusy }: TaskSetupProps) {
  const robot = useApp((s) => s.project?.name ?? 'this robot');
  const openSettings = useApp((s) => s.openSettings);
  const templates = (trainers ?? []).filter((trainer) => !trainerId || trainer.id === trainerId)
    .flatMap((trainer) => (trainer.kinds ?? []).map((kind) => ({ key: trainer.id + '/' + kind.id, trainer, kind })));
  const [key, setKey] = useState('');
  const [name, setName] = useState<string>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const selected = templates.find((template) => template.key === key) ?? templates[0];
  const title = name ?? selected?.kind.name ?? '';

  const generate = async () => {
    if (!selected || !title.trim() || busy) return;
    const draft = Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim()).map(([key, value]) => [key, value.trim()]));
    let options;
    try {
      options = normalizeRecipe(selected.kind, draft);
    } catch (error) {
      setFailed((error as Error).message);
      return;
    }
    setBusy(true);
    onBusy?.(true);
    setFailed('');
    const result = await tasks.generate({ trainer: selected.trainer.id, kind: selected.kind.id, name: title.trim(), options });
    setBusy(false);
    onBusy?.(false);
    if ('failed' in result) setFailed(result.failed);
    else onMade(result.id);
  };

  return (
    <div className="tr-layout">
      <section className="tr-panel">
        <h2>Task template</h2>
        {!trainers ? <p role="status"><Loader2 className="spin" size={14} /> Finding trainers…</p> : (
          <div className="tr-rows">
            {templates.map(({ key, trainer, kind }) => (
              <button key={key} className="tr-row" aria-pressed={selected?.key === key} disabled={busy} onClick={() => { setKey(key); setName(undefined); setValues({}); setFailed(''); }}>
                <ListChecks size={16} /><span><b>{kind.name}</b><small>{trainer.name}</small></span>
              </button>
            ))}
          </div>
        )}
        {trainers && !templates.length && <>
          <p>Isaac Lab provides templates for tasks generated from your robot.</p>
          <button className="btn" onClick={() => openSettings('addons')}>Open Add-ons settings</button>
        </>}
        {selected && (
          <>
            <p>{selected.kind.what}</p>
            <label className="tr-field"><span>Task name</span><input className="input" value={title} maxLength={80} disabled={busy} onChange={(event) => setName(event.target.value)} /></label>
            {selected.kind.fields.length > 0 && (
              <details className="tr-disclosure">
                <summary>Task options</summary>
                <fieldset className="tr-fields" disabled={busy}>
                  {selected.kind.fields.map((field) => <TrainingField key={field.key} field={field} value={values[field.key] ?? String(field.default ?? '')} onChange={(value) => setValues((previous) => ({ ...previous, [field.key]: value }))} />)}
                </fieldset>
              </details>
            )}
            {failed && <p className="tr-alert" role="alert"><AlertTriangle size={15} /> {failed}</p>}
            <button className="btn primary" disabled={busy || !title.trim()} onClick={() => void generate()}>{busy ? <Loader2 className="spin" size={14} /> : <Plus size={14} />} {busy ? 'Generating task…' : 'Generate task'}</button>
          </>
        )}
      </section>
      <aside className="tr-panel">
        <h2>Source</h2>
        <dl className="tr-summary"><div><dt>Robot</dt><dd>{robot}</dd></div>{selected && <div><dt>Trainer</dt><dd>{selected.trainer.name}</dd></div>}</dl>
        <p><FileCode2 size={14} /> The task uses this project’s robot description and generated code.</p>
      </aside>
    </div>
  );
}

export function NewTaskDialog({ trainers, tasks, onClose, onMade }: { trainers: TrainerState[] | null; tasks: Tasks; onClose(): void; onMade(id: string): void }) {
  const [busy, setBusy] = useState(false);
  return createPortal(
    <div className="backdrop" onMouseDown={() => !busy && onClose()}>
      <div className="dialog tr-dialog" role="dialog" aria-modal="true" aria-label="New learning task" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.key === 'Escape' && !busy && onClose()}>
        <div className="dialog-head">
          <h2>New learning task</h2>
          <button className="icon-btn sm tr-close" aria-label="Close" disabled={busy} onClick={onClose}><X size={15} /></button>
        </div>
        <div className="dialog-body tr-task-body"><TaskSetup trainers={trainers} tasks={tasks} onMade={onMade} onBusy={setBusy} /></div>
      </div>
    </div>,
    document.body,
  );
}
