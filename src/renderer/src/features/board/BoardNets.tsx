import { Crosshair, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModuleLookup, Project } from '@core/types';
import { netColor } from '@/ui/netColor';
import { boardNetModel } from './boardNetModel';
import { NavTreeGroup, NavTreeItem } from './navigator/NavTree';
import { netGroups, type NetGrouping } from './navigator/navTreeModel';

interface Props {
  project: Project; lookup: ModuleLookup; focusedNetId: string | null;
  pickNet(id: string | null): void; pickPart(id: string): void;
  focusNet?(id: string): void; focusPart?(id: string): void;
}

export function BoardNets({ project, lookup, focusedNetId, pickNet, pickPart, focusNet, focusPart }: Props) {
  const [query, setQuery] = useState(''), [by, setBy] = useState<NetGrouping>('kind'), [closed, setClosed] = useState<Set<string>>(new Set());
  const nets = useMemo(() => boardNetModel(project, lookup), [project, lookup]);
  const search = query.trim().toLocaleLowerCase();
  const rows = nets.filter((net) => [net.name, ...net.pins.flatMap((pin) => [pin.partId, pin.pinId, pin.name, pin.partName])].some((text) => text.toLocaleLowerCase().includes(search)));
  const focused = nets.find((net) => net.id === focusedNetId);
  // The nets as a tree (brief 156): grouped by what they carry or by their net class; a search opens every group.
  const hasClasses = !!project.pcb.netClasses?.classes.length, grouping = hasClasses ? by : 'kind';
  const groups = useMemo(() => netGroups(project, lookup, rows, grouping), [project, lookup, rows, grouping]);
  const toggle = (key: string) => setClosed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  return <section className="pcb-nets" aria-label="Board nets">
    <label className="pcb-panel-search"><Search size={13} /><input aria-label="Search PCB nets" placeholder="Search nets or pins…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="pcb-panel-summary"><span>{rows.length} of {nets.length} nets</span>{focused && <button className="pcb-text-button" onClick={() => pickNet(null)}><X size={11} />Clear highlight</button>}</div>
    {hasClasses && <div className="nav-tree-mode"><span>Group by</span><div className="seg" role="radiogroup" aria-label="Group nets by">{([['kind', 'Kind'], ['class', 'Net class']] as const).map(([key, label]) => <button type="button" role="radio" aria-checked={grouping === key} className={grouping === key ? 'on' : ''} key={key} onClick={() => setBy(key)}>{label}</button>)}</div></div>}
    <div className="pcb-net-columns" aria-hidden="true"><span>Net name</span><span>Pads</span><span>Open</span></div>
    <div className="pcb-net-list">{groups.map((group) => { const open = group.rows.reduce((sum, net) => sum + net.open, 0); return <NavTreeGroup key={group.key} label={group.label} detail={group.detail ?? `${group.rows.reduce((sum, net) => sum + net.pads, 0)} pads${open ? ` · ${open} open` : ''}`} tone={group.tone} count={group.rows.length} open={!!search || !closed.has(group.key)} toggle={() => toggle(group.key)}>
      {group.rows.map((net) => <NavTreeItem key={net.id}><button className={'pcb-net-row ' + (net.id === focusedNetId ? 'active' : '')} aria-pressed={net.id === focusedNetId} data-pcb-net={net.id} title={net.name + ' · ' + net.pins.length + ' logical pins · ' + net.pads + ' placed pads · ' + net.open + ' open connections'} onClick={() => pickNet(net.id === focusedNetId ? null : net.id)} onDoubleClick={() => focusNet?.(net.id)}>
        <span className="pcb-net-name"><i style={{ background: netColor(net.name) }} /><span>{net.name}</span></span><code>{net.pads}</code><code className={net.open ? 'pcb-net-open' : ''}>{net.open}</code>
      </button></NavTreeItem>)}
    </NavTreeGroup>; })}</div>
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
