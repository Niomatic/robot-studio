import { Camera, Cloud, Cpu, Monitor, Plug, SquareCheck } from 'lucide-react';
import { useId, useState } from 'react';
import './overviewRoutePreview.css';

const ROUTES = [
  {
    id: 'board', label: 'On the robot', stage: 'Onboard board', icon: Cpu,
    detail: 'Runs your model on the robot',
    summary: 'Images or audio stay on the robot. Its board runs the model and gives the result to the robot’s code.',
  },
  {
    id: 'computer', label: 'This computer', stage: 'This computer', icon: Monitor,
    detail: 'Runs your model on your PC',
    summary: 'The robot sends data over Wi‑Fi or Ethernet. Your computer processes it and sends back the result.',
  },
  {
    id: 'cloud', label: 'Cloud server', stage: 'Cloud server', icon: Cloud,
    detail: 'Runs your model on a server you set up',
    summary: 'The robot sends data to your server’s endpoint. That server runs the model and returns the result.',
  },
  {
    id: 'api', label: 'Online AI API', stage: 'Online AI service', icon: Plug,
    detail: 'Uses a model hosted by the provider',
    summary: 'The robot calls the provider’s API, which runs its own model and returns the result.',
  },
] as const;

const FIRST_CURVE = 'M2 15C20 15 20 9 32 9s13 4 23 4';
const SECOND_CURVE = 'M2 11c18 0 18 6 30 6s13-4 23-4';
const ARROW = 'M50 9l5 4-5 4';

function RouteConnector({ path, second = false }: { path: string; second?: boolean }) {
  return (
    <svg className="ai-route-connector" viewBox="0 0 58 24" aria-hidden="true">
      <path className="ai-route-trace" d={`${path} ${ARROW}`} />
      <path className="ai-route-signal" data-second={second || undefined} pathLength={1} d={path} />
    </svg>
  );
}

export function OverviewRoutePreview({ onModels }: { onModels(): void }) {
  const title = useId();
  const [route, setRoute] = useState<(typeof ROUTES)[number]>(ROUTES[1]);
  const RouteIcon = route.icon;

  return (
    <section className="ai-route-preview" aria-labelledby={title}>
      <header className="ai-route-preview-head">
        <h2 id={title}>Where AI runs</h2>
        <div className="ai-route-options" role="group" aria-label="Preview a data route">
          {ROUTES.map((option) => (
            <button key={option.id} type="button" aria-pressed={route.id === option.id} onClick={() => setRoute(option)}>
              <option.icon size={15} strokeWidth={1.7} aria-hidden="true" /> {option.label}
            </button>
          ))}
        </div>
      </header>
      <div className="ai-route-example" data-route={route.id}>
        <ol className="ai-route-flow" aria-label="Example data flow">
          <li className="ai-route-step">
            <span className="ai-route-step-icon"><Camera size={18} strokeWidth={1.7} aria-hidden="true" /></span>
            <div><strong>Robot captures input</strong><small>Image or audio</small></div>
            <RouteConnector key={route.id} path={FIRST_CURVE} />
          </li>
          <li className="ai-route-step ai-route-step-runtime">
            <span className="ai-route-step-icon"><RouteIcon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
            <div><strong>{route.stage}</strong><small>{route.detail}</small></div>
            <RouteConnector key={route.id} path={SECOND_CURVE} second />
          </li>
          <li className="ai-route-step ai-route-step-result">
            <span className="ai-route-step-icon"><SquareCheck size={18} strokeWidth={1.7} aria-hidden="true" /></span>
            <div><strong>Robot gets the result</strong><small>Prediction or text</small></div>
          </li>
        </ol>
        <p className="ai-route-summary" aria-live="polite">{route.summary}</p>
      </div>
      <p className="ai-route-model-guide">
        To deploy or test a model, open it in <button type="button" onClick={onModels}>Models</button>.
      </p>
    </section>
  );
}
