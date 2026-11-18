import { Frame } from 'lucide-react';
import { useState } from 'react';
import { PAPER_NAMES, PAPERS, type Paper } from '@core/schematicFrame';
import { boardSheets } from '@core/schematicSheets';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/**
 * A page's drawing frame and the title block (brief 166, S2): whether the page has a frame, on which paper, upright or not —
 * placed round what the page draws — and what every page's title block says: company, revision, who drew it.
 */
export function SchematicFrameDialog({ boardId, sheetId, close }: { boardId: string; sheetId: string; close(): void }) {
  const project = useApp((s) => s.project)!;
  const page = boardSheets(project, boardId).find((sheet) => sheet.id === sheetId);
  // Asked for from "Frame and title block…", the page is most likely to get a frame: the box starts ticked.
  const [framed, setFramed] = useState(true);
  const [paper, setPaper] = useState<Paper | 'fit'>(page?.frame?.paper ?? 'fit');
  const [portrait, setPortrait] = useState(!!page?.frame?.portrait);
  const [company, setCompany] = useState(project.titleBlock?.company ?? '');
  const [revision, setRevision] = useState(project.titleBlock?.revision ?? '');
  const [drawnBy, setDrawnBy] = useState(project.titleBlock?.drawnBy ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!page || busy) return;
    setBusy(true);
    // The frame is placed round the page again whenever it is saved here: it holds what the page draws now.
    const result = await dispatch({ type: 'schematic.frame.set', boardId, sheetId, frame: framed ? { ...(paper === 'fit' ? {} : { paper }), portrait } : null, titleBlock: { company, revision, drawnBy } });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal title="Page frame and title block" description="A border of a paper size round what this page draws, with zones and a title block that says what the page is — as a printed schematic has." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body">
        {!page ? <p className="dialog-note">This page was removed while the dialog was open.</p> : <>
          <label className="schematic-check"><input type="checkbox" checked={framed} onChange={(event) => setFramed(event.target.checked)} />Draw a frame on this page</label>
          <div className="schematic-add-pair">
            <div><label htmlFor="schematic-frame-paper">Paper</label><select id="schematic-frame-paper" disabled={!framed} value={paper} onChange={(event) => setPaper(event.target.value as Paper | 'fit')}><option value="fit">The smallest that holds the page</option>{PAPER_NAMES.map((name) => <option key={name} value={name}>{name} · {PAPERS[name][0]} × {PAPERS[name][1]} mm</option>)}</select></div>
            <div><label htmlFor="schematic-frame-way">Way round</label><select id="schematic-frame-way" disabled={!framed} value={portrait ? 'portrait' : 'landscape'} onChange={(event) => setPortrait(event.target.value === 'portrait')}><option value="landscape">Landscape</option><option value="portrait">Upright</option></select></div>
          </div>
          <h4 className="schematic-frame-heading">Title block of every page</h4>
          <div className="schematic-add-pair">
            <div><label htmlFor="schematic-title-company">Company</label><input id="schematic-title-company" maxLength={80} value={company} onChange={(event) => setCompany(event.target.value)} /></div>
            <div><label htmlFor="schematic-title-revision">Revision</label><input id="schematic-title-revision" maxLength={80} value={revision} placeholder="A" onChange={(event) => setRevision(event.target.value)} /></div>
          </div>
          <label htmlFor="schematic-title-drawn">Drawn by</label><input id="schematic-title-drawn" maxLength={80} value={drawnBy} onChange={(event) => setDrawnBy(event.target.value)} />
          <div className="dialog-callout"><Frame size={15} /><span>The title block also says the robot, the board, the page and its number, and the date the page was last edited. In the KiCad export every page's title block says the same.</span></div>
        </>}
      </div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!page || busy}>{busy ? 'Saving…' : 'Save'}</button></footer>
    </form>
  </SchematicModal>;
}
