import { X } from 'lucide-react';
import type { SystemBundle } from './schematicBundles';
import type { ElectricalSystemNode } from './schematicSystem';
import { BUNDLE_COLORS } from './OverviewBundle';
import type { OverviewRoute } from './overviewLayout';

interface Props { bundle: SystemBundle; nodes: ElectricalSystemNode[]; route?: OverviewRoute; close(): void; selectNet(id: string): void }

export function OverviewBundleDetails({ bundle, nodes, route, close, selectNet }: Props) {
  const pins = new Set(bundle.links.flatMap(({ net }) => net.nodes.map((pin) => `${pin.partId}\0${pin.pinId}`)));
  return <aside className="system-bundle-details" aria-label="Shared net bundle" style={{ borderTopColor: BUNDLE_COLORS[bundle.kind] }}>
    <header><span>{bundle.kind === 'ground' ? 'Ground network' : `${bundle.kind === 'power' ? 'Power' : 'Signal'} bundle`}</span><button className="icon-btn" aria-label="Close bundle details" onClick={close}><X size={15} /></button></header>
    <h2>{bundle.links.length} distinct net{bundle.links.length === 1 ? '' : 's'}</h2>
    <p>{pins.size} pin endpoints · {bundle.nodeIds.map((id) => nodes.find((node) => node.id === id)?.name ?? id).join(' ↔ ')}</p>
    {route && route.status !== 'routed' && <p className="system-route-warning" role="status">{route.reason ?? 'The visual route is blocked. Move overlapping hardware to leave a clear path.'} The electrical nets remain available below.</p>}
    <div className="system-bundle-nets">{bundle.links.map(({ net }) => <button key={net.id} onClick={() => selectNet(net.id)} title={net.nodes.map((pin) => `${pin.partId}.${pin.pinId}`).join(' · ')}><code>{net.name}</code><span>{net.nodes.length} pins</span></button>)}</div>
    <footer>Select a net to inspect its actual pins. Curves group electrical nets; they do not specify a cable or current direction.</footer>
  </aside>;
}
