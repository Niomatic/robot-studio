import { Activity, AlertTriangle, ArrowRight, Check, Info, Loader2, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STATUS_WORDS, runTime, shownStatus, type TrainingRun } from '@core/ai/training';
import { useApp } from '@/state/store';
import { RunChart } from './RunChart';
import { orderedCurves, share, withLive } from './trainingModel';
import { useRunView, type Training } from './useTraining';

/** One training run on one page (package AI4): where it stands, its curves, its recipe, the end of its log, the model it made. */
export function RunSheet({ run, training, onOpenModel }: { run: TrainingRun; training: Training; onOpenModel(id: string): void }) {
  const live = training.running.find((r) => r.id === run.id);
  const view = useRunView(run.id, !!live);
  const models = useApp((s) => s.project?.aiModels);
  const [confirm, setConfirm] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const now = withLive(view?.run ?? run, live);
  const status = shownStatus(now, !!live);
  const spec = training.trainers?.find((t) => t.id === run.trainer);
  const curves = orderedCurves(now.curves);
  const done = share(now);
  const model = now.model ? models?.find((m) => m.id === now.model) : undefined;
  const doing = live?.doing ?? view?.doing;
  // The log is read from its end: the newest lines stay in view as they come.
  const logBox = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight;
  }, [view?.log]);
  return (
    <section className="float ai-sheet">
      <header className="ai-head">
        <span className={`ai-tile large tr-tile ${status}`}>
          <Activity size={20} />
        </span>
        <div className="ai-head-text">
          <div className="tr-name">{now.name}</div>
          <div className="ai-origin">
            {spec?.name ?? now.trainer} · started {new Date(now.startedAt).toLocaleString()} · {status === 'running' ? 'running for' : 'took'} {runTime(now)}
            {now.machine && <span> · {now.machine}</span>}
          </div>
        </div>
        <span className={`tr-status ${status}`}>
          {status === 'running' ? <Loader2 size={13} className="spin" /> : status === 'finished' ? <Check size={13} /> : <AlertTriangle size={13} />}
          {STATUS_WORDS[status]}
        </span>
      </header>

      <div className="ai-body">
        {(status === 'running' || now.progress) && (
          <div className="tr-progress">
            <div className="tr-progress-text">
              <b>{status === 'running' ? (doing ?? 'Starting') : STATUS_WORDS[status]}</b>
              <span>{now.progress ? (now.progress.of ? `${now.progress.step} of ${now.progress.of}` : `step ${now.progress.step}`) : 'Waiting for its first report'}</span>
            </div>
            <div className={`tr-bar${done === null && status === 'running' ? ' unknown' : ''}`}>
              <i style={{ width: `${Math.round((done ?? (status === 'finished' ? 1 : 0)) * 100)}%` }} />
            </div>
            {live && (
              <button className="btn" onClick={() => void training.stop(run.id)} title="Ends its programs with everything they started; what it wrote so far stays in its folder">
                <Square size={13} /> Stop
              </button>
            )}
          </div>
        )}
        {now.message && (
          <p className={`ai-finding${status === 'failed' || status === 'interrupted' ? ' error' : status === 'finished' ? ' info' : ''}`}>
            {status === 'finished' ? <Info size={14} /> : <AlertTriangle size={14} />} {now.message}
          </p>
        )}
        {status === 'interrupted' && !now.message && (
          <p className="ai-finding error">
            <AlertTriangle size={14} /> Robot Studio closed while it ran, and no end was written beside its log. What it wrote so far is in its folder.
          </p>
        )}
        {now.model && (
          <button className="tr-made" disabled={!model} onClick={() => model && onOpenModel(model.id)}>
            <Check size={15} />
            <span>
              <b>It made the model {model?.name ?? now.model}</b>
              <small>{model ? 'In the AI place: try it here, play it on the robot, put it on a computer' : 'That model is no longer in the project'}</small>
            </span>
            {model && <ArrowRight size={15} />}
          </button>
        )}

        <section className="ai-block">
          <h3>What it reported</h3>
          {curves.length ? (
            <>
              <RunChart name={curves[0]![0]} curve={curves[0]![1]} height={220} />
              {curves.length > 1 && (
                <div className="tr-small">
                  {curves.slice(1).map(([name, curve]) => (
                    <RunChart key={name} name={name} curve={curve} height={104} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="ai-quiet">{status === 'running' ? 'Nothing yet: its curves appear here as its trainer reports them.' : 'Its trainer reported no numbers.'}</p>
          )}
        </section>

        <section className="ai-block">
          <h3>Recipe</h3>
          <dl className="tr-recipe">
            {Object.entries(now.recipe).map(([key, value]) => (
              <div key={key}>
                <dt>{spec?.fields.find((f) => f.key === key)?.label ?? key}</dt>
                <dd title={String(value)}>{String(value)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ai-block">
          <h3>
            The end of its log <span>ai/runs/{run.id}/log.txt</span>
          </h3>
          <pre ref={logBox} className="tr-log">{view?.log.length ? view.log.join('\n') : 'Nothing written yet.'}</pre>
        </section>

        {!live && (
          <div className="ai-file-actions">
            <button className="btn ai-remove" onClick={() => setConfirm(true)}>
              <Trash2 size={13} /> Remove this run
            </button>
          </div>
        )}
        {confirm && !live && (
          <div className="ai-confirm">
            <p>Take {now.name} out of the project? The model it made stays in the AI place.</p>
            <label>
              <input type="checkbox" checked={deleteFiles} onChange={(e) => setDeleteFiles(e.target.checked)} /> Also delete its folder — log and checkpoints — from this computer
            </label>
            <div>
              <button className="btn" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button className="btn danger" onClick={() => void training.remove(run.id, deleteFiles)}>
                Remove
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
