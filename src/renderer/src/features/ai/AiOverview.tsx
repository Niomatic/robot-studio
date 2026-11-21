import { ArrowRight, Cpu } from 'lucide-react';
import { AI_TASK_INFO } from '@core/ai/models';
import type { AiModel, AiTask } from '@core/ai/types';
import { CapabilityCards } from './add/CapabilityCards';
import { OverviewRoutePreview } from './overview/OverviewRoutePreview';
import { TaskTile } from './TaskIcon';
import './overview/overview.css';

const MODEL_PREVIEW_LIMIT = 4;

export function AiOverview({ models, onModel, onCapability, onImport, onTraining, onModels }: {
  models: readonly AiModel[];
  onModel(id: string): void;
  onCapability(task: AiTask): void;
  onImport(): void;
  onTraining(): void;
  onModels(): void;
}) {
  return (
    <div className="ai-overview">
      <header className="ai-overview-heading">
        <span className="ai-overview-heading-icon"><Cpu size={22} aria-hidden /></span>
        <div>
          <h1>AI Overview</h1>
          <p>Add vision, voice, motion or language to your robot.</p>
        </div>
      </header>

      {models.length > 0 && (
        <section className="ai-overview-models" aria-labelledby="ai-overview-models-title">
          <header>
            <h2 id="ai-overview-models-title">Models</h2>
            {models.length > MODEL_PREVIEW_LIMIT && <button className="ai-overview-text-link" type="button" onClick={onModels}>
              All models <ArrowRight size={14} aria-hidden />
            </button>}
          </header>
          <ul>
            {models.slice(0, MODEL_PREVIEW_LIMIT).map((model) => (
              <li key={model.id}>
                <button type="button" className="ai-overview-model" onClick={() => onModel(model.id)}>
                  <TaskTile task={model.task} />
                  <span className="ai-overview-model-text">
                    <strong title={model.name}>{model.name}</strong>
                    <small>{AI_TASK_INFO[model.task].label}</small>
                  </span>
                  <ArrowRight size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ai-overview-capabilities" aria-labelledby="ai-capabilities-title">
        <h2 id="ai-capabilities-title">Add model</h2>
        <CapabilityCards animated onChoose={onCapability} onImport={onImport} />
        <button className="ai-overview-text-link" type="button" onClick={onTraining}>Explore training <ArrowRight size={14} aria-hidden /></button>
      </section>

      <OverviewRoutePreview onModels={onModels} />
    </div>
  );
}
