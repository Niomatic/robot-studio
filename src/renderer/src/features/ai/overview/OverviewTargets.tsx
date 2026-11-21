import { ArrowRight, Check, Cloud, Cpu, Monitor, Plug, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import type { AiDestination } from '@core/ai/destinations';
import type { RuntimeState } from '@core/ai/trial';
import type { Project } from '@core/types';
import { OVERVIEW_ROUTES, OVERVIEW_ROUTE_IDS, type OverviewRouteId } from './overviewRoutes';
import './overviewTargets.css';

const ROUTE_ICONS: Record<OverviewRouteId, LucideIcon> = {
  onboard: Cpu,
  computer: Monitor,
  cloud: Cloud,
  api: Plug,
};

export function OverviewTargets({ route, onRoute }: {
  route: OverviewRouteId;
  onRoute(route: OverviewRouteId): void;
}) {
  const group = useId();
  return (
    <section className="ai-overview-targets" aria-labelledby={group}>
      <h2 id={group}>Where AI runs</h2>
      <div className="ai-overview-target-options">
        {OVERVIEW_ROUTE_IDS.map((id) => {
          const { label, short } = OVERVIEW_ROUTES[id];
          const Icon = ROUTE_ICONS[id];
          const labelId = `${group}-${id}`;
          const descriptionId = `${labelId}-description`;
          return (
            <button key={id} type="button" className="ai-overview-target-option" data-ai-route={id} aria-pressed={route === id}
              aria-labelledby={labelId} aria-describedby={descriptionId} onClick={() => onRoute(id)}>
              <span className="ai-overview-target-icon"><Icon size={19} aria-hidden="true" /></span>
              <span className="ai-overview-target-label"><strong id={labelId}>{label}</strong><small id={descriptionId}>{short}</small></span>
              {route === id && <Check className="ai-overview-target-tick" size={14} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function localReadiness(runtimes: readonly RuntimeState[] | null) {
  if (!runtimes) return { label: 'Checking local runtime', note: OVERVIEW_ROUTES.computer.setup };
  const runtime = runtimes.find((item) => item.formats.includes('onnx'));
  if (!runtime?.installed) return { label: 'Runtime unavailable', note: runtime?.problem ?? 'Install the local ONNX Runtime to run the bundled example.' };
  const version = [runtime.name, runtime.version].filter(Boolean).join(' ');
  return { label: 'Local runtime ready', note: `${version} can run the bundled Status light classifier offline.`, ready: true };
}

function SavedDestinations({ destinations }: { destinations: readonly AiDestination[] }) {
  if (!destinations.length) return null;
  return (
    <details className="ai-overview-target-saved">
      <summary>Saved destinations <span>{destinations.length}</span></summary>
      <ul>
        {destinations.map(({ id, name, platform, runtime, transport }) => {
          const details = [platform, runtime, transport].filter(Boolean).join(' · ');
          return <li key={id}><strong>{name}</strong>{details && <small>{details}</small>}</li>;
        })}
      </ul>
    </details>
  );
}

export function OverviewTargetInspector({ route, project, runtimes, onAction }: {
  route: OverviewRouteId;
  project: Project;
  runtimes: readonly RuntimeState[] | null;
  onAction(route: OverviewRouteId): void;
}) {
  const title = useId();
  const choice = OVERVIEW_ROUTES[route];
  const Icon = ROUTE_ICONS[route];
  const destinations = (project.aiDestinations ?? []).filter((destination) => destination.kind === choice.kind);
  const status = route === 'computer' ? localReadiness(runtimes) : {
    label: destinations.length ? 'Saved destination' : 'Setup required',
    note: choice.setup,
    ready: false,
  };
  return (
    <aside className="ai-panel ai-overview-target-inspector" data-ai-route={route} aria-labelledby={title}>
      <header className="ai-overview-target-inspector-head">
        <span className="ai-overview-target-icon"><Icon size={22} aria-hidden="true" /></span>
        <h2 id={title}>{choice.label}</h2>
        <p>{choice.description}</p>
      </header>
      <dl className="ai-overview-target-facts">
        <div><dt>Robot connection</dt><dd>{choice.connection}</dd></div>
        <div><dt>Model</dt><dd>{choice.model}</dd></div>
      </dl>
      <div className="ai-overview-target-readiness" role="status">
        <span className={`ai-status${status.ready ? ' ok' : ''}`}><span aria-hidden="true" />{status.label}</span>
        <p>{status.note}</p>
      </div>
      <SavedDestinations key={route} destinations={destinations} />
      <button className="btn ai-overview-target-action" type="button" onClick={() => onAction(route)}>
        {choice.action}<ArrowRight size={15} aria-hidden="true" />
      </button>
    </aside>
  );
}
