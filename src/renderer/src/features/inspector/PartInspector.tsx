import { Copy, Trash2 } from 'lucide-react';
import type { ModuleDef, PartInstance } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { TextField } from '@/ui/TextField';
import { assemblyLabel } from './AssemblyInspector';
import { BelongsTo } from './sections/BelongsTo';
import { Disclosure } from './sections/Disclosure';
import { Mating } from './sections/Mating';
import { ModuleHeader } from './sections/ModuleHeader';
import { Motion } from './sections/Motion';
import { PickedFace } from './sections/PickedFace';
import { Pins } from './sections/Pins';
import { Specs } from './sections/Specs';
import { Transform } from './sections/Transform';

/** How many of a part's pins are wired, with the way to the wiring view. */
function Wiring({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const nets = useApp((s) => s.project!.nets);
  const setWorkspace = useApp((s) => s.setWorkspace);
  const wired = def.pins!.filter((pin) => nets.some((n) => n.nodes.some((nd) => nd.partId === part.id && nd.pinId === pin.id))).length;
  return (
    <div className="section">
      <div className="section-title">
        Wiring
        <a className="link right" onClick={() => setWorkspace('schematic')}>
          Open wiring
        </a>
      </div>
      <p className="desc" style={{ margin: 0 }}>
        {wired === 0 ? `None of its ${def.pins!.length} pins is wired yet.` : `${wired} of its ${def.pins!.length} pins ${wired === 1 ? 'is' : 'are'} wired.`}
      </p>
    </div>
  );
}

/**
 * A part of the robot. On top what anyone needs — what it is, how it moves, how it is
 * wired or made; the numbers, ports and pins are under Details.
 */
export function PartInspector({ part, def }: { part: PartInstance; def: ModuleDef }) {
  const project = useApp((s) => s.project)!;
  return (
    <>
      <div className="section">
        <div className="row" style={{ marginBottom: 8 }}>
          <span className="badge accent">{part.id}</span>
          <span className="insp-sub grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {part.assemblyId ? assemblyLabel(project, part.assemblyId) : 'Robot'}
          </span>
          <button className="icon-btn sm" title="Duplicate (Ctrl+D)" onClick={() => void dispatch({ type: 'part.duplicate', id: part.id })}>
            <Copy size={13} />
          </button>
          <button className="icon-btn sm" title="Delete (Del)" onClick={() => void dispatch({ type: 'part.remove', ids: [part.id] })}>
            <Trash2 size={13} />
          </button>
        </div>
        <TextField value={part.name} onCommit={(name) => void dispatch({ type: 'part.update', id: part.id, patch: { name } })} />
        {def.name !== part.name && (
          <div className="insp-sub" style={{ marginTop: 6 }}>
            {def.name}
          </div>
        )}
        <ModuleHeader def={def} />
      </div>
      <Motion part={part} />
      <PickedFace part={part} def={def} />
      {def.pins?.length ? <Wiring part={part} def={def} /> : null}
      {def.manufacturing?.note && (
        <div className="section">
          <div className="section-title">How to make it</div>
          <p className="desc" style={{ margin: 0 }}>
            {def.manufacturing.note}
          </p>
        </div>
      )}
      <Disclosure title="Details" hint="place, ports, pins, data sheet">
        <div className="section">
          <BelongsTo part={part} />
        </div>
        <Transform part={part} />
        {def.ports?.length ? <Mating part={part} def={def} /> : null}
        {def.pins?.length ? <Pins part={part} def={def} /> : null}
        <Specs def={def} />
      </Disclosure>
    </>
  );
}
