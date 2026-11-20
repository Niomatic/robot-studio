import { Plus } from 'lucide-react';
import { AI_TASK_INFO } from '@core/ai/models';
import type { AiModel } from '@core/ai/types';
import type { PartInstance } from '@core/types';
import { modelGroups, modelLine, worst, type ModelFinding } from './aiModel';
import { TaskTile } from './TaskIcon';

interface ModelListProps {
  models: AiModel[];
  parts: PartInstance[];
  findings: Map<string, ModelFinding[]>;
  selected: string | null;
  onPick(id: string): void;
  onAdd(): void;
}

/** The left of the AI place: the robot's models by what they are for, and the one way to add another. */
export function ModelList({ models, parts, findings, selected, onPick, onAdd }: ModelListProps) {
  return (
    <aside className="float ai-side">
      <header className="ai-side-head">
        <div className="section-title">
          AI models <span className="right">{models.length || ''}</span>
        </div>
        <p>The robot's trained brain. Models are made and managed here; code only uses them.</p>
        <button className="btn primary block" onClick={onAdd}>
          <Plus size={14} /> Add a model
        </button>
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
      </div>
    </aside>
  );
}
