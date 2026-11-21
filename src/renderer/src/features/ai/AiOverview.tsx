import { BrainCircuit, Camera, ChartNoAxesCombined, File, Mic, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import type { AiTask } from '@core/ai/types';
import type { RuntimeState } from '@core/ai/trial';
import type { Project } from '@core/types';
import { CapabilityCards } from './add/CapabilityCards';
import { OverviewFlow } from './overview/OverviewFlow';
import { OverviewTargetInspector, OverviewTargets } from './overview/OverviewTargets';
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
  const [route, setRoute] = useState<OverviewRouteId>('computer');
  const [input, setInput] = useState<'vision' | 'voice'>('vision');
  const [playing, setPlaying] = useState(false);

  return (
    <div className="ai-overview">
      <div className="ai-overview-layout">
        <section className="ai-panel ai-overview-welcome" aria-labelledby="ai-overview-title">
          <header className="ai-overview-welcome-head">
            <span className="ai-overview-mark"><BrainCircuit size={22} aria-hidden /></span>
            <div>
              <h1 id="ai-overview-title">Give your robot a new AI capability</h1>
              <p>Choose an AI model, test it, then deploy and monitor it where you want it to run.</p>
            </div>
            <button className="btn primary" type="button" onClick={onExample}><Play size={15} aria-hidden /> Try an offline example</button>
          </header>
          <OverviewTargets route={route} onRoute={setRoute} />
          <section className="ai-overview-diagram" aria-labelledby="ai-overview-flow-label">
            <header className="ai-overview-diagram-head">
              <h2 id="ai-overview-flow-label">Example robot data flow</h2>
              <div className="ai-overview-diagram-tools">
                <div className="ai-overview-inputs" role="group" aria-label="Example input">
                  <button type="button" aria-label="Vision input" aria-pressed={input === 'vision'} onClick={() => setInput('vision')}>
                    <Camera size={14} aria-hidden /> Vision
                  </button>
                  <button type="button" aria-label="Voice input" aria-pressed={input === 'voice'} onClick={() => setInput('voice')}>
                    <Mic size={14} aria-hidden /> Voice
                  </button>
                </div>
                <button type="button" className="btn" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
                  {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />} {playing ? 'Pause flow' : 'Play flow'}
                </button>
              </div>
            </header>
            <OverviewFlow input={input} route={route} playing={playing} />
          </section>
        </section>
        <OverviewTargetInspector route={route} project={project} runtimes={runtimes} onAction={onDeployment} />
        <section className="ai-panel ai-overview-capabilities" aria-labelledby="ai-capabilities-title">
          <h2 id="ai-capabilities-title">What should the robot do?</h2>
          <CapabilityCards onChoose={onCapability} />
          <div className="ai-overview-links">
            <button className="btn" type="button" onClick={onImport}><File size={15} aria-hidden /> Import files</button>
            <button className="btn" type="button" onClick={onTraining}><ChartNoAxesCombined size={15} aria-hidden /> Explore training</button>
          </div>
        </section>
      </div>
    </div>
  );
}
