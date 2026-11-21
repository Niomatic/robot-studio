import { AlertTriangle, Check, FileCode2, FolderOpen, ListChecks, Play, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FRESHNESS_WORDS, taskFolder, type LearningTask } from '@core/ai/tasks';
import { trainerSpecs } from '@core/ai/training';
import { useApp } from '@/state/store';
import type { Tasks } from './useTasks';

export function TaskSheet({ task, tasks, onTrain }: { task: LearningTask; tasks: Tasks; onTrain(task: LearningTask): void }) {
  const desktop = useApp((s) => !!s.info?.desktop);
  const runs = useApp((s) => s.project?.aiRuns);
  const standing = tasks.standing.get(task.id);
  const spec = trainerSpecs().find((trainer) => trainer.id === task.trainer);
  const kind = spec?.kinds?.find((kind) => kind.id === task.kind);
  const [open, setOpen] = useState<{ path: string; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const fresh = standing?.fresh;
  const needsRepair = fresh === 'names' || !!standing?.missing.length;
  const trained = (runs ?? []).filter((run) => Object.values(run.recipe).includes(task.id));
  const show = async (path: string) => {
    if (open?.path === path) return setOpen(null);
    const text = await tasks.read(task.id, path);
    if (text !== null) setOpen({ path, text });
  };
  const rewrite = async () => {
    setBusy(true);
    await tasks.regenerate(task.id, false);
    setBusy(false);
  };
  return (
    <section className="tr-surface" aria-label="Learning task">
      <header className="tr-flow-head">
        <h1>{task.name}</h1>
        <p>{kind?.name ?? task.kind} · {spec?.name ?? task.trainer} · {task.trainerName}</p>
      </header>
      <div className="tr-layout">
        <section className="tr-panel">
          <h2>Task files</h2>
          <p>{taskFolder(task.id)}/</p>
          <div className="tr-rows">
            {task.files.map((file) => {
              const edited = standing?.edited.includes(file.path);
              const missing = standing?.missing.includes(file.path);
              return (
                <button className="tr-row" type="button" key={file.path} disabled={missing} aria-pressed={open?.path === file.path} onClick={() => void show(file.path)}>
                  <FileCode2 size={16} /><span><b>{file.path}</b><small>{missing ? 'Missing on this computer' : edited ? (file.generated ? 'Edited after generation' : 'Written by hand') : 'Task source'}</small></span>
                </button>
              );
            })}
            <div className="tr-selection"><FolderOpen size={16} /><div><b>robot/</b><small>URDF and meshes generated from the design</small></div></div>
          </div>
          {open && <pre className="tr-log tk-text" aria-label={open.path}>{open.text}</pre>}
          {desktop && <button className="btn" onClick={() => tasks.reveal(task.id)}><FolderOpen size={14} /> Show folder</button>}
          <details className="tr-disclosure">
            <summary>Task options</summary>
            {Object.keys(task.options).length ? (
              <dl className="tr-summary">
                {Object.entries(task.options).map(([key, value]) => {
                  const field = kind?.fields.find((field) => field.key === key);
                  const label = field?.choices?.find((choice) => choice.value === value)?.label ?? value;
                  return <div key={key}><dt>{field?.label ?? key}</dt><dd>{label}{field?.unit ? ' ' + field.unit : ''}</dd></div>;
                })}
              </dl>
            ) : <p>The trainer uses its defaults for this robot.</p>}
          </details>
        </section>
        <aside className="tr-panel">
          <span className="tr-route-icon motion"><ListChecks size={20} /></span>
          <h2>Task readiness</h2>
          {kind && <p>{kind.what}</p>}
          <dl className="tr-summary">
            <div><dt>Robot</dt><dd>{task.madeFrom.robot}</dd></div>
            <div><dt>Generated</dt><dd>{new Date(task.madeFrom.at).toLocaleDateString()}</dd></div>
          </dl>
          {!fresh ? <p role="status">Checking task files…</p> : (
            <p className={'tr-alert ' + (fresh === 'fresh' && !needsRepair ? 'info' : '')}>
              {fresh === 'fresh' && !needsRepair ? <Check size={15} /> : <AlertTriangle size={15} />}
              {standing?.missing.length ? 'Missing files: ' + standing.missing.join(', ') : FRESHNESS_WORDS[fresh]}
            </p>
          )}
          {task.note && <p>{task.note}</p>}
          <button className="btn primary" disabled={needsRepair || busy} onClick={() => onTrain(task)}><Play size={14} /> Train this task</button>
          <button className="btn" disabled={busy} onClick={() => void rewrite()} title="Regenerate from the current design and keep edited files"><RefreshCw size={14} className={busy ? 'spin' : undefined} /> {busy ? 'Regenerating…' : 'Regenerate task'}</button>
        </aside>
      </div>
      {trained.length > 0 && <section className="tr-panel"><h2>Training history</h2><p>{trained.map((run) => run.name + ' (' + run.status + ')').join(' · ')}</p></section>}
      <section className="tr-panel">
        {!confirm && <button className="btn ai-remove" onClick={() => setConfirm(true)}><Trash2 size={14} /> Remove task</button>}
        {confirm && (
          <div className="ai-confirm">
            <p>Remove {task.name} from this project? Existing runs and models stay in the project.</p>
            <label><input type="checkbox" checked={deleteFiles} onChange={(event) => setDeleteFiles(event.target.checked)} /> Also delete its folder from this computer</label>
            <div><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn danger" onClick={() => void tasks.remove(task.id, deleteFiles)}>Remove</button></div>
          </div>
        )}
      </section>
    </section>
  );
}
