import { Trash2, Unlink } from 'lucide-react';
import type { Net } from '@core/types';
import { dispatch } from '@/state/store';
import { TextField } from '@/ui/TextField';
import { AUTO_NET, netColor } from '@/ui/netColor';

/** One net: its name and the pins it joins. */

export function NetInspector({ net }: { net: Net }) {
  return (
    <div className="section">
      <div className="row" style={{ marginBottom: 8 }}>
        <span className="badge" style={{ color: netColor(net.name) }}>
          NET
        </span>
        <span className="grow" />
        <button className="icon-btn sm" title="Delete net (Del)" onClick={() => void dispatch({ type: 'net.remove', net: net.id })}>
          <Trash2 size={13} />
        </button>
      </div>
      <TextField value={net.name} onCommit={(name) => void dispatch({ type: 'net.rename', net: net.id, name })} />
      {AUTO_NET.test(net.name) && <div className="small muted" style={{ marginTop: 6 }}>Give the net a name and firmware constants will use it.</div>}
      <div className="section-title" style={{ marginTop: 14 }}>
        Connected pins <span className="right muted">{net.nodes.length}</span>
      </div>
      {net.nodes.map((nd) => (
        <div className="row small" key={`${nd.partId}.${nd.pinId}`} style={{ padding: '2px 0' }}>
          <span className="mono grow">
            {nd.partId}.{nd.pinId}
          </span>
          <button className="icon-btn sm" title="Disconnect" onClick={() => void dispatch({ type: 'net.disconnect', pins: [nd] })}>
            <Unlink size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
