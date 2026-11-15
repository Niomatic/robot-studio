import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { netTitle, type NetView } from '@/features/wiring/wiringModel';

interface NetListProps {
  views: Pick<NetView, 'net' | 'color' | 'supply'>[];
  selected: string | null;
  onPick(netId: string): void;
  onHover(netId: string | null): void;
}

/**
 * Every connection of the robot by name — power first, then signals. Pointing at one
 * lights it up on the sheet; clicking selects it (its pins are in its Details, asked for from the dock).
 */
export function NetList({ views, selected, onPick, onHover }: NetListProps) {
  const [open, setOpen] = useState(true);
  if (!views.length) return null;
  const groups = [
    { title: 'Power', nets: views.filter((v) => v.supply) },
    { title: 'Signals', nets: views.filter((v) => !v.supply) },
  ].filter((g) => g.nets.length);
  return (
    <div className="tray net-list">
      <button className="panel-head tray-head" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        Connections
        <span className="count">{views.length}</span>
      </button>
      {open && (
        <div className="tray-list" onPointerLeave={() => onHover(null)}>
          {groups.map((group) => (
            <div key={group.title}>
              <div className="net-group">{group.title}</div>
              {group.nets.map(({ net, color }) => (
                <button key={net.id} className={`tree-item ${selected === net.id ? 'selected' : ''}`} onPointerEnter={() => onHover(net.id)} onFocus={() => onHover(net.id)} onBlur={() => onHover(null)} onClick={() => onPick(net.id)}>
                  <span className="net-dot" style={{ background: color }} />
                  <span className="name">{netTitle(net)}</span>
                  <span className="ref">{net.nodes.length}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
