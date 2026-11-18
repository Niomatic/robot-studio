import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { parseStandardId } from '@core/library/standard';
import { dispatch, useApp } from '@/state/store';
import { StandardPartPicker } from '@/features/library/StandardPartPicker';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * Changes a standard resistor's, capacitor's or inductor's value, rating or package in place (brief 166): the same picker
 * as Add, opened on the part as it is. The part keeps its designator, its connections and its places.
 */
export function SchematicValueDialog({ partId, close }: { partId: string; close(): void }) {
  const part = useApp((s) => s.project!.parts.find((item) => item.id === partId));
  const current = part ? parseStandardId(part.moduleId) : null;
  const [moduleId, setModuleId] = useState<string | null>(part?.moduleId ?? null);
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    if (!part || !moduleId || busy) return;
    if (moduleId === part.moduleId) { close(); return; }
    setBusy(true);
    const result = await dispatch({ type: 'part.swap', id: part.id, moduleId });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal wide title={`Change ${partId}`} description="Another value, rating or package for this part. It keeps its designator, its connections and where it stands on the sheet, the board and in 3D." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void apply(); }}>
      <div className="schematic-dialog-body">
        {part && current ? <StandardPartPicker family={current.spec.family} initial={part.moduleId} onChange={setModuleId} /> : <p className="dialog-note">{part ? `${partId} is not a standard component: change it from the catalogue.` : 'This part was removed while the dialog was open.'}</p>}
        {part && current && <div className="dialog-callout"><RefreshCw size={15} /><span>A new package changes its footprint on the board: copper that ran to its pads stays, and the board's checks say where it no longer meets them.</span></div>}
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!part || !current || !moduleId || busy}>{busy ? 'Changing…' : moduleId === part?.moduleId ? 'Keep it' : 'Change'}</button></footer>
    </form>
  </SchematicModal>;
}
