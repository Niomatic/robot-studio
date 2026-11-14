import { ArrowUpRight, Trash2, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Net } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { SchematicModal } from '@/features/wiring/SchematicModal';
import { showSchematicPart } from '@/features/wiring/showSchematicPart';
import { AUTO_NET, netColor } from '@/ui/netColor';

/** One net: its name and the pins it joins. */

export function NetInspector({ net }: { net: Net }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(net.name);
  const projectId = useApp((state) => state.project?.id);
  useEffect(() => { setRenaming(false); }, [projectId, net.id]);
  return (
    <><div className="section">
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="badge" style={{ color: netColor(net.name) }}>
          NET
        </span>
        <span className="grow" />
        <button className="icon-btn sm" title="Delete net (Del)" onClick={() => void dispatch({ type: 'net.remove', net: net.id })}>
          <Trash2 size={13} />
        </button>
      </div>
      <div className="row"><strong className="mono grow">{net.name}</strong><button className="btn sm" onClick={() => { setName(net.name); setRenaming(true); }}>Rename</button></div>
      {AUTO_NET.test(net.name) && <div className="small muted" style={{ marginTop: 6 }}>Give the net a name and firmware constants will use it.</div>}
      <div className="section-title" style={{ marginTop: 14 }}>
        Connected pins <span className="right muted">{net.nodes.length}</span>
      </div>
      {net.nodes.map((nd) => (
        <div className="row small" key={`${nd.partId}.${nd.pinId}`} style={{ padding: '2px 0' }}>
          <span className="mono grow">
            {nd.partId}.{nd.pinId}
          </span>
          <button className="icon-btn sm" title={`Open schematic for ${nd.partId}`} onClick={() => showSchematicPart(nd.partId)}><ArrowUpRight size={13} /></button>
          <button className="icon-btn sm" title="Disconnect" onClick={() => void dispatch({ type: 'net.disconnect', pins: [nd] })}>
            <Unlink size={12} />
          </button>
        </div>
      ))}
    </div>{renaming && <SchematicModal title="Rename net" description="The same net name is used across every board, sheet and device." close={() => setRenaming(false)}><form onSubmit={async (event) => { event.preventDefault(); if (await dispatch({ type: 'net.rename', net: net.id, name: name.trim() })) setRenaming(false); }}><div className="schematic-add-fields"><label htmlFor="schematic-net-name">Net name</label><input id="schematic-net-name" data-autofocus required value={name} onChange={(event) => setName(event.target.value)} /></div><footer><button type="button" className="btn" onClick={() => setRenaming(false)}>Cancel</button><button className="btn primary" disabled={!name.trim()}>Save name</button></footer></form></SchematicModal>}</>
  );
}
