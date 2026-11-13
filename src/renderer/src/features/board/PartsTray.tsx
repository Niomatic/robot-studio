import { ChevronDown, ChevronRight, LayoutGrid } from 'lucide-react';
import { useState } from 'react';
import type { PartInstance, Pcb } from '@core/types';
import { dispatch } from '@/state/store';

/**
 * The wired parts that are not on this board — servos, the battery and whatever else is
 * joined by cables. Folded away once the board has parts: most of them are meant to stay off it.
 */
export function PartsTray({ parts, pcb }: { parts: PartInstance[]; pcb: Pcb }) {
  const empty = Object.keys(pcb.placements).length === 0;
  const [open, setOpen] = useState(empty);
  if (!parts.length) return null;
  return (
    <div className="tray">
      <button className="panel-head tray-head" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        Not on this board
        <span className="count">{parts.length}</span>
      </button>
      {open && (
        <>
          <div className="tray-list">
            {parts.map((p) => (
              <div key={p.id} className="tree-item" title="Click to put it at the centre of the board" onClick={() => void dispatch({ type: 'pcb.place', partId: p.id, x: pcb.width / 2, y: pcb.height / 2 })}>
                <span className="ref">{p.id}</span>
                <span className="name">{p.name}</span>
              </div>
            ))}
          </div>
          <button className="btn ghost sm tray-all" onClick={() => void dispatch({ type: 'pcb.autoplace' })}>
            <LayoutGrid size={13} /> Place them all in rows
          </button>
        </>
      )}
    </div>
  );
}
