import { Boxes, ChartNoAxesCombined, ChevronRight, House, Plus } from 'lucide-react';
import { useId } from 'react';
import type { AiModel } from '@core/ai/types';
import { TaskIcon } from './TaskIcon';

export type AiSection = 'overview' | 'models' | 'training';

export function AiNavigation({ section, models, modelId, adding, expanded, running, onSection, onExpand, onModel, onAdd }: {
  section: AiSection;
  models: readonly AiModel[];
  modelId?: string;
  adding: boolean;
  expanded: boolean;
  running: number;
  onSection(section: AiSection): void;
  onExpand(): void;
  onModel(id: string): void;
  onAdd(): void;
}) {
  const modelTree = useId();
  return (
    <nav className="float ai-rail workspace-dock-scroll" aria-label="AI workspace">
      <button className="ai-nav-row" type="button" aria-current={section === 'overview' ? 'page' : undefined} onClick={() => onSection('overview')}>
        <House size={16} aria-hidden /> Overview
      </button>
      <div className="ai-nav-model-group" data-active={section === 'models'}>
        <button className="ai-nav-row" type="button" aria-current={section === 'models' && !modelId && !adding ? 'page' : undefined} onClick={() => onSection('models')}>
          <Boxes size={16} aria-hidden /> Models {models.length > 0 && <span className="ai-nav-count" aria-hidden>{models.length}</span>}
        </button>
        <button className="ai-nav-fold" type="button" aria-controls={modelTree} aria-expanded={expanded}
          aria-label={expanded ? 'Collapse Models' : 'Expand Models'} onClick={onExpand}>
          <ChevronRight size={15} aria-hidden />
        </button>
      </div>
      <ul className="ai-nav-models" id={modelTree} hidden={!expanded} aria-label="Project models">
        <li>
          <button type="button" className="ai-nav-row ai-nav-child" aria-current={adding ? 'page' : undefined} onClick={onAdd}>
            <Plus size={14} aria-hidden /> Add model
          </button>
        </li>
        {models.map((model) => (
          <li key={model.id}>
            <button type="button" className={`ai-nav-row ai-nav-child task-${model.task}`} title={model.name}
              aria-current={model.id === modelId ? 'page' : undefined} onClick={() => onModel(model.id)}>
              <span className="ai-nav-task" aria-hidden="true"><TaskIcon task={model.task} size={14} /></span>
              <span className="ai-nav-name">{model.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="ai-nav-row" type="button" aria-current={section === 'training' ? 'page' : undefined} onClick={() => onSection('training')}>
        <ChartNoAxesCombined size={16} aria-hidden /> Training
        {running > 0 && <span className="ai-live-pill">{running} running</span>}
      </button>
    </nav>
  );
}
