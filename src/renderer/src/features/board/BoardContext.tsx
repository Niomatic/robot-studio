import { ArrowUpRight, Scan, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleLookup, PcbPlacement, Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { placementEditConflict } from './boardEditSource';
import { boardLayerName } from './layerPresentation';
import { BoardFootprintDetails } from './BoardFootprintDetails';

interface Props { project: Project; boardId: string; lookup: ModuleLookup; partId: string | null; copperId: string | null; close(): void; setup(): void; schematic(): void; robot(): void; remove(): void; focus?(): void }

/** A compact local inspector, sharing the same part and copper records as every other view. */
export function BoardContext({ project, boardId, lookup, partId, copperId, close, setup, schematic, robot, remove, focus }: Props) {
  const pcb = boardLayout(project, boardId), config = pcbConfiguration(pcb);
  const part = project.parts.find((item) => item.id === partId), def = part && lookup(part.moduleId);
  const trace = pcb.traces.find((item) => item.id === copperId), via = pcb.vias.find((item) => item.id === copperId), copper = trace ?? via;
  const net = project.nets.find((item) => item.id === copper?.netId), placement = part && pcb.placements[part.id];
  return <aside className="pcb-context">
    <header><div><small>Properties</small><h3>{part ? 'Component' : trace ? 'Track' : via ? 'Via' : 'Board'} · {part?.id ?? copper?.id ?? boardId}</h3></div><button className="icon-btn" aria-label="Close PCB properties" onClick={close}><X size={15} /></button></header>
    <div className="pcb-context-scroll">
      {part ? <>
        <h4>{part.name}</h4><p className="pcb-note">{def?.name ?? part.moduleId}</p>
        <div className="pcb-context-links">{focus && placement && <button className="btn sm" onClick={focus}><Scan size={12} />Focus</button>}<button className="btn sm" onClick={schematic}><ArrowUpRight size={12} />Schematic</button><button className="btn sm" onClick={robot}><ArrowUpRight size={12} />Robot</button></div>
        {placement ? <PlacementFields key={project.id + ':' + boardId + ':' + part.id + ':' + JSON.stringify(placement)} project={project} boardId={boardId} partId={part.id} initial={placement} /> : <p className="pcb-note">Assigned to this board, awaiting placement. Choose Place in Components.</p>}
        {def && <BoardFootprintDetails def={def} />}
        {placement && <button className="btn sm ghost" onClick={remove}><Trash2 size={12} />Unplace component</button>}
      </> : copper ? <>
        <h4>{net?.name ?? copper.netId}</h4><p className="pcb-note">{trace ? 'Copper track' : 'Plated through via'} on {boardById(project, boardId).name}</p>
        {focus && <button className="btn sm" onClick={focus}><Scan size={12} />Focus selected copper</button>}
        <dl><dt>Net ID</dt><dd>{copper.netId}</dd>{trace ? <><dt>Layer</dt><dd>{boardLayerName(trace.layer)}</dd><dt>Width</dt><dd>{trace.width} mm</dd><dt>Vertices</dt><dd>{trace.points.length}</dd></> : via ? <><dt>Diameter / drill</dt><dd>{via.diameter} / {via.drill} mm</dd><dt>Position</dt><dd>{via.at.join(', ')} mm</dd><dt>Layers</dt><dd>All {config.copperLayers.length} layers</dd></> : null}</dl>
        <button className="btn sm" onClick={remove}><Trash2 size={12} />Remove selected copper</button>
      </> : <>
        <h4>{boardById(project, boardId).name}</h4><p className="pcb-note">One board model for 2D design, 3D review and fabrication.</p>
        <dl><dt>Outline</dt><dd>{pcb.width} × {pcb.height} mm</dd><dt>Copper layers</dt><dd>{config.stackup.copperLayers}</dd><dt>Thickness</dt><dd>{config.stackup.thickness} mm</dd><dt>Board mounting holes</dt><dd>{config.holes.length}</dd><dt>Mask</dt><dd>{config.stackup.solderMaskColor}</dd><dt>Clearance</dt><dd>{config.rules.clearance} mm</dd></dl>
        <button className="btn sm" onClick={setup}><SlidersHorizontal size={13} />Edit board setup</button>
        <details className="pcb-property-fold"><summary>Construction</summary><p className="pcb-note">Rectangular FR4 stack with equal dielectric gaps, plated through-hole pads and through vias. Schematic pages belonging to this board share this copper. The stack is not impedance-qualified.</p></details>
      </>}
    </div>
  </aside>;
}

function PlacementFields({ project, boardId, partId, initial }: { project: Project; boardId: string; partId: string; initial: PcbPlacement }) {
  const [draft, setDraft] = useState({ ...initial }), [busy, setBusy] = useState(false);
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  const save = async () => {
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, partId, initial);
    if (problem) return useApp.getState().toast('info', problem);
    setBusy(true);
    await dispatch({ type: 'pcb.place', projectId: project.id, boardId, partId, ...draft, expected: initial });
    setBusy(false);
  };
  return <form className="pcb-placement-form" onSubmit={(event) => { event.preventDefault(); void save(); }}><div className="pcb-fields">{(['x', 'y', 'rotation'] as const).map((key) => <label className="pcb-field" key={key}><span>{key === 'rotation' ? 'Rotation · °' : key.toUpperCase() + ' · mm'}</span><input type="number" step={key === 'rotation' ? 90 : .5} value={Number.isFinite(draft[key]) ? draft[key] : ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.valueAsNumber })} /></label>)}<label className="pcb-field"><span>Mount side</span><select value={draft.side} onChange={(event) => setDraft({ ...draft, side: event.target.value as 'top' | 'bottom' })}><option value="top">Top</option><option value="bottom">Bottom</option></select></label></div><button className="btn sm primary" disabled={!changed || busy || ![draft.x, draft.y, draft.rotation].every(Number.isFinite)}>{busy ? 'Applying…' : 'Apply placement'}</button></form>;
}
