import { Camera, Mic, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import type { RuntimeState } from '@core/ai/trial';
import type { Project } from '@core/types';
import { OverviewFlow, type OverviewInput } from './OverviewFlow';
import { OverviewTargetInspector, OverviewTargets } from './OverviewTargets';
import type { OverviewRouteId } from './overviewRoutes';

export function OverviewDeployment({ project, runtimes, onExample, onDeployment }: {
  project: Project;
  runtimes: RuntimeState[] | null;
  onExample(): void;
  onDeployment(route: OverviewRouteId): void;
}) {
  const [route, setRoute] = useState<OverviewRouteId>('computer');
  const [input, setInput] = useState<OverviewInput>('vision');
  const [playing, setPlaying] = useState(false);

  return (
    <section className="ai-overview-deployment" aria-labelledby="ai-overview-deployment-title">
      <div className="ai-panel ai-overview-deployment-main">
        <header className="ai-overview-deployment-head">
          <h2 id="ai-overview-deployment-title">Deployment and testing</h2>
          <button className="btn" type="button" onClick={onExample}><Play size={15} aria-hidden /> Try an offline example</button>
        </header>
        <OverviewTargets route={route} onRoute={setRoute} />
        <section className="ai-overview-diagram" aria-labelledby="ai-overview-flow-label">
          <header className="ai-overview-diagram-head">
            <h3 id="ai-overview-flow-label">Example robot data flow</h3>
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
      </div>
      <OverviewTargetInspector route={route} project={project} runtimes={runtimes} onAction={onDeployment} />
    </section>
  );
}
