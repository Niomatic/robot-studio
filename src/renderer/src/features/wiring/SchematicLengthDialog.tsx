import { Ruler } from 'lucide-react';
import { useState } from 'react';
import { boardLayout } from '@core/boards';
import { pairOf, withLength } from '@core/schematicDirectives';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * A net's length target, set from its wire (brief 166, S3): the board's routing rule the PCB's tuning reads — a paired net's
 * length is its pair's. Stored with the guard of what it was, as Board setup stores it.
 */
export function SchematicLengthDialog({ boardId, netId, close }: { boardId: string; netId: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const net = project.nets.find((item) => item.id === netId);
  const routing = boardLayout(project, boardId).routing;
  const pair = pairOf(routing, netId);
  const saved = pair ? routing?.pairTargets.find((item) => item.pairId === pair.id)?.length : routing?.lengthTargets.find((item) => item.netId === netId);
  const [target, setTarget] = useState(saved ? String(saved.target) : '');
  const [tolerance, setTolerance] = useState(saved ? String(saved.tolerance) : '1');
  const [busy, setBusy] = useState(false);
  const length = Number(target), spread = Number(tolerance);
  const valid = target.trim() !== '' && Number.isFinite(length) && length > 0 && length <= 100_000 && Number.isFinite(spread) && spread >= 0 && spread <= 1000;
  const store = async (value: { target: number; tolerance: number } | null) => {
    if (busy) return;
    setBusy(true);
    const result = await dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { routing: withLength(routing, netId, value) }, expected: { routing: routing ?? null } });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal title="Length target" description={pair ? `Pair ${pair.name}: the length both its halves are tuned to.` : `How long ${net?.name ?? 'this net'} is routed on its board — the PCB's length tuning works to it.`} close={close}>
    <form onSubmit={(event) => { event.preventDefault(); if (valid) void store({ target: length, tolerance: spread }); }}>
      <div className="schematic-dialog-body">
        {!net ? <p className="dialog-note">This connection was removed while the dialog was open.</p> : <>
          <div className="schematic-add-pair">
            <div><label htmlFor="schematic-length-target">Length · mm</label><input id="schematic-length-target" data-autofocus inputMode="decimal" value={target} placeholder="50" onChange={(event) => setTarget(event.target.value)} /></div>
            <div><label htmlFor="schematic-length-tolerance">Tolerance · ± mm</label><input id="schematic-length-tolerance" inputMode="decimal" value={tolerance} onChange={(event) => setTolerance(event.target.value)} /></div>
          </div>
          <div className="dialog-callout"><Ruler size={15} /><span>A routing rule of the board: the PCB's Tune length works to it, and the sheet writes it on the wire. The track is not lengthened by itself.</span></div>
        </>}
      </div>
      <footer>
        {saved && <button type="button" className="btn" style={{ marginRight: 'auto' }} disabled={busy} onClick={() => void store(null)}>Remove the target</button>}
        <button type="button" className="btn" onClick={close}>Cancel</button>
        <button className="btn primary" disabled={!net || !valid || busy}>{busy ? 'Saving…' : 'Save'}</button>
      </footer>
    </form>
  </SchematicModal>;
}
