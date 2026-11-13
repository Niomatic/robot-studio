import { Unlink } from 'lucide-react';
import type { ModuleDef, Net, PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { netColor } from '@/ui/netColor';

/** The electrical pins of a part and the net each is on. */

export function Pins({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const nets = useApp((s) => s.project!.nets);
  const netOf = (pinId: string): Net | undefined => nets.find((n) => n.nodes.some((nd) => nd.partId === part.id && nd.pinId === pinId));
  const wired = def.pins!.filter((p) => netOf(p.id)).length;
  return (
    <div className="section">
      <div className="section-title">
        Pins
        <span className="right muted">
          {wired}/{def.pins!.length} wired
        </span>
      </div>
      {def.pins!.map((pin) => {
        const net = netOf(pin.id);
        const meta = [pin.kind.replace('_', ' '), pin.voltage !== undefined ? `${pin.voltage} V` : '', pin.vmin !== undefined ? `${pin.vmin}–${pin.vmax} V` : '', ...(pin.functions ?? [])].filter(Boolean).join(' · ');
        return (
          <div className="pin-row" key={pin.id} title={meta}>
            <span className={`kind-dot kind-${pin.kind}`} />
            <span className="pid">{pin.name}</span>
            <span className={`net ${net ? '' : 'none'}`} style={net ? { color: netColor(net.name) } : undefined}>
              {net ? net.name : '—'}
            </span>
            {net ? (
              <button className="icon-btn sm" title={`Disconnect ${part.id}.${pin.id}`} onClick={() => void dispatch({ type: 'net.disconnect', pins: [{ partId: part.id, pinId: pin.id }] })}>
                <Unlink size={12} />
              </button>
            ) : (
              <span />
            )}
          </div>
        );
      })}
    </div>
  );
}
