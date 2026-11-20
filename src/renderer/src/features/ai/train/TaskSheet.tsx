import { AlertTriangle, Check, FileCode2, FolderOpen, ListChecks, Play, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FRESHNESS_WORDS, taskFolder, type LearningTask } from '@core/ai/tasks';
import { trainerSpecs } from '@core/ai/training';
import { useApp } from '@/state/store';
import type { Tasks } from './useTasks';

/**
 * One learning task on one page (package AI5): what it teaches and for which trainer, its options, the robot it was
 * written from (as the design is now, or not), its files — each to read here — and the way to train it.
 */
export function TaskSheet({ task, tasks, onTrain }: { task: LearningTask; tasks: Tasks; onTrain(task: LearningTask): void }) {
  const desktop = useApp((s) => !!s.info?.desktop);
  const runs = useApp((s) => s.project?.aiRuns);
  const standing = tasks.standing.get(task.id);
  const spec = trainerSpecs().find((t) => t.id === task.trainer);
  const kind = spec?.kinds?.find((k) => k.id === task.kind);
  const [open, setOpen] = useState<{ path: string; text: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const fresh = standing?.fresh ?? 'fresh';
  const trained = (runs ?? []).filter((r) => Object.values(r.recipe).includes(task.id));
  const show = async (path: string) => {
    if (open?.path === path) return setOpen(null);
    const text = await tasks.read(task.id, path);
    if (text !== null) setOpen({ path, text });
  };
  const again = async (force: boolean) => {
    setBusy(true);
    await tasks.regenerate(task.id, force);
    setBusy(false);
  };
  return (
    <section className="float ai-sheet">
      <header className="ai-head">
        <span className="ai-tile large tk-tile">
          <ListChecks size={20} />
        </span>
        <div className="ai-head-text">
          <div className="tr-name">{task.name}</div>
          <div className="ai-origin">
            {kind?.name ?? task.kind} · {spec?.name ?? task.trainer} · {task.trainerName} · written {new Date(task.madeFrom.at).toLocaleString()}
          </div>
        </div>
        <button className="btn primary" disabled={fresh === 'names' || !!standing?.missing.length} onClick={() => onTrain(task)} title={fresh === 'names' ? FRESHNESS_WORDS.names : 'Start a run of it: pick how many iterations and environments'}>
          <Play size={14} /> Train this task
        </button>
      </header>

      <div className="ai-body">
        {kind && <p className="ai-quiet tk-what">{kind.what}</p>}
        <div className={`tk-fresh ${fresh}`}>
          {fresh === 'fresh' ? <Check size={15} /> : <AlertTriangle size={15} />}
          <span>
            <b>{fresh === 'fresh' ? `Made from ${task.madeFrom.robot} as it is now` : fresh === 'robot' ? 'The design changed' : 'Its links or joints changed'}</b>
            <small>{FRESHNESS_WORDS[fresh]}</small>
          </span>
          {fresh !== 'fresh' && (
            <button className="btn" disabled={busy} onClick={() => void again(false)} title="The trainer writes it again from the robot as it is now; the files you changed are kept">
              <RefreshCw size={13} className={busy ? 'spin' : undefined} /> Write it again
            </button>
          )}
        </div>
        {task.note && <p className="ai-finding info">{task.note}</p>}
        {!!standing?.missing.length && (
          <p className="ai-finding error">
            <AlertTriangle size={14} /> Not on this computer: {standing.missing.join(', ')}. Write it again to make them.
          </p>
        )}

        <section className="ai-block">
          <h3>Options</h3>
          {Object.keys(task.options).length ? (
            <dl className="tr-recipe">
              {Object.entries(task.options).map(([key, value]) => {
                const field = kind?.fields.find((f) => f.key === key);
                const label = field?.choices?.find((c) => c.value === value)?.label ?? `${value}${field?.unit ? ` ${field.unit}` : ''}`;
                return (
                  <div key={key}>
                    <dt>{field?.label ?? key}</dt>
                    <dd title={label}>{label}</dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="ai-quiet">Its defaults: what the trainer derives from the robot's size.</p>
          )}
        </section>

        <section className="ai-block">
          <h3>
            Its files <span>{taskFolder(task.id)}/</span>
          </h3>
          <ul className="ai-files">
            {task.files.map((file) => {
              const edited = standing?.edited.includes(file.path);
              const gone = standing?.missing.includes(file.path);
              return (
                <li key={file.path} className={`tk-file${gone ? ' gone' : ''}${open?.path === file.path ? ' on' : ''}`} onClick={() => !gone && void show(file.path)}>
                  <FileCode2 size={14} />
                  <b>{file.path}</b>
                  {edited && !gone && <span className="ai-tag">{file.generated ? 'changed since written' : 'written by hand'}</span>}
                  {gone && <span className="ai-tag err">not on this computer</span>}
                </li>
              );
            })}
            <li className="tk-file robot">
              <FolderOpen size={14} />
              <b>robot/</b>
              <small>the robot's URDF and meshes, written by Robot Studio from the design — never edited</small>
            </li>
          </ul>
          {open && <pre className="tr-log tk-text">{open.text}</pre>}
          <div className="ai-file-actions">
            {fresh === 'fresh' && (
              <button className="btn sm" disabled={busy} onClick={() => void again(false)} title="The trainer writes it again; the files you changed are kept">
                <RefreshCw size={13} className={busy ? 'spin' : undefined} /> Write it again
              </button>
            )}
            {desktop && (
              <button className="btn sm" onClick={() => tasks.reveal(task.id)}>
                <FolderOpen size={13} /> Show the folder
              </button>
            )}
            <button className="btn ai-remove" onClick={() => setConfirm(true)}>
              <Trash2 size={13} /> Remove this task
            </button>
          </div>
          {confirm && (
            <div className="ai-confirm">
              <p>Take {task.name} out of the project? The runs trained on it and the models they made stay.</p>
              <label>
                <input type="checkbox" checked={deleteFiles} onChange={(e) => setDeleteFiles(e.target.checked)} /> Also delete its folder from this computer
              </label>
              <div>
                <button className="btn" onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button className="btn danger" onClick={() => void tasks.remove(task.id, deleteFiles)}>
                  Remove
                </button>
              </div>
            </div>
          )}
        </section>

        {trained.length > 0 && (
          <section className="ai-block">
            <h3>Trained on it</h3>
            <p className="ai-quiet">{trained.map((r) => `${r.name} (${r.status})`).join(' · ')}</p>
          </section>
        )}
      </div>
    </section>
  );
}
