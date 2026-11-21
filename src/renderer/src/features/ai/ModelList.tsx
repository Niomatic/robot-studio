import { Activity, AlertTriangle, ListChecks, Plus } from 'lucide-react';
import type { LearningTask } from '@core/ai/tasks';
import { shownStatus, type TrainingRun } from '@core/ai/training';
import { AI_TASK_INFO } from '@core/ai/models';
import type { AiModel } from '@core/ai/types';
import type { PartInstance } from '@core/types';
import { modelGroups, modelLine, worst, type ModelFinding } from './aiModel';
import { TaskTile } from './TaskIcon';
import { runLine } from './train/trainingModel';

interface ModelListProps {
  models: AiModel[];
  parts: PartInstance[];
  findings: Map<string, ModelFinding[]>;
  selected: string | null;
  onPick(id: string): void;
  onAdd(): void;
  /** The training runs, newest first, with the ids that run now and the names of their trainers. */
  runs: TrainingRun[];
  live: Set<string>;
  trainerName(id: string): string;
  selectedRun: string | null;
  onPickRun(id: string): void;
  onTrain(): void;
  /** The learning tasks (package AI5), those that need writing again, and whether a trainer of this computer writes any. */
  tasks: LearningTask[];
  staleTasks: Set<string>;
  canWriteTasks: boolean;
  selectedTask: string | null;
  onPickTask(id: string): void;
  onNewTask(): void;
}

/** The left of the AI place: the robot's models by what they are for, and the one way to add another. */
export function ModelList({ models, parts, findings, selected, onPick, onAdd, runs, live, trainerName, selectedRun, onPickRun, onTrain, tasks, staleTasks, canWriteTasks, selectedTask, onPickTask, onNewTask }: ModelListProps) {
  return (
    <aside className="float ai-side">
      <header className="ai-side-head">
        <div className="section-title">
          AI models <span className="right">{models.length || ''}</span>
        </div>
        <p>The robot's trained brain. Models are made and managed here; code only uses them.</p>
        <div className="ai-side-actions">
          <button className="btn primary" onClick={onAdd}>
            <Plus size={14} /> Add a model
          </button>
          <button className="btn" onClick={onTrain} title="Train a model with a trainer of this computer: Isaac Lab, a training script">
            <Activity size={14} /> Train
          </button>
        </div>
      </header>
      <div className="ai-side-list">
        {modelGroups(models).map((group) => (
          <section key={group.task}>
            <div className="ai-group" title={AI_TASK_INFO[group.task].what}>
              {AI_TASK_INFO[group.task].plural} <span>{group.models.length}</span>
            </div>
            {group.models.map((model) => {
              const state = worst(findings.get(model.id));
              return (
                <button key={model.id} className={`ai-row${model.id === selected ? ' on' : ''}`} onClick={() => onPick(model.id)}>
                  <TaskTile task={model.task} />
                  <span className="ai-row-text">
                    <b>{model.name}</b>
                    <small>{modelLine(model, parts.find((p) => p.id === model.runsOn))}</small>
                  </span>
                  {state && <span className={`ai-dot ${state}`} title={findings.get(model.id)![0]!.message} />}
                </button>
              );
            })}
          </section>
        ))}
        {(tasks.length > 0 || canWriteTasks) && (
          <section>
            <div className="ai-group" title="What a policy is trained on, written by a trainer from the robot as it is designed">
              Learning tasks <span>{tasks.length || ''}</span>
              <button className="icon-btn sm tk-new" title="Write a new learning task from the robot" aria-label="New learning task" onClick={onNewTask}>
                <Plus size={13} />
              </button>
            </div>
            {tasks.map((task) => (
              <button key={task.id} className={`ai-row${task.id === selectedTask ? ' on' : ''}`} onClick={() => onPickTask(task.id)}>
                <span className="ai-tile tk-tile">
                  <ListChecks size={15} />
                </span>
                <span className="ai-row-text">
                  <b>{task.name}</b>
                  <small>
                    {trainerName(task.trainer)} · {task.trainerName}
                  </small>
                </span>
                {staleTasks.has(task.id) && <AlertTriangle size={13} className="tk-stale" aria-label="Its links, joints or actuator models changed. Write the task again." />}
              </button>
            ))}
          </section>
        )}
        {runs.length > 0 && (
          <section>
            <div className="ai-group" title="Trainings run from here: each made by a trainer's programs, followed as they ran">
              Training runs <span>{runs.length}</span>
            </div>
            {runs.map((run) => {
              const status = shownStatus(run, live.has(run.id));
              return (
                <button key={run.id} className={`ai-row${run.id === selectedRun ? ' on' : ''}`} onClick={() => onPickRun(run.id)}>
                  <span className={`ai-tile tr-tile ${status}`}>
                    <Activity size={15} />
                  </span>
                  <span className="ai-row-text">
                    <b>{run.name}</b>
                    <small>{runLine(run, live.has(run.id), trainerName(run.trainer))}</small>
                  </span>
                </button>
              );
            })}
          </section>
        )}
      </div>
    </aside>
  );
}
