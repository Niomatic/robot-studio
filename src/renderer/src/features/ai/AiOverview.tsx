import { ArrowRight, Cpu } from 'lucide-react';
import type { AiTask } from '@core/ai/types';
import { CapabilityCards } from './add/CapabilityCards';
import { OverviewRoutePreview } from './overview/OverviewRoutePreview';
import './overview/overview.css';

export function AiOverview({ onCapability, onImport, onTraining, onModels }: {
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

      <section className="ai-overview-capabilities" aria-labelledby="ai-capabilities-title">
        <h2 id="ai-capabilities-title">Add model</h2>
        <CapabilityCards animated onChoose={onCapability} onImport={onImport} />
        <button className="ai-overview-text-link" type="button" onClick={onTraining}>Explore training <ArrowRight size={14} aria-hidden /></button>
      </section>

      <OverviewRoutePreview onModels={onModels} />
    </div>
  );
}
