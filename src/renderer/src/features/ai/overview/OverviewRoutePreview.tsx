import { Camera, Cloud, Cpu, Mic, Monitor, Plug } from 'lucide-react';
import { useId, useState } from 'react';
import { OverviewRouteArt } from './OverviewRouteArt';
import './overviewRoutePreview.css';

const INPUTS = [
  {
    id: 'vision', label: 'Vision', icon: Camera, stage: 'Robot camera',
    detail: 'Captures an image of the scene', data: 'camera frame', send: 'Image frame', receive: 'Detection',
    result: 'Box detected', resultDetail: 'Object label and location', resultScene: 'detection',
  },
  {
    id: 'sound', label: 'Sound', icon: Mic, stage: 'Robot microphone',
    detail: 'Records a short voice clip', data: 'audio clip', send: 'Audio clip', receive: 'Transcript',
    result: 'Transcribed speech', resultDetail: '“Move forward” as text', resultScene: 'transcript',
  },
] as const;
type PreviewInput = (typeof INPUTS)[number];

const ROUTES = [
  {
    id: 'board', label: 'On the robot', stage: 'Onboard board', icon: Cpu,
    detail: 'Runs your model on the robot',
    summary: ({ data }: PreviewInput) => `The ${data} stays on the robot. Its board runs the model and passes the result to the robot’s code.`,
  },
  {
    id: 'computer', label: 'This computer', stage: 'This computer', icon: Monitor,
    detail: 'Runs your model on your PC',
    summary: ({ data }: PreviewInput) => `The robot sends the ${data} over Wi‑Fi or Ethernet. Your computer runs the model and sends back the result.`,
  },
  {
    id: 'cloud', label: 'Cloud server', stage: 'Cloud server', icon: Cloud,
    detail: 'Runs your model on a server you set up',
    summary: ({ data }: PreviewInput) => `The robot sends the ${data} to your server’s endpoint. The server runs your model and returns the result.`,
  },
  {
    id: 'api', label: 'Online AI API', stage: 'Online AI service', icon: Plug,
    detail: 'Uses a model hosted by the provider',
    summary: ({ data }: PreviewInput) => `The robot sends the ${data} to the provider’s API. The provider runs its own model and returns the result.`,
  },
] as const;

const FIRST_CURVE = 'M2 15C20 15 20 9 32 9s13 4 23 4';
const SECOND_CURVE = 'M2 11c18 0 18 6 30 6s13-4 23-4';
const ARROW = 'M50 9l5 4-5 4';

function RouteConnector({ label, second }: { label: string; second: boolean }) {
  const path = second ? SECOND_CURVE : FIRST_CURVE;
  return (
    <span className="ai-route-connector" aria-hidden="true">
      <small>{label}</small>
      <svg viewBox="0 0 58 24">
        <path className="ai-route-halo" d={path} />
        <path className="ai-route-trace" d={`${path} ${ARROW}`} />
        <path className="ai-route-signal" data-second={second || undefined} pathLength={1} d={path} />
      </svg>
    </span>
  );
}

export function OverviewRoutePreview({ onModels }: { onModels(): void }) {
  const title = useId();
  const [input, setInput] = useState<PreviewInput>(INPUTS[0]);
  const [route, setRoute] = useState<(typeof ROUTES)[number]>(ROUTES[1]);
  const preview = `${input.id}-${route.id}`;
  const steps = [
    { id: 'input', scene: input.id, title: input.stage, detail: input.detail, outgoing: input.send },
    { id: 'runtime', scene: route.id, title: route.stage, detail: route.detail, outgoing: input.receive },
    { id: 'result', scene: input.resultScene, title: input.result, detail: input.resultDetail },
  ];

  return (
    <section className="ai-panel ai-route-preview" aria-labelledby={title}>
      <header className="ai-route-preview-head">
        <h2 id={title}>Where AI runs</h2>
        <div className="ai-route-options ai-route-inputs" role="group" aria-label="Example input">
          {INPUTS.map((option) => (
            <button key={option.id} type="button" aria-pressed={input.id === option.id} onClick={() => setInput(option)}>
              <option.icon size={15} strokeWidth={1.7} aria-hidden="true" /> {option.label}
            </button>
          ))}
        </div>
      </header>
      <div className="ai-route-example" data-input={input.id} data-route={route.id}>
        <div className="ai-route-options ai-route-destinations" role="group" aria-label="Preview a data route">
          {ROUTES.map((option) => (
            <button key={option.id} type="button" aria-pressed={route.id === option.id} onClick={() => setRoute(option)}>
              <option.icon size={15} strokeWidth={1.7} aria-hidden="true" /> {option.label}
            </button>
          ))}
        </div>
        <ol className="ai-route-flow" aria-label="Example data flow">
          {steps.map((step, index) => (
            <li key={step.id} className={`ai-route-step ai-route-step-${step.id}`}>
              <div key={preview} className="ai-route-step-art">
                <OverviewRouteArt scene={step.scene} />
                {step.outgoing && <RouteConnector label={step.outgoing} second={index === 1} />}
              </div>
              <div className="ai-route-step-copy"><strong>{step.title}</strong><small>{step.detail}</small></div>
            </li>
          ))}
        </ol>
        <p className="ai-route-summary" aria-live="polite">{route.summary(input)}</p>
      </div>
      <p className="ai-route-model-guide">
        To deploy or test a model, open it in <button type="button" onClick={onModels}>Models</button>.
      </p>
    </section>
  );
}
