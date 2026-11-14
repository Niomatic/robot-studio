import type { SystemBundle } from './schematicBundles';
import type { OverviewRoute } from './overviewLayout';

export const BUNDLE_COLORS = { power: 'var(--warn)', signal: 'var(--accent)', ground: 'var(--net-ground, var(--text-3))' };
interface Props { bundle: SystemBundle; route: OverviewRoute; active: boolean; dim: boolean; pick(): void; layer: 'curves' | 'labels' }

export function OverviewBundle({ bundle, route, active, dim, pick, layer }: Props) {
  const label = `${bundle.links.length} ${bundle.kind === 'ground' ? 'ground' : bundle.kind} net${bundle.links.length === 1 ? '' : 's'}`;
  const routed = route.status === 'routed';
  const description = routed ? `${bundle.nodeIds.length} endpoint groups` : 'Route blocked';
  const width = route.labelBox.x1 - route.labelBox.x0, height = route.labelBox.y1 - route.labelBox.y0;
  const dock = route.labelDock, right = dock?.side === 'right';
  const dotX = right ? width - 8 : 8, textX = right ? width - 23 : 23;
  const anchor = dock?.anchor ?? route.labelAnchor;
  const start = anchor ? `M${anchor.x - route.labelBox.x0},${anchor.y - route.labelBox.y0}` : '';
  const callout = !routed || !dock || !anchor ? '' : start + (dock.side === 'left' ? `L2,${anchor.y - route.labelBox.y0}L8,14` : dock.side === 'right' ? `L${width - 2},${anchor.y - route.labelBox.y0}L${width - 8},14` : dock.side === 'top' ? 'L22,0L8,14' : `L22,${height}L8,${height - 14}L8,14`);
  return <g className={`system-bundle ${active ? 'selected' : ''} ${dim ? 'dimmed' : ''} ${routed ? '' : 'blocked'}`} style={{ color: BUNDLE_COLORS[bundle.kind] }}>
    {layer === 'curves' ? routed && [...route.paths, ...route.leaders].map((d, index) => <g key={index}><path className="system-bundle-underlay" d={d} /><path className={`system-bundle-strand ${index >= route.paths.length ? 'leader' : ''}`} d={d} /><path className="system-bundle-hit" d={d} onClick={pick}><title>{`${label} · ${bundle.nodeIds.length} groups · click to inspect actual nets`}</title></path></g>) : <>
      {routed && route.ports.map((port) => <g key={port.nodeId} onClick={pick}><circle className="system-bundle-port" cx={port.x} cy={port.y} r={5} /><circle className="system-bundle-port-center" cx={port.x} cy={port.y} r={1.7} /><title>{`${bundle.kind} dock · ${label}`}</title></g>)}
      {routed && route.junctions.map((junction, index) => <circle className="system-bundle-branch" key={index} cx={junction.x} cy={junction.y} r={3.5} />)}
      <g className="system-bundle-label" role="button" tabIndex={0} aria-label={`Inspect ${label}${routed ? '' : '; visual route blocked'}`} transform={`translate(${route.labelBox.x0},${route.labelBox.y0})`} onClick={pick} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } }}>
        <rect className="system-callout-hit" width={width} height={height} fill="transparent" stroke="none" />
        {callout && <path className="system-callout-leader" d={callout} />}
        <circle className="system-callout-focus" cx={dotX} cy={14} r={6} />
        <circle className="system-callout-dot" cx={dotX} cy={14} r={3} />
        <text x={textX} y={19} textAnchor={right ? 'end' : 'start'}>{label}</text>
        <text className="system-bundle-summary" x={textX} y={35} textAnchor={right ? 'end' : 'start'}>{description}</text>
        <title>{route.reason ?? bundle.links.map(({ net }) => net.name).join(' · ')}</title>
      </g>
    </>}
  </g>;
}
