import { Activity, ArrowRight, Bot, ChevronRight, ListChecks, Plus, Terminal } from 'lucide-react';
import { FRESHNESS_WORDS } from '@core/ai/tasks';
import { SCRIPT_TRAINER, shownStatus, STATUS_WORDS } from '@core/ai/training';
import type { Tasks } from './useTasks';
import type { Training } from './useTraining';

export type TrainingStart = { trainer: string; task?: string; name?: string };
export const ISAAC_TRAINER = 'isaac-lab';

export function TrainingPage({ training, tasks, onStart, onTask, onRun, onCreateTask }: { training: Training; tasks: Tasks; onStart(initial?: TrainingStart): void; onTask(id: string): void; onRun(id: string): void; onCreateTask(): void }) {
  const isaac = training.trainers?.find((trainer) => trainer.id === ISAAC_TRAINER);
  const taskCount = tasks.tasks.filter((task) => task.trainer === ISAAC_TRAINER).length;
  const extra = (training.trainers ?? []).filter((trainer) => trainer.id !== SCRIPT_TRAINER.id && trainer.id !== ISAAC_TRAINER);
  const liveById = new Map(training.running.map((run) => [run.id, run]));
  const canGenerate = training.trainers?.some((trainer) => trainer.kinds?.length);
  return (
    <section className="tr-surface" aria-label="Training">
      <header className="tr-flow-head">
        <h1>Training</h1>
        <p>Choose how to produce a model, review its settings, and follow the run.</p>
      </header>
      <div className="tr-paths">
        <section className="tr-panel">
          <span className="tr-route-icon motion"><Bot size={20} /></span>
          <h2>Train a movement policy</h2>
          <p>Prepare a task from this robot and train it in Isaac Lab.</p>
          <div className="tr-badges">
            <span className="ai-tag">{training.trainers === null ? 'Checking trainer' : isaac?.ready ? 'Isaac Lab' : 'Isaac Lab setup needed'}</span>
            <span className="ai-tag">{taskCount ? taskCount + (taskCount === 1 ? ' task available' : ' tasks available') : 'Task required'}</span>
          </div>
          <button className="btn primary" onClick={() => onStart({ trainer: ISAAC_TRAINER })}>Choose a robot task <ArrowRight size={14} /></button>
        </section>
        <section className="tr-panel">
          <span className="tr-route-icon"><Terminal size={20} /></span>
          <h2>Run a training script</h2>
          <p>Use an existing training folder and command.</p>
          <div className="tr-badges"><span className="ai-tag">Local command</span><span className="ai-tag">Project Python environment</span></div>
          <button className="btn" onClick={() => onStart({ trainer: SCRIPT_TRAINER.id })}>Configure script <ArrowRight size={14} /></button>
        </section>
        {extra.map((trainer) => (
          <section className="tr-panel" key={trainer.id}>
            <span className="tr-route-icon"><Activity size={20} /></span>
            <h2>{trainer.name}</h2>
            <p>{trainer.what}</p>
            <span className="ai-tag">{trainer.ready ? 'Ready on this computer' : 'Setup needed'}</span>
            <button className="btn" onClick={() => onStart({ trainer: trainer.id })}>Configure trainer <ArrowRight size={14} /></button>
          </section>
        ))}
      </div>

      <section className="tr-panel">
        <div className="tr-panel-head"><h2>Training runs</h2></div>
        {training.runs.length ? (
          <div className="tr-rows">
            {[...training.runs].reverse().map((run) => {
              const live = liveById.get(run.id);
              const status = shownStatus(run, !!live);
              const trainer = training.trainers?.find((trainer) => trainer.id === run.trainer);
              const progress = live?.progress ?? run.progress;
              const subtitle = [trainer?.name ?? run.trainer, progress ? (progress.of ? progress.step + ' of ' + progress.of : 'Step ' + progress.step) : 'Local run'].join(' · ');
              return (
                <button className="tr-row" key={run.id} onClick={() => onRun(run.id)}>
                  <Activity size={16} />
                  <span><b>{run.name}</b><small>{subtitle}</small></span>
                  <span className={'tr-status ' + status}>{STATUS_WORDS[status]}</span>
                  <ChevronRight size={15} />
                </button>
              );
            })}
          </div>
        ) : <p>Progress, logs and exported models appear here when you start a run.</p>}
      </section>

      <section className="tr-panel">
        <div className="tr-panel-head"><h2>Learning tasks</h2>{canGenerate && <button className="btn" onClick={onCreateTask}><Plus size={14} /> New task</button>}</div>
        {tasks.tasks.length ? (
          <div className="tr-rows">
            {tasks.tasks.map((task) => {
              const standing = tasks.standing.get(task.id);
              const needsRepair = standing?.fresh === 'names' || !!standing?.missing.length;
              return (
                <button className="tr-row" key={task.id} onClick={() => onTask(task.id)}>
                  <ListChecks size={16} />
                  <span><b>{task.name}</b><small>{task.trainerName}</small></span>
                  {needsRepair && <span className="ai-tag err" title={standing?.fresh === 'names' ? FRESHNESS_WORDS.names : 'Task files are missing'}>Needs repair</span>}
                  <ChevronRight size={15} />
                </button>
              );
            })}
          </div>
        ) : <p>Tasks generated from this robot are listed here.</p>}
      </section>
    </section>
  );
}
