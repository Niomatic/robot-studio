import { Cable, Component, PanelRight, RotateCcw, Scan } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { resolvedSchematicAppearance, type SchematicAppearanceTarget } from '@core/schematicAppearance';
import { dispatch, useApp, useLookup } from '@/state/store';
import { useSheetView } from '@/ui/useSheetView';
import { NetList } from './NetList';
import { electricalSystem } from './schematicSystem';
import { buildSystemBundles, type SystemBundle } from './schematicBundles';
import { overviewBounds, overviewRoutes } from './overviewLayout';
import { overviewViewNodes, frameOverview } from './overviewView';
import { useOverviewDrag } from './useOverviewDrag';
import { OverviewHardware } from './OverviewHardware';
import { BUNDLE_COLORS, OverviewBundle } from './OverviewBundle';
import { OverviewBundleDetails } from './OverviewBundleDetails';
import './schematicOverview.css';

const remembered = { x: 280, y: 90, k: 0.9 };
interface OverviewProps { connect(): void; connections: boolean; organize(): void; customize?(target: SchematicAppearanceTarget): void }

/** Shared project positions and original global nets supply this editable system view. */
export function SchematicOverview({ connect, connections, organize, customize }: OverviewProps) {
  const project = useApp((s) => s.project)!;
  const selectedNet = useApp((s) => s.selectedNet);
  const navigate = useApp((s) => s.setSchematicView);
  const select = useApp((s) => s.select), selectNet = useApp((s) => s.selectNet);
  const details = useApp((s) => s.details), setDetails = useApp((s) => s.setDetails);
  const lookup = useLookup();
  const [hovered, setHovered] = useState<string | null>(null), [bundleId, setBundleId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | SystemBundle['kind']>('all'), [resetting, setResetting] = useState(false);
  const sheet = useSheetView(remembered, { min: 0.001, max: 2 });
  const drag = useOverviewDrag(project, sheet);
  const system = useMemo(() => electricalSystem(project, lookup), [project, lookup]);
  const bundles = useMemo(() => buildSystemBundles(project, lookup, system.links), [project, lookup, system.links]);
  const nodes = useMemo(() => overviewViewNodes(project, system, drag.preview), [project, system, drag.preview]);
  const routes = useMemo(() => overviewRoutes(bundles, nodes), [bundles, nodes]);
  const bounds = useMemo(() => overviewBounds(nodes, routes.map(({ route }) => route)), [nodes, routes]);
  const active = routes.find(({ bundle }) => bundle.id === bundleId), strong = hovered ?? selectedNet;
  const netList = useMemo(() => bundles.flatMap((bundle) => bundle.links.map(({ net }) => ({ net, color: BUNDLE_COLORS[bundle.kind], supply: bundle.kind !== 'signal' }))), [bundles]);
  const fit = () => {
    const viewport = sheet.ref.current?.getBoundingClientRect();
    if (viewport?.width && viewport.height) sheet.setView(frameOverview(bounds, viewport));
  };
  useEffect(() => { if (!drag.active) fit(); setBundleId(null); }, [project.id, nodes.length]);
  useEffect(() => { if (!connections) setHovered(null); }, [connections]);
  useEffect(() => { const close = () => setBundleId(null); window.addEventListener('rs:escape', close); return () => window.removeEventListener('rs:escape', close); }, []);
  const pickBundle = (id: string) => { selectNet(null); setBundleId(id); };
  const boardCount = nodes.filter((node) => node.kind === 'board').length;
  const dim = (bundle: SystemBundle) => filter !== 'all' && filter !== bundle.kind || !!strong && !bundle.links.some(({ net }) => net.id === strong) || !!active && active.bundle.id !== bundle.id;
  const isActive = (bundle: SystemBundle) => bundle.id === bundleId || !!strong && bundle.links.some(({ net }) => net.id === strong);
  const reset = async () => {
    if (drag.active || drag.saving || resetting) return;
    setResetting(true);
    const result = await dispatch({ type: 'overview.layout.set', projectId: project.id, positions: {} });
    if (result && useApp.getState().project?.id === project.id) {
      const defaults = overviewViewNodes({ ...project, schematicOverview: undefined }, system, null);
      const defaultRoutes = overviewRoutes(bundles, defaults);
      const viewport = sheet.ref.current?.getBoundingClientRect();
      if (viewport?.width && viewport.height) sheet.setView(frameOverview(overviewBounds(defaults, defaultRoutes.map(({ route }) => route)), viewport));
    }
    setResetting(false);
  };
  return <>
    <div className="system-overview-heading"><span className="schematic-caption">System architecture</span><h1>Power, control and actuators</h1><p>{project.name} · {boardCount} control board{boardCount === 1 ? '' : 's'} · {system.links.length} shared nets</p></div>
    <div className="system-bundle-filters" aria-label="Connection types">{(['all', 'power', 'signal', 'ground'] as const).map((kind) => <button key={kind} className={filter === kind ? 'active' : ''} onClick={() => setFilter(kind)} aria-pressed={filter === kind}>{kind !== 'all' && <i style={{ background: BUNDLE_COLORS[kind] }} />}{kind === 'all' ? 'All connections' : kind[0].toUpperCase() + kind.slice(1)}</button>)}</div>
    <svg ref={sheet.ref} className={`sheet system-overview-canvas ${drag.active ? 'is-arranging' : ''}`} aria-label="Electrical system architecture" onWheel={(event) => { if (!drag.active) sheet.onWheel(event); }} onPointerMove={(event) => { if (!drag.move(event)) sheet.movePan(event); }} onPointerCancel={() => { drag.abort(); sheet.endPan(); }} onLostPointerCapture={() => { drag.abort(); sheet.endPan(); }} onPointerUp={(event) => { if (!drag.end(event) && sheet.endPan() === 'click') { selectNet(null); setBundleId(null); } }}>
      <defs><pattern id="system-overview-grid" width={22} height={22} patternUnits="userSpaceOnUse" patternTransform={sheet.transform}><circle r={0.7} fill="var(--line-strong)" /></pattern></defs>
      <rect data-nav="overview" width="100%" height="100%" fill="url(#system-overview-grid)" onPointerDown={sheet.beginPan} />
      <g transform={sheet.transform}>
        {[{ x: 150, title: 'POWER' }, { x: 490, title: 'CONTROL' }, { x: 850, title: 'ACTUATORS' }].map((zone) => <g className="system-overview-zone" key={zone.title}><text x={zone.x} y={44} textAnchor="middle">{zone.title}</text><path d={`M${zone.x - 74},57h148`} /></g>)}
        {routes.map(({ bundle, route }) => <OverviewBundle key={bundle.id} bundle={bundle} route={route} layer="curves" active={isActive(bundle)} dim={dim(bundle)} pick={() => pickBundle(bundle.id)} />)}
        {nodes.map((node) => {
          const target: SchematicAppearanceTarget = node.kind === 'board' ? { kind: 'board', id: node.boardId! } : { kind: 'group', id: node.kind };
          return <OverviewHardware key={node.id} node={node} appearance={resolvedSchematicAppearance(project, lookup, target)} moving={drag.activeKey === node.id} begin={(item, event) => { if (!resetting) drag.begin(item, event); }} allowOpen={(event) => drag.allowOpen(node.id, event)} customize={customize} open={() => { select([]); navigate(node.kind === 'board' ? { section: 'boards', boardId: node.boardId, sheetId: null, assemblyId: null } : { section: node.kind, assemblyId: null }); }} />;
        })}
        {routes.map(({ bundle, route }) => <OverviewBundle key={bundle.id} bundle={bundle} route={route} layer="labels" active={isActive(bundle)} dim={dim(bundle)} pick={() => pickBundle(bundle.id)} />)}
      </g>
    </svg>
    {active && <OverviewBundleDetails bundle={active.bundle} route={active.route} nodes={nodes} close={() => setBundleId(null)} selectNet={(id) => { setBundleId(null); selectNet(id); setDetails(true); }} />}
    {connections && !active && <NetList views={netList} selected={selectedNet} onPick={selectNet} onHover={setHovered} />}
    <div className="schematic-sheet-dock system-overview-dock"><button className="btn sm" onClick={connect}><Cable size={14} />Connect</button>{selectedNet && <button className={`btn sm ${details ? 'active' : ''}`} title="Details of the selected connection (D)" onClick={() => setDetails(!details)}><PanelRight size={14} />Details</button>}<button className="btn sm" disabled={drag.active} onClick={() => fit()}><Scan size={14} />Fit system</button><button className="btn sm" disabled={drag.active || drag.saving || resetting || !Object.keys(project.schematicOverview?.positions ?? {}).length} onClick={() => void reset()}><RotateCcw size={13} />{resetting ? 'Resetting…' : 'Reset arrangement'}</button>{!!system.loose.length && <button className="btn sm" onClick={organize}><Component size={14} />Organize {system.loose.length} components</button>}</div>
    <div className="system-overview-note">Drag hardware to arrange · click to open · shared nets from actual pins</div>
    {(drag.active || drag.saving) && <div className="system-arrangement-status" role="status">{drag.saving ? 'Saving arrangement…' : `Arranging ${nodes.find((node) => node.id === drag.activeKey)?.name ?? 'hardware'} · Esc to cancel`}</div>}
  </>;
}
