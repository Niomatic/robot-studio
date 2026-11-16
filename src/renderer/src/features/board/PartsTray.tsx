import { Crosshair, Lock, Search } from 'lucide-react';
import { useState } from 'react';
import type { ModuleLookup, PartInstance, Pcb } from '@core/types';

interface Props { parts: PartInstance[]; pcb: Pcb; lookup: ModuleLookup; selection: string[]; onPick(id: string): void; onPlace(id: string): void; onSchematic(): void; onFocus?(id: string): void }

/** Board membership is explicit; external devices are never silently auto-assigned. */
export function PartsTray({ parts, pcb, lookup, selection, onPick, onPlace, onSchematic, onFocus }: Props) {
  const [query, setQuery] = useState('');
  const members = parts.filter((part) => lookup(part.moduleId)?.pins?.length);
  const search = query.trim().toLocaleLowerCase();
  const rows = members.filter((part) => [part.id, part.name, lookup(part.moduleId)?.name ?? part.moduleId].some((text) => text.toLocaleLowerCase().includes(search)));
  const placed = members.filter((part) => !!pcb.placements[part.id]).length;
  return <div className="pcb-components">
    <label className="pcb-panel-search"><Search size={13} /><input aria-label="Search PCB components" placeholder="Search components…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="pcb-panel-summary"><span>{members.length} components</span><span>{placed} placed · {members.length - placed} unplaced</span></div>
    {rows.map((part) => {
      const placement = pcb.placements[part.id];
      return <div className="pcb-component-entry" key={part.id}><button className={'pcb-component-row ' + (selection.includes(part.id) ? 'active' : '')} aria-pressed={selection.includes(part.id)} title={part.id + ' · ' + part.name} onClick={() => onPick(part.id)} onDoubleClick={() => placement && onFocus?.(part.id)}><code>{part.id}</code><span>{part.name}<small>{placement ? (placement.side === 'top' ? 'Top' : 'Bottom') + ' · ' + placement.rotation + '°' : 'Unplaced'}</small></span>{placement?.locked && <Lock size={12} role="img" aria-label="Position locked" style={{ flexShrink: 0, marginLeft: 'auto' }}><title>Position locked</title></Lock>}</button>{!placement ? <button className="btn sm" onClick={() => onPlace(part.id)}>Place</button> : onFocus && <button className="icon-btn sm" aria-label={'Focus component ' + part.id} title="Zoom to component" onClick={() => onFocus(part.id)}><Crosshair size={12} /></button>}</div>;
    })}
    {!rows.length && <p className="pcb-note">{members.length ? 'No components match this search.' : 'This board has no assigned electrical components.'}</p>}
    <button className="btn sm ghost" onClick={onSchematic}>Add in Schematic</button><p className="pcb-note">Only this board’s components are listed. Place an assigned component to add its physical footprint.</p>
  </div>;
}
