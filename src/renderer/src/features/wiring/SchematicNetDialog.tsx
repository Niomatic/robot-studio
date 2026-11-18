import { Cable, Search, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { boardOfPart, projectBoards } from '@core/boards';
import { netPowerKind } from '@core/schematicDrawing';
import type { Net, PinRef } from '@core/types';
import { dispatch, useApp, useLookup } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * Connects one pin to a net chosen by its name (brief 166): what a power port or a net label does in Altium. The nets are
 * searched and grouped — supplies first, then signals — each saying how many pins it joins and on which boards.
 */
export function SchematicNetDialog({ pin, close }: { pin: PinRef; close(): void }) {
  const project = useApp((s) => s.project)!;
  const lookup = useLookup();
  const selectNet = useApp((s) => s.selectNet);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const boards = new Map(projectBoards(project).map((board) => [board.id, board.name]));
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase();
    return project.nets
      .filter((net) => !words || net.name.toLowerCase().includes(words))
      .map((net) => ({ net, power: netPowerKind(project, lookup, net) }))
      .sort((a, b) => (a.power === 'ground' ? 0 : a.power ? 1 : 2) - (b.power === 'ground' ? 0 : b.power ? 1 : 2) || a.net.name.localeCompare(b.net.name, undefined, { numeric: true }));
  }, [project, lookup, query]);
  const where = (net: Net) => [...new Set(net.nodes.map((node) => boardOfPart(project, node.partId)).map((id) => (id ? boards.get(id) ?? id : 'Devices')))].join(', ');
  const connect = async (net: Net) => {
    if (busy) return;
    setBusy(true);
    const result = await dispatch({ type: 'net.connect', pins: [pin], net: net.id });
    setBusy(false);
    if (result) { selectNet(net.id); close(); }
  };
  const supplies = rows.filter((row) => row.power), signals = rows.filter((row) => !row.power);
  const list = (title: string, items: typeof rows) => items.length > 0 && <>
    <div className="schematic-net-group">{title}</div>
    {items.map(({ net, power }) => <button type="button" key={net.id} className="schematic-catalog-item schematic-net-row" disabled={busy} onClick={() => void connect(net)}>
      {power ? <Zap size={15} className={power === 'ground' ? 'ground' : 'rail'} /> : <Cable size={15} />}
      <span><b>{net.name}</b><small>{net.nodes.length} pins · {where(net)}</small></span>
    </button>)}
  </>;
  return <SchematicModal title={`Connect ${pin.partId}.${pin.pinId} to a net`} description="Choose the net by its name, as a power port or a net label joins it. The sheet then draws its power symbol or its label at the pin." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); if (rows.length) void connect(rows[0].net); }}>
      <div className="schematic-dialog-body">
        <div className="schematic-catalog-search"><Search size={15} /><input data-autofocus aria-label="Search nets" placeholder="GND, 3V3, SDA …" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="schematic-catalog-list schematic-net-list" aria-label="Nets">
          {list('Supplies', supplies)}
          {list('Signals', signals)}
          {!rows.length && <p className="schematic-catalog-note">{project.nets.length ? 'No net has that name.' : 'There are no nets yet.'} A new net needs two pins: click this pin on the sheet, then the other one.</p>}
        </div>
        <p className="dialog-note">Enter joins the first net in the list.</p>
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button></footer>
    </form>
  </SchematicModal>;
}
