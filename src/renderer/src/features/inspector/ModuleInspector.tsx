import { Plus, Trash2 } from 'lucide-react';
import type { ModuleDef } from '@core/types';
import { addModule } from '@/features/outline/Library';
import { dispatch } from '@/state/store';
import { PORT_COLORS } from '@/three/build';
import { ModuleHeader } from './sections/ModuleHeader';
import { Specs } from './sections/Specs';

/** A catalogue module that is not in the robot yet: what it is, and the button that adds it. */

export function ModuleInspector({ def }: { def: ModuleDef }) {
  const custom = def.source === 'project';
  return (
    <>
      <div className="section">
        <div className="insp-title">{def.name}</div>
        <div className="insp-sub mono">{def.id}</div>
        <ModuleHeader def={def} />
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary grow" onClick={() => void addModule(def.id)}>
            <Plus size={14} /> Add to project
          </button>
          {custom && (
            <button className="btn danger" title="Remove this custom module from the project" onClick={() => void dispatch({ type: 'module.remove', id: def.id })}>
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>
      {def.pins?.length ? (
        <div className="section">
          <div className="section-title">
            Pins <span className="right muted">{def.pins.length}</span>
          </div>
          <div className="row wrap" style={{ gap: 4 }}>
            {def.pins.map((p) => (
              <span key={p.id} className="badge" title={`${p.kind}${p.functions ? ` · ${p.functions.join(', ')}` : ''}`}>
                <span className={`kind-dot kind-${p.kind}`} style={{ marginRight: 5 }} />
                {p.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {def.ports?.length ? (
        <div className="section">
          <div className="section-title">
            Mechanical ports <span className="right muted">{def.ports.length}</span>
          </div>
          {def.ports.map((p) => (
            <div className="pin-row" key={p.id} title={p.note} style={{ gridTemplateColumns: '9px minmax(0,1fr) auto' }}>
              <span className="kind-dot" style={{ background: PORT_COLORS[p.kind] }} />
              <span className="pid">{p.id}</span>
              <span className="muted mono">
                {p.kind}
                {p.diameter !== undefined ? ` Ø${p.diameter}` : ''}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <Specs def={def} />
    </>
  );
}
