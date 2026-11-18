import { Rows4, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BUS_MEMBER_NAME, MAX_BUS_NETS } from '@core/schematicBuses';
import { netPowerKind } from '@core/schematicDrawing';
import { boardSheets, projectForSchematicSheet } from '@core/schematicSheets';
import type { Vec2 } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/** What the members' names share at their start, as a bus is usually called (DATA from DATA0 … DATA7). */
function commonStart(names: string[]): string {
  if (!names.length) return '';
  let start = names[0];
  for (const name of names) while (!name.startsWith(start)) start = start.slice(0, -1);
  return start.replace(/[_\d.+-]+$/, '');
}

/**
 * A bus's name and members (brief 166, S3b): the nets of this page it carries, chosen from a list — not supplies, not nets on
 * another bus of the page. Opened when a bus's line has been drawn, and from a bus's right-click.
 */
export function SchematicBusDialog({ boardId, sheetId, id, points, close }: { boardId: string; sheetId: string; id?: string; points?: Vec2[]; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const page = boardSheets(project, boardId).find((sheet) => sheet.id === sheetId);
  const bus = id ? page?.buses?.find((item) => item.id === id) : undefined;
  const candidates = useMemo(() => {
    const onPage = new Set(projectForSchematicSheet(project, boardId, sheetId).parts.map((part) => part.id));
    const elsewhere = new Map((page?.buses ?? []).filter((item) => item.id !== id).flatMap((item) => item.nets.map((net) => [net, item.name] as const)));
    return project.nets.filter((net) => net.nodes.some((node) => onPage.has(node.partId)) && !netPowerKind(project, lookup, net))
      .map((net) => ({ net, why: elsewhere.has(net.id) ? `On bus ${elsewhere.get(net.id)}` : !BUS_MEMBER_NAME.test(net.name) ? 'Its name has a space or a brace: rename it first' : '' }))
      .sort((a, b) => a.net.name.localeCompare(b.net.name, undefined, { numeric: true }));
  }, [project, lookup, boardId, sheetId, id, page]);
  const [chosen, setChosen] = useState<string[]>(bus?.nets ?? []);
  const [name, setName] = useState(bus?.name ?? '');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const named = name.trim() || commonStart(candidates.filter((item) => chosen.includes(item.net.id)).map((item) => item.net.name)) || 'BUS';
  const shown = candidates.filter((item) => !query || item.net.name.toLowerCase().includes(query.toLowerCase()));
  const toggle = (netId: string) => setChosen((now) => (now.includes(netId) ? now.filter((item) => item !== netId) : now.length < MAX_BUS_NETS ? [...now, netId] : now));
  const save = async () => {
    if (busy || !chosen.length || (!bus && !points)) return;
    setBusy(true);
    // Members in the order a reader counts them: by name, numbers as numbers.
    const nets = candidates.filter((item) => chosen.includes(item.net.id)).map((item) => item.net.id);
    const result = await dispatch({ type: 'schematic.bus.set', boardId, sheetId, ...(bus ? { id: bus.id } : { points }), name: named, nets });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal title={bus ? `Bus ${bus.name}` : 'New bus'} description="The nets this bus carries: on this page each of them reaches the bus through an entry with its name, instead of a wire to its other pins. Nothing is connected or disconnected." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body">
        <label htmlFor="schematic-bus-name">Name</label>
        <input id="schematic-bus-name" data-autofocus maxLength={40} value={name} placeholder={named} onChange={(event) => setName(event.target.value)} />
        <label htmlFor="schematic-bus-search">Nets · {chosen.length} chosen</label>
        <div className="schematic-bus-search"><Search size={13} /><input id="schematic-bus-search" value={query} placeholder="Find a net" onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="schematic-bus-nets" role="group" aria-label="Nets of the bus">
          {!shown.length && <p className="dialog-note">{candidates.length ? 'No net of this page has that name.' : 'This page has no net a bus can carry: connect some pins first.'}</p>}
          {shown.map(({ net, why }) => <label key={net.id} className={'schematic-bus-net' + (why ? ' off' : '')} title={why || undefined}>
            <input type="checkbox" disabled={!!why} checked={chosen.includes(net.id)} onChange={() => toggle(net.id)} />
            <span>{net.name}</span>{why && <small>{why}</small>}
          </label>)}
        </div>
        <div className="dialog-callout"><Rows4 size={15} /><span>KiCad gets the bus, its entries and the label <b>{named}{'{'}{candidates.filter((item) => chosen.includes(item.net.id)).map((item) => item.net.name).join(' ')}{'}'}</b>.</span></div>
      </div>
      <footer>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={!chosen.length || busy || (!bus && !points)}>{busy ? 'Saving…' : bus ? 'Save' : 'Draw the bus'}</button>
      </footer>
    </form>
  </SchematicModal>;
}
