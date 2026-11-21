import { AlertTriangle, ArrowLeft, Box, Check, Circle, Loader2, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { runFolder, runTime, shownStatus, STATUS_WORDS, type TrainingRun } from '@core/ai/training';
import { useApp } from '@/state/store';
import { RunChart } from './RunChart';
import { orderedCurves, share, withLive } from './trainingModel';
import { useRunView, type Training } from './useTraining';

export function RunSheet({ run, training, onOpenModel, onBack }: { run: TrainingRun; training: Training; onOpenModel(id: string): void; onBack?(): void }) {
  const live = training.running.find((item) => item.id === run.id);
  const view = useRunView(run.id, !!live);
  const modelList = useApp((s) => s.project?.aiModels);
  const tasks = useApp((s) => s.project?.aiTasks);
  const [confirm, setConfirm] = useState(false);
  const [deleteFiles, setDeleteFiles] = useState(false);
  const [stopping, setStopping] = useState(false);
  const recorded = run.status === 'running' && view?.run.status !== 'running' ? view?.run ?? run : run;
  const now = withLive(recorded, live);
  const status = shownStatus(now, !!live || !!view?.live);
  const trainer = training.trainers?.find((item) => item.id === now.trainer);
  const curves = orderedCurves(now.curves);
  const done = status === 'finished' ? 1 : share(now);
  const model = now.model && modelList?.find((item) => item.id === now.model);
  const doing = status === 'running' ? live?.doing ?? view?.doing ?? 'Starting' : STATUS_WORDS[status];
  const logBox = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (logBox.current) logBox.current.scrollTop = logBox.current.scrollHeight;
  }, [view?.log]);

  return (
    <section className="tr-surface" aria-label="Training run">
      {onBack && <button className="btn tr-back" onClick={onBack}><ArrowLeft size={14} /> Training</button>}
      <header className="tr-flow-head">
        <h1>{now.name}</h1>
        <p>{trainer?.name ?? now.trainer} · {new Date(now.startedAt).toLocaleString()} · {runTime(now)}{now.machine ? ' · ' + now.machine : ''}</p>
      </header>
      <div className="tr-layout">
        <section className="tr-panel">
          <div className="tr-panel-head">
            <h2>Progress</h2>
            <span className={'tr-status ' + status} role="status">
              {status === 'running' ? <Loader2 className="spin" size={13} /> : status === 'finished' ? <Check size={13} /> : status === 'stopped' ? <Circle size={12} /> : <AlertTriangle size={13} />}
              {doing}
            </span>
          </div>
          {(status === 'running' || now.progress || status === 'finished') && (
            <div className="tr-run-progress">
              <div className={'tr-bar' + (done === null && status === 'running' ? ' unknown' : '')} role="progressbar" aria-label="Training progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done === null ? undefined : Math.round(done * 100)}>
                <i style={{ width: Math.round((done ?? 0) * 100) + '%' }} />
              </div>
              {(now.progress || status === 'running') && <small>{now.progress ? (now.progress.of ? now.progress.step + ' of ' + now.progress.of : 'Step ' + now.progress.step) : 'Waiting for the first report'}</small>}
            </div>
          )}
          {now.message && <p className={'tr-alert' + (status === 'finished' ? ' info' : '')}><AlertTriangle size={15} />{now.message}</p>}
          {status === 'interrupted' && !now.message && <p className="tr-alert"><AlertTriangle size={15} /> Robot Studio closed during training. Its log and partial output are in the run folder.</p>}
          {curves.length ? (
            <>
              <RunChart name={curves[0]![0]} curve={curves[0]![1]} height={190} />
              {curves.length > 1 && <div className="tr-small">{curves.slice(1).map(([name, curve]) => <RunChart key={name} name={name} curve={curve} height={126} />)}</div>}
            </>
          ) : <p>{status === 'running' ? 'Metrics appear here when the trainer reports them.' : 'The trainer reported no metrics.'}</p>}
          <details className="tr-disclosure">
            <summary>Run log</summary>
            <pre ref={logBox} className="tr-log">{view?.log.length ? view.log.join('\n') : 'No log lines yet.'}</pre>
            <small>{runFolder(run.id)}/log.txt</small>
          </details>
        </section>
        <aside className="tr-panel">
          <h2>Output</h2>
          {model ? (
            <><p>{model.name} is available in this project.</p><button className="btn primary" onClick={() => onOpenModel(model.id)}><Box size={15} /> Open output model</button></>
          ) : <p>{now.model ? 'The output model has been removed from this project.' : status === 'finished' ? 'This run did not produce a model.' : status === 'running' ? 'An exported model appears here when the trainer produces it.' : 'No model was exported.'}</p>}
          {live && status === 'running' && <button className="btn" disabled={stopping} onClick={() => { setStopping(true); void training.stop(run.id).finally(() => setStopping(false)); }}><Square size={14} /> {stopping ? 'Stopping…' : 'Stop training'}</button>}
        </aside>
      </div>
      <section className="tr-panel">
        <details className="tr-disclosure">
          <summary>Run settings</summary>
          <dl className="tr-summary">
            {Object.entries(now.recipe).map(([key, value]) => {
              const field = trainer?.fields.find((field) => field.key === key);
              const label = field?.kind === 'task' ? tasks?.find((task) => task.id === value)?.name : field?.choices?.find((choice) => choice.value === value)?.label;
              return <div key={key}><dt>{field?.label ?? key}</dt><dd>{label ?? value}{field?.unit ? ' ' + field.unit : ''}</dd></div>;
            })}
          </dl>
        </details>
        {status !== 'running' && !confirm && <button className="btn ai-remove" onClick={() => setConfirm(true)}><Trash2 size={14} /> Remove run</button>}
        {status !== 'running' && confirm && (
          <div className="ai-confirm">
            <p>Remove {now.name} from this project? Its trained model stays in Models.</p>
            <label><input type="checkbox" checked={deleteFiles} onChange={(event) => setDeleteFiles(event.target.checked)} /> Also delete its logs and checkpoints</label>
            <div><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn danger" onClick={() => void training.remove(run.id, deleteFiles)}>Remove</button></div>
          </div>
        )}
      </section>
    </section>
  );
}
