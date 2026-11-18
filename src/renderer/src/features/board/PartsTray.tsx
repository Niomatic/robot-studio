import { Crosshair, Lock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModuleLookup, PartInstance, Pcb } from '@core/types';
import { NavTreeGroup, NavTreeItem } from './navigator/NavTree';
import { partGroups, type PartGrouping } from './navigator/navTreeModel';

interface Props { parts: PartInstance[]; pcb: Pcb; lookup: ModuleLookup; selection: string[]; onPick(id: string | null): void; onPlace(id: string): void; onSchematic(): void; onFocus?(id: string): void }

/** Board membership is explicit; external devices are never silently auto-assigned. Grouped as a tree by kind or by side (brief 156). */
export function PartsTray({ parts, pcb, lookup, selection, onPick, onPlace, onSchematic, onFocus }: Props) {
  const [query, setQuery] = useState(''), [by, setBy] = useState<PartGrouping>('kind'), [closed, setClosed] = useState<Set<string>>(new Set());
  const members = parts.filter((part) => lookup(part.moduleId)?.pins?.length);
  const search = query.trim().toLocaleLowerCase();
  const rows = members.filter((part) => [part.id, part.name, lookup(part.moduleId)?.name ?? part.moduleId].some((text) => text.toLocaleLowerCase().includes(search)));
  const placed = members.filter((part) => !!pcb.placements[part.id]).length;
  const groups = useMemo(() => partGroups(rows, pcb, lookup, by), [rows, pcb, lookup, by]);
  const toggle = (key: string) => setClosed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  return <div className="pcb-components">
    <label className="pcb-panel-search"><Search size={13} /><input aria-label="Search PCB components" placeholder="Search components…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="pcb-panel-summary"><span>{members.length} components</span><span>{placed} placed · {members.length - placed} unplaced</span></div>
    <div className="nav-tree-mode"><span>Group by</span><div className="seg" role="radiogroup" aria-label="Group components by">{([['kind', 'Kind'], ['side', 'Side']] as const).map(([key, label]) => <button type="button" role="radio" aria-checked={by === key} className={by === key ? 'on' : ''} key={key} onClick={() => setBy(key)}>{label}</button>)}</div></div>
    {groups.map((group) => { const unplaced = group.rows.filter((part) => !pcb.placements[part.id]).length; return <NavTreeGroup key={group.key} label={group.label} detail={by === 'kind' ? (unplaced ? `${unplaced} not placed` : 'All placed') : undefined} tone={group.tone} count={group.rows.length} open={!!search || !closed.has(group.key)} toggle={() => toggle(group.key)}>
      {group.rows.map((part) => {
        const placement = pcb.placements[part.id];
        return <NavTreeItem key={part.id}><div className="pcb-component-entry"><button className={'pcb-component-row ' + (selection.includes(part.id) ? 'active' : '')} aria-pressed={selection.includes(part.id)} title={part.id + ' · ' + part.name} onClick={() => onPick(selection.length === 1 && selection[0] === part.id ? null : part.id)} onDoubleClick={() => placement && onFocus?.(part.id)}><code>{part.id}</code><span>{part.name}<small>{placement ? (placement.side === 'top' ? 'Top' : 'Bottom') + ' · ' + placement.rotation + '°' : 'Unplaced'}</small></span>{placement?.locked && <Lock size={12} role="img" aria-label="Position locked" style={{ flexShrink: 0, marginLeft: 'auto' }}><title>Position locked</title></Lock>}</button>{!placement ? <button className="btn sm" onClick={() => onPlace(part.id)}>Place</button> : onFocus && <button className="icon-btn sm" aria-label={'Focus component ' + part.id} title="Zoom to component" onClick={() => onFocus(part.id)}><Crosshair size={12} /></button>}</div></NavTreeItem>;
      })}
    </NavTreeGroup>; })}
    {!rows.length && <p className="pcb-note">{members.length ? 'No components match this search.' : 'This board has no assigned electrical components.'}</p>}
    <button className="btn sm ghost" onClick={onSchematic}>Add in Schematic</button><p className="pcb-note">Only this board’s components are listed. Place an assigned component to add its physical footprint.</p>
  </div>;
}
