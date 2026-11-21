import { ArrowRight } from 'lucide-react';
import type { AiTask } from '@core/ai/types';
import type { RuntimeState } from '@core/ai/trial';
import type { Project } from '@core/types';
import { CapabilityCards } from './add/CapabilityCards';
import { OverviewDeployment } from './overview/OverviewDeployment';
import { OverviewHeroArt } from './overview/OverviewHeroArt';
import type { OverviewRouteId } from './overview/overviewRoutes';
import './overview/overview.css';

export function AiOverview({ project, runtimes, onCapability, onExample, onImport, onTraining, onDeployment }: {
  project: Project;
  runtimes: RuntimeState[] | null;
  onCapability(task: AiTask): void;
  onExample(): void;
  onImport(): void;
  onTraining(): void;
  onDeployment(route: OverviewRouteId): void;
}) {
  return (
    <div className="ai-overview">
      <section className="ai-panel ai-overview-hero" aria-labelledby="ai-overview-title">
        <div>
          <h1 id="ai-overview-title">Give your robot a new AI capability</h1>
          <p>Use AI models to recognise what the robot sees or hears, guide its movement, or work with language.</p>
        </div>
        <OverviewHeroArt />
      </section>

      <section className="ai-panel ai-overview-capabilities" aria-labelledby="ai-capabilities-title">
        <header>
          <h2 id="ai-capabilities-title">Add model</h2>
          <p>Choose what the robot should do, or import a model you already have.</p>
        </header>
        <CapabilityCards onChoose={onCapability} onImport={onImport} />
        <button className="ai-overview-text-link" type="button" onClick={onTraining}>Explore training <ArrowRight size={14} aria-hidden /></button>
      </section>

      <OverviewDeployment project={project} runtimes={runtimes} onExample={onExample} onDeployment={onDeployment} />
    </div>
  );
}
