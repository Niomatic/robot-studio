import { Activity, Plus } from 'lucide-react';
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
}

/** The left of the AI place: the robot's models by what they are for, and the one way to add another. */
export function ModelList({ models, parts, findings, selected, onPick, onAdd, runs, live, trainerName, selectedRun, onPickRun, onTrain }: ModelListProps) {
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
