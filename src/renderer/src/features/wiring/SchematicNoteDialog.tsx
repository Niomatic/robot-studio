import { StickyNote, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { MAX_NOTE_TEXT } from '@core/schematicNotes';
import { boardSheets } from '@core/schematicSheets';
import type { Vec2 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/** Writes a note on a page (brief 166), or changes one: its text, with or without a frame. Ctrl+Enter saves. */
export function SchematicNoteDialog({ boardId, sheetId, id, at, close }: { boardId: string; sheetId: string; id?: string; at?: Vec2; close(): void }) {
  const project = useApp((s) => s.project)!;
  const note = id ? boardSheets(project, boardId).find((sheet) => sheet.id === sheetId)?.notes?.find((item) => item.id === id) : undefined;
  const [text, setText] = useState(note?.text ?? '');
  const [frame, setFrame] = useState(!!note?.frame);
  const [busy, setBusy] = useState(false);
  const gone = !!id && !note;
  const save = async () => {
    if (!text.trim() || busy || gone) return;
    setBusy(true);
    const result = await dispatch(id ? { type: 'schematic.note.set', boardId, sheetId, id, text, frame } : { type: 'schematic.note.set', boardId, sheetId, x: at?.[0] ?? 0, y: at?.[1] ?? 0, text, frame });
    setBusy(false);
    if (result) close();
  };
  const remove = async () => {
    if (!id || busy) return;
    if (await dispatch({ type: 'schematic.note.remove', boardId, sheetId, ids: [id] })) close();
  };
  return <SchematicModal title={id ? 'Edit note' : 'Write a note'} description="Text on the page beside the circuit: what a block does, a jumper's setting, which parts sit close together. It connects nothing." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body">
        {gone ? <p className="dialog-note">This note was removed while the dialog was open.</p> : <>
          <label htmlFor="schematic-note-text">Text</label>
          <textarea id="schematic-note-text" className="schematic-note-text" data-autofocus autoFocus rows={6} maxLength={MAX_NOTE_TEXT} value={text} placeholder={'Decoupling: place C1 and C2 within 3 mm of U1.\nA new line starts a new line on the page.'}
            onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void save(); } }} />
          <label className="schematic-check"><input type="checkbox" checked={frame} onChange={(event) => setFrame(event.target.checked)} />Draw a frame round it</label>
          <div className="dialog-callout"><StickyNote size={15} /><span>Drag a note to move it; a double-click opens it here again. It is written into the KiCad schematic as text.</span></div>
        </>}
      </div>
      <footer>{id && !gone && <button type="button" className="btn danger" onClick={() => void remove()}><Trash2 size={14} />Delete</button>}<button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!text.trim() || busy || gone}>{busy ? 'Saving…' : id ? 'Save note' : 'Write note'}</button></footer>
    </form>
  </SchematicModal>;
}
