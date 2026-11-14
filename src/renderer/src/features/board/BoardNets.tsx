import { Crosshair, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModuleLookup, Project } from '@core/types';
import { netColor } from '@/ui/netColor';
import { boardNetModel } from './boardNetModel';

interface Props {
  project: Project; lookup: ModuleLookup; focusedNetId: string | null;
  pickNet(id: string | null): void; pickPart(id: string): void;
  focusNet?(id: string): void; focusPart?(id: string): void;
}

export function BoardNets({ project, lookup, focusedNetId, pickNet, pickPart, focusNet, focusPart }: Props) {
  const [query, setQuery] = useState('');
  const nets = useMemo(() => boardNetModel(project, lookup), [project, lookup]);
  const search = query.trim().toLocaleLowerCase();
  const rows = nets.filter((net) => [net.name, ...net.pins.flatMap((pin) => [pin.partId, pin.pinId, pin.name, pin.partName])].some((text) => text.toLocaleLowerCase().includes(search)));
  const focused = nets.find((net) => net.id === focusedNetId);
  return <section className="pcb-nets" aria-label="Board nets">
    <label className="pcb-panel-search"><Search size={13} /><input aria-label="Search PCB nets" placeholder="Search nets or pins…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="pcb-panel-summary"><span>{rows.length} of {nets.length} nets</span>{focused && <button className="pcb-text-button" onClick={() => pickNet(null)}><X size={11} />Clear highlight</button>}</div>
    <div className="pcb-net-columns" aria-hidden="true"><span>Net name</span><span>Pads</span><span>Open</span></div>
    <div className="pcb-net-list">{rows.map((net) => <button key={net.id} className={'pcb-net-row ' + (net.id === focusedNetId ? 'active' : '')} aria-pressed={net.id === focusedNetId} data-pcb-net={net.id} title={net.name + ' · ' + net.pins.length + ' logical pins · ' + net.pads + ' placed pads · ' + net.open + ' open connections'} onClick={() => pickNet(net.id)} onDoubleClick={() => focusNet?.(net.id)}>
      <span className="pcb-net-name"><i style={{ background: netColor(net.name) }} /><span>{net.name}</span></span><code>{net.pads}</code><code className={net.open ? 'pcb-net-open' : ''}>{net.open}</code>
    </button>)}</div>
    {!rows.length && <p className="pcb-note">{nets.length ? 'No nets match this search.' : 'Connect this board’s pins in Schematic to define its nets.'}</p>}
    {focused ? <div className="pcb-net-detail">
      <div className="pcb-net-detail-title"><i style={{ background: netColor(focused.name) }} /><b title={focused.name}>{focused.name}</b>{focusNet && <button className="icon-btn sm" disabled={!focused.hasGeometry} aria-label={'Focus net ' + focused.name} title="Zoom to this net’s physical pads and copper" onClick={() => focusNet(focused.id)}><Crosshair size={13} /></button>}</div>
      <dl className="pcb-net-metrics"><div><dt>Pins</dt><dd>{focused.pins.length}</dd></div><div><dt>Tracks</dt><dd>{focused.tracks}</dd></div><div><dt>Vias</dt><dd>{focused.vias}</dd></div><div><dt>Open</dt><dd>{focused.open}</dd></div></dl>
      <div className="pcb-panel-subheading">Connection pins</div>
      <div className="pcb-net-pins">{focused.pins.map((pin) => {
        const pads = !pin.placed ? 'Unplaced' : pin.padNumbers.length ? 'Pad ' + pin.padNumbers.join(', ') : 'Cable terminal';
        return <button className="pcb-net-pin" key={pin.partId + '.' + pin.pinId} title={pin.partName + ' · ' + pin.name + ' · ' + pads} onClick={() => pin.placed && focusPart ? focusPart(pin.partId) : pickPart(pin.partId)}><span>{pin.partId}<b>.{pin.pinId}</b></span><small title={pads}>{pads}</small></button>;
      })}</div>
      <p className="pcb-note pcb-connectivity-note">Open counts connections between placed pads. Cable terminals and unplaced pins have no copper pad here.</p>
    </div> : nets.length > 0 && <p className="pcb-note pcb-net-guide">Select a net to highlight its copper and inspect the connected pins.</p>}
  </section>;
}
