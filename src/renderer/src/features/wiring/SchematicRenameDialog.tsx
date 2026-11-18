import { useState } from 'react';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';

/** Renames a connection (a net) from its right-click menu. */
export function SchematicRenameDialog({ netId, close }: { netId: string; close(): void }) {
  const net = useApp((s) => s.project!.nets.find((item) => item.id === netId));
  const [name, setName] = useState(net?.name ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!net || !name.trim() || busy) return;
    if (name.trim() === net.name) { close(); return; }
    setBusy(true);
    const result = await dispatch({ type: 'net.rename', net: net.id, name: name.trim() });
    setBusy(false);
    if (result) close();
  };
  return <SchematicModal title="Rename connection" description="Its pins stay connected; a label on any page shows the new name." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="schematic-dialog-body">{net ? <><label htmlFor="schematic-net-name">Name</label><input id="schematic-net-name" data-autofocus autoFocus required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></> : <p className="dialog-note">This connection was removed while the dialog was open.</p>}</div>
      <footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={!net || !name.trim() || busy}>{busy ? 'Saving…' : 'Rename'}</button></footer>
    </form>
  </SchematicModal>;
}
