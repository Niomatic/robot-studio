import { ArrowRight, Boxes, Play, Plus } from 'lucide-react';
import { AI_TASK_INFO } from '@core/ai/models';
import type { AiModel } from '@core/ai/types';
import type { PartInstance } from '@core/types';
import { modelGroups, modelLine, worst, type ModelFinding } from './aiModel';
import { TaskTile } from './TaskIcon';

interface ModelListProps {
  models: AiModel[];
  parts: PartInstance[];
  findings: Map<string, ModelFinding[]>;
  choosingDeployment: boolean;
  onPick(id: string): void;
  onAdd(): void;
  onExample(): void;
}

export function ModelList({ models, parts, findings, choosingDeployment, onPick, onAdd, onExample }: ModelListProps) {
  return (
    <section className="ai-model-library">
      <header className="ai-page-heading">
        <div><h1>Models in this project</h1><p>{choosingDeployment ? 'Choose a model to configure its deployment.' : 'Test a model, choose a controller, or inspect its files.'}</p></div>
        <button className="btn primary" onClick={onAdd}><Plus size={15} aria-hidden /> Add a model</button>
      </header>
      {models.length ? modelGroups(models).map((group) => (
        <section className="ai-panel ai-library-group" key={group.task} aria-label={AI_TASK_INFO[group.task].plural}>
          <h2>{AI_TASK_INFO[group.task].plural}</h2>
          {group.models.map((model) => {
            const notes = findings.get(model.id);
            const state = worst(notes);
            return (
              <button key={model.id} className="ai-row" onClick={() => onPick(model.id)}>
                <TaskTile task={model.task} />
                <span className="ai-row-text"><b>{model.name}</b><small>{modelLine(model, parts.find((part) => part.id === model.runsOn))}</small></span>
                {state && <span className={'ai-dot ' + state} title={notes?.[0]?.message} aria-label={notes?.[0]?.message} />}
                <ArrowRight size={15} aria-hidden />
              </button>
            );
          })}
        </section>
      )) : <div className="ai-panel ai-model-library-empty">
        <span className="ai-tile large task-vision"><Boxes size={20} aria-hidden /></span>
        <h2>No models added</h2>
        <p>Try the included example to see how a model works before adding your own.</p>
        <button className="btn" onClick={onExample}><Play size={14} aria-hidden /> Try the offline example</button>
      </div>}
    </section>
  );
}
