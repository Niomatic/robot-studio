import { ChartNoAxesCombined, File, Link2, Play, Search } from 'lucide-react';
import type { AiTask } from '@core/ai/types';
import { CapabilityCards } from './add/CapabilityCards';

const route = [
  { Icon: Search, title: 'Find a model', detail: 'Explore or bring your own' },
  { Icon: Play, title: 'Try it here', detail: 'See what goes in and out' },
  { Icon: Link2, title: 'Connect it to the robot', detail: 'Choose a controller later' },
];

export function AiOverview({ onCapability, onExample, onImport, onTraining }: {
  onCapability(task: AiTask): void;
  onExample(): void;
  onImport(): void;
  onTraining(): void;
}) {
  return (
    <div className="ai-overview">
      <section className="ai-welcome">
        <div className="ai-welcome-text">
          <h1>Give your robot a new capability</h1>
          <p>Choose what the robot should do, try a model on this computer, and connect it when you’re ready.</p>
          <button className="btn primary" onClick={onExample}><Play size={15} aria-hidden /> Try an offline example</button>
        </div>
        <ol className="ai-journey" aria-label="How to get started">
          {route.map(({ Icon, title, detail }) => <li key={title}><Icon size={17} aria-hidden /><b>{title}</b><small>{detail}</small></li>)}
        </ol>
      </section>
      <section className="ai-capabilities" aria-labelledby="ai-capabilities-title">
        <h2 id="ai-capabilities-title">What should the robot do?</h2>
        <CapabilityCards onChoose={onCapability} />
      </section>
      <div className="ai-overview-links">
        <div className="ai-handoff">
          <File size={19} aria-hidden />
          <span><b>Already have model files?</b><small>Add them to this project.</small></span>
          <button className="btn" onClick={onImport}>Import files</button>
        </div>
        <div className="ai-handoff">
          <ChartNoAxesCombined size={19} aria-hidden />
          <span><b>Want to train a model?</b><small>Start from your robot or a script.</small></span>
          <button className="btn" onClick={onTraining}>Explore training</button>
        </div>
      </div>
    </div>
  );
}
