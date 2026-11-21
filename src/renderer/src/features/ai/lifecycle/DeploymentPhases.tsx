import { Activity, ArrowRight, Boxes, Camera, ChartNoAxesCombined, CheckCircle2, CircleAlert, LoaderCircle, MapPin, Pause, Play, Plus, Square, Upload, Wifi, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { isLanAiDestination, type AiDestination } from '@core/ai/destinations';
import type { DeploymentState } from '@core/ai/deployment';
import { AI_FORMAT_INFO, AI_TASK_INFO } from '@core/ai/models';
import { durationText } from '@core/ai/trial';
import type { StatusLightSample } from '@core/ai/statusLight';
import type { AiModel } from '@core/ai/types';
import { destinationKinds } from './DestinationDialog';
import { Flowchart } from './Flowchart';
import { sampleImages, sampleNames, StatusLightSamples } from './StatusLightSamples';
import type { Deployment } from './useDeployment';
import { WalkthroughArt } from './WalkthroughArt';
import { WifiDeploymentConnection } from './WifiDeploymentConnection';

const STATUS = {
  idle: 'Not deployed',
  deploying: 'Deploying…',
  serving: 'Serving',
  stopped: 'Stopped',
  unreachable: 'Unreachable',
} satisfies Record<DeploymentState['status'], string>;

function When({ at, sample }: { at: string; sample?: boolean }) {
  const time = new Date(at);
  const label = sample ? time.toLocaleTimeString(undefined, { timeStyle: 'medium' })
    : time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return <time dateTime={at} title={time.toLocaleString()}>{label}</time>;
}

export function PhaseHeading({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <header className="lc-phase-heading">
      <span><Icon size={18} aria-hidden /></span>
      <div><h2>{title}</h2>{children && <p>{children}</p>}</div>
    </header>
  );
}

export function Facts({ items }: { items: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="lc-facts">
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function DeploymentStatus({ destination, deployment, ready }: {
  destination: AiDestination;
  deployment: Deployment;
  ready: boolean;
}) {
  const { state, busy, connected } = deployment;
  const serving = state?.status === 'serving';
  const release = state?.release;
  const status = !connected ? 'Disconnected' : busy === 'deploy' ? STATUS.deploying :
    state ? STATUS[state.status] : !ready ? 'Planned' : 'Checking…';
  return (
    <aside className="ai-panel lc-deployment-status" aria-label="Deployment status">
      <header><h2>Deployment status</h2><span role="status" className={`ai-status${serving ? ' ok' : ''}`}>{status}</span></header>
      <Facts items={[
        ['Destination', destination.name],
        [serving ? 'Active version' : 'Last deployed version', release?.version ?? '—'],
        ['Deployed at', release ? <When at={release.deployedAt} /> : '—'],
        ['Last verified', release ? <When at={release.verifiedAt} /> : '—'],
        ['Runtime', release?.runtime ?? destination.runtime ?? '—'],
        ...(serving && state.endpoint ? [['Robot API', state.endpoint] as const] : []),
      ]} />
      {release && <details className="ai-detail-group"><summary>Artifact checksum</summary><code>{release.sha256}</code></details>}
    </aside>
  );
}

const artFor = (kind: AiDestination['kind']) => kind === 'board' ? 'onboard' : kind === 'workstation' ? 'lan' : 'cloud';

const destinationPresets = [
  { kind: 'board', title: 'Onboard board' },
  { kind: 'other', title: 'Cloud host' },
  { kind: 'api', title: 'Online API' },
] as const;

function RuntimeFlow({ model, destination, example }: { model: AiModel; destination: AiDestination; example: boolean }) {
  const [playing, setPlaying] = useState(false);
  return (
    <section className="lc-runtime-flow" aria-label="Runtime data flow">
      <header className="lc-head">
        <h3>Runtime data flow</h3>
        <button type="button" className="btn" aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? 'Pause flow' : 'Show data flow'}
        </button>
      </header>
      <Flowchart label="Runtime data flow" mode="route" playing={playing} active="runtime" nodes={[
        { id: 'input', title: example ? 'Status light image' : `${AI_TASK_INFO[model.task].label} input`,
          tag: 'Input', link: destination.transport ?? (destination.access === 'local' ? 'Local process' : 'Input'), tone: 'blue',
          art: example ? <WalkthroughArt kind="capture" /> : <Camera size={24} /> },
        { id: 'runtime', title: destination.name, subtitle: destination.runtime ?? destinationKinds[destination.kind], tag: 'Inference',
          link: 'Result', tone: 'violet', art: <WalkthroughArt kind={artFor(destination.kind)} /> },
        { id: 'result', title: example ? 'Light colour' : 'Model output', tag: 'Output', tone: 'green',
          art: example ? <WalkthroughArt kind="deliver" /> : <ChartNoAxesCombined size={24} /> },
      ]} />
    </section>
  );
}

export function DestinationPhase({ model, destinations, destination, example, blocked, disabled, onSelect, onAdd, onContinue }: {
  model: AiModel;
  destinations: readonly AiDestination[];
  destination: AiDestination;
  example: boolean;
  blocked?: string;
  disabled: boolean;
  onSelect(id: string): void;
  onAdd(kind: AiDestination['kind'], access?: AiDestination['access']): void;
  onContinue(): void;
}) {
  return (
    <>
      <PhaseHeading icon={MapPin} title="Choose where inference runs">Check the destination and how the model receives its input.</PhaseHeading>
      <div className="lc-head">
        <h3>Destinations</h3>
        <div className="lc-actions">
          {example && <button type="button" className="btn" disabled={disabled} onClick={() => onAdd('workstation', 'lan')}>
            <Wifi size={15} aria-hidden /> Add Wi-Fi server
          </button>}
          <button type="button" className="btn" disabled={disabled} onClick={() => onAdd('workstation')}><Plus size={15} /> Add destination</button>
        </div>
      </div>
      <div className="lc-targets" role="group" aria-label="Deployment destinations">
        {destinations.map((target) => (
          <button key={target.id} className="lc-target" type="button" aria-pressed={destination.id === target.id} disabled={disabled} onClick={() => onSelect(target.id)}>
            <span aria-hidden="true"><WalkthroughArt kind={artFor(target.kind)} /></span>
            <strong>{target.name}</strong>
            <small>{target.access === 'lan' ? 'Wi-Fi / LAN server' : target.access === 'local' ? 'Local runtime' : destinationKinds[target.kind]}</small>
          </button>
        ))}
        {destinationPresets.filter(({ kind }) => !destinations.some((target) => target.kind === kind)).map(({ kind, title }) => (
          <button key={kind} className="lc-target preset" type="button" disabled={disabled} onClick={() => onAdd(kind)}>
            <span aria-hidden="true"><WalkthroughArt kind={artFor(kind)} /></span>
            <strong>{title}</strong>
            <small><Plus size={12} aria-hidden /> Define a destination</small>
          </button>
        ))}
      </div>
      <RuntimeFlow model={model} destination={destination} example={example} />
      <details className="ai-detail-group">
        <summary>Destination details</summary>
        <Facts items={[
          ['Kind', destinationKinds[destination.kind]],
          ['Board, host or endpoint', destination.address ?? '—'],
          ['Connection', destination.transport ?? '—'],
          ['Platform', destination.platform ?? '—'],
          ['Artifact formats', destination.formats?.map((format) => AI_FORMAT_INFO[format].label).join(', ') ?? '—'],
        ]} />
      </details>
      {blocked && <p className="ai-info"><CircleAlert size={15} />{blocked}</p>}
      <div className="lc-actions">
        <button type="button" className="btn primary" onClick={onContinue}>Review deployment <ArrowRight size={15} /></button>
      </div>
    </>
  );
}

export function DeployPhase({ model, destination, deployment, blocked, onTest }: {
  model: AiModel;
  destination: AiDestination;
  deployment: Deployment;
  blocked?: string;
  onTest(): void;
}) {
  const [reviewing, setReviewing] = useState(false);
  const { state, busy, connected } = deployment;
  const serving = state?.status === 'serving';
  const lan = isLanAiDestination(destination);
  const enabled = !busy && connected && !!state && state.status !== 'deploying';
  const deploy = async () => {
    const updated = await deployment.deploy();
    if (updated) setReviewing(false);
  };
  return (
    <>
      <PhaseHeading icon={Upload} title="Deploy the selected version">The runtime must load and verify the artifact before it starts serving.</PhaseHeading>
      <Facts items={[
        ['Model', model.name],
        ['Artifact', model.main],
        ['Destination', destination.name],
        ['Runtime', destination.runtime ?? '—'],
        ...(lan ? [['Network address', `${destination.address}:${destination.port}`] as const] : []),
      ]} />
      {blocked && <p className="ai-info"><CircleAlert size={15} />{blocked}</p>}
      {reviewing && !blocked ? (
        <div className="lc-confirm">
          <div><strong>Review the deployment</strong><p>{lan
            ? 'Start a supervised ONNX Runtime and an authenticated HTTP endpoint on the selected private interface.'
            : 'Start a supervised local ONNX Runtime on this computer with a checked copy of this model.'}</p></div>
          <div className="lc-actions">
            <button type="button" className="btn" disabled={!!busy} onClick={() => setReviewing(false)}>Cancel</button>
            <button type="button" className="btn primary" disabled={!enabled} onClick={() => void deploy()}>
              {busy === 'deploy' ? <LoaderCircle className="spin" size={15} /> : <Upload size={15} />}
              {busy === 'deploy' ? 'Deploying…' : 'Deploy model'}
            </button>
          </div>
        </div>
      ) : serving ? <>
        {state.endpoint && <WifiDeploymentConnection key={`${state.endpoint}-${state.release?.deployedAt}`}
          endpoint={state.endpoint} credentials={deployment.credentials} />}
        <div className="lc-actions">
          <button type="button" className="btn primary" onClick={onTest}>Test the deployment <ArrowRight size={15} /></button>
          <button type="button" className="btn" disabled={!enabled} onClick={() => void deployment.stop()}><Square size={14} /> Stop deployment</button>
        </div>
      </> : !blocked && (
        <div className="lc-actions">
          <button type="button" className="btn primary" disabled={!enabled} onClick={() => setReviewing(true)}><Upload size={15} /> Review and deploy</button>
        </div>
      )}
    </>
  );
}

export function DeploymentTestPhase({ deployment, supported }: { deployment: Deployment; supported: boolean }) {
  const [sample, setSample] = useState<StatusLightSample>('green');
  const serving = deployment.state?.status === 'serving';
  const api = Boolean(deployment.state?.endpoint);
  const result = deployment.result?.sample === sample ? deployment.result : null;
  return (
    <>
      <PhaseHeading icon={Boxes} title="Test the deployed model">{api
        ? 'Send a bundled sample through the same HTTP endpoint the robot uses.'
        : 'Run a bundled sample through the active release.'}</PhaseHeading>
      {!supported ? <p className="ai-info"><CircleAlert size={15} />This model and destination do not have a deployed sample test yet.</p> : (
        <>
          <div className="lc-deployed-test">
            <div className="ai-example-image"><img src={sampleImages[sample]} alt={sampleNames[sample] + ' on a sample circuit board'} /></div>
            <div>
              <StatusLightSamples sample={sample} onSample={setSample} disabled={!!deployment.busy} />
              {!serving && <p className="ai-info"><CircleAlert size={15} />Deploy the model to run a test against its active release.</p>}
              {result && <div className="lc-test-result" role="status">
                <CheckCircle2 size={19} aria-hidden />
                <div><strong>{result.label}</strong><p>{durationText(result.latencyMs)} {result.transport === 'http' ? 'HTTP round trip' : 'round trip'} · {result.version}</p></div>
              </div>}
            </div>
          </div>
          <div className="lc-actions">
            <button type="button" className="btn primary" disabled={!serving || !!deployment.busy} onClick={() => void deployment.test(sample)}>
              {deployment.busy === 'test' ? <LoaderCircle className="spin" size={15} /> : <Play size={15} />}
              {deployment.busy === 'test' ? 'Running test…' : api ? 'Run API test' : 'Run deployed test'}
            </button>
          </div>
          {result && <details className="ai-detail-group"><summary>Model scores and version</summary><Facts items={[
            ['Green score', result.scores.green.toFixed(3)], ['Amber score', result.scores.amber.toFixed(3)], ['Version', result.version],
            ['Observed', <When at={result.at} />],
          ]} /></details>}
        </>
      )}
    </>
  );
}

export function MonitorPhase({ deployment }: { deployment: Deployment }) {
  const { state, busy } = deployment;
  const monitoring = state?.monitoring === true;
  const serving = state?.status === 'serving';
  const observations = state?.samples.slice(0, 12) ?? [];
  const recent = observations.find((sample) => sample.latencyMs !== undefined);
  const requests = state?.requests;
  const network = Boolean(requests) || observations.some((sample) => sample.source !== undefined);
  return (
    <>
      <PhaseHeading icon={Activity} title="Monitor the active release">Sample health and response time from the deployment.</PhaseHeading>
      <div className="lc-actions">
        <button type="button" className="btn primary" disabled={!!busy || (!serving && !monitoring)} onClick={() => void deployment.monitor(!monitoring)}>
          {monitoring ? <Square size={14} /> : <Activity size={15} />} {monitoring ? 'Stop sampling' : 'Start sampling'}
        </button>
        {monitoring && <span className="ai-status ok" role="status">Sampling in the background</span>}
      </div>
      {!serving && <p className="ai-info"><CircleAlert size={15} />Deploy the model to start sampling this destination.</p>}
      <Facts items={[
        [network ? 'Recent latency' : 'Recent round trip', recent?.latencyMs !== undefined ? durationText(recent.latencyMs) : '—'],
        ['Samples retained', state?.samples.length ?? 0],
        ['Observed errors', state?.samples.filter((sample) => sample.error).length ?? 0],
        ...(requests ? [
          ['Successful API requests', requests.succeeded],
          ['Failed API requests', requests.failed],
          ['Last API request', requests.lastAt ? <When at={requests.lastAt} sample /> : '—'],
        ] as const : []),
      ]} />
      {observations.length > 0 && <div className="lc-monitor-log">
        {network && <p>API samples measure inference. Probe samples measure the HTTP round trip.</p>}
        <table aria-label="Recent deployment samples">
          <thead><tr><th scope="col">Observed</th>{network && <th scope="col">Source</th>}<th scope="col">Health</th><th scope="col">{network ? 'Latency' : 'Round trip'}</th></tr></thead>
          <tbody>{observations.map((sample, index) => (
            <tr key={`${sample.at}-${index}`}><td><When at={sample.at} sample /></td>
              {network && <td>{sample.source === 'api' ? 'API' : 'Probe'}</td>}<td>{sample.error ?? 'Ready'}</td>
              <td>{sample.latencyMs !== undefined ? durationText(sample.latencyMs) : '—'}</td></tr>
          ))}</tbody>
        </table>
      </div>}
    </>
  );
}
