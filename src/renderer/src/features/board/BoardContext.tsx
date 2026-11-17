import { ArrowUpRight, Lock, Scan, SlidersHorizontal, Trash2, Unlock, X } from 'lucide-react';
import { useState } from 'react';
import { boardById, boardLayout } from '@core/boards';
import { pcbConfiguration } from '@core/pcbConfiguration';
import type { ModuleLookup, PcbPlacement, Project } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { placementEditConflict } from './boardEditSource';
import { boardLayerName } from './layerPresentation';
import { BoardFootprintDetails } from './BoardFootprintDetails';
import { BoardCopperFields } from './BoardCopperFields';
import { pcbUnits, formatPcbLength, formatPcbValue } from '@core/pcbUnits';
import { BoardLengthInput } from './dialogs/BoardLengthInput';

interface Props { project: Project; boardId: string; lookup: ModuleLookup; partId: string | null; copperId: string | null; close(): void; setup(): void; schematic(): void; robot(): void; remove(): void; focus?(): void }

/** A compact local inspector, sharing the same part and copper records as every other view. */
export function BoardContext({ project, boardId, lookup, partId, copperId, close, setup, schematic, robot, remove, focus }: Props) {
  const pcb = boardLayout(project, boardId), config = pcbConfiguration(pcb);
  const units = pcbUnits(pcb);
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
        {def && <BoardFootprintDetails def={def} units={units} />}
        {placement && <button className="btn sm ghost" disabled={!!placement.locked} title={placement.locked ? 'Unlock position before unplacing' : undefined} onClick={remove}><Trash2 size={12} />Unplace component</button>}
      </> : copper ? <>
        <h4>{net?.name ?? copper.netId}</h4><p className="pcb-note">{trace ? 'Copper track' : 'Plated through via'} on {boardById(project, boardId).name}</p>
        {focus && <button className="btn sm" onClick={focus}><Scan size={12} />Focus selected copper</button>}
        <BoardCopperFields key={project.id + ':' + boardId + ':' + JSON.stringify(copper)} project={project} boardId={boardId} lookup={lookup} item={copper} />
        <dl><dt>Net ID</dt><dd>{copper.netId}</dd>{trace ? <><dt>Layer</dt><dd>{boardLayerName(trace.layer)}</dd><dt>Length</dt><dd>{formatPcbLength(trace.points.slice(1).reduce((sum, end, i) => sum + Math.hypot(end[0] - trace.points[i][0], end[1] - trace.points[i][1]), 0), units)}</dd><dt>Vertices</dt><dd>{trace.points.length}</dd></> : via ? <><dt>Position</dt><dd>{via.at.map((value) => formatPcbValue(value, units)).join(', ')} {units}</dd><dt>Layers</dt><dd>All {config.copperLayers.length} layers</dd>{via.stitch && <><dt>Stitching</dt><dd>{via.stitch}</dd></>}</> : null}</dl>
        <button className="btn sm" onClick={remove}><Trash2 size={12} />Remove selected copper</button>
      </> : <>
        <h4>{boardById(project, boardId).name}</h4><p className="pcb-note">One board model for 2D design, 3D review and fabrication.</p>
        <dl><dt>Outline</dt><dd>{formatPcbValue(pcb.width, units)} × {formatPcbLength(pcb.height, units)}</dd><dt>Copper layers</dt><dd>{config.stackup.copperLayers}</dd><dt>Thickness</dt><dd>{formatPcbLength(config.stackup.thickness, units)}</dd><dt>Board mounting holes</dt><dd>{config.holes.length}</dd><dt>Mask</dt><dd>{config.stackup.solderMaskColor}</dd><dt>Clearance</dt><dd>{formatPcbLength(config.rules.clearance, units)}</dd></dl>
        <button className="btn sm" onClick={setup}><SlidersHorizontal size={13} />Edit board setup</button>
        <details className="pcb-property-fold"><summary>Construction</summary><p className="pcb-note">Rectangular FR4 stack with equal dielectric gaps, plated through-hole pads and through vias. Schematic pages belonging to this board share this copper. The stack is not impedance-qualified.</p></details>
      </>}
    </div>
  </aside>;
}

function PlacementFields({ project, boardId, partId, initial }: { project: Project; boardId: string; partId: string; initial: PcbPlacement }) {
  const [draft, setDraft] = useState({ ...initial }), [busy, setBusy] = useState(false);
  const units = pcbUnits(boardLayout(project, boardId));
  const changed = JSON.stringify(draft) !== JSON.stringify(initial);
  const save = async () => {
    if (initial.locked || busy || !changed) return;
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, partId, initial);
    if (problem) return useApp.getState().toast('info', problem);
    setBusy(true);
    await dispatch({ type: 'pcb.place', projectId: project.id, boardId, partId, ...draft, expected: initial });
    setBusy(false);
  };
  const setLock = async () => {
    if (busy) return;
    const problem = placementEditConflict(useApp.getState().project, { projectId: project.id, boardId }, partId, initial);
    if (problem) return useApp.getState().toast('info', problem);
    setBusy(true);
    await dispatch({ type: 'pcb.placement.lock', projectId: project.id, boardId, partId, locked: !initial.locked, expected: initial });
    setBusy(false);
  };
  const LockIcon = initial.locked ? Lock : Unlock;
  return <form className="pcb-placement-form" onSubmit={(event) => { event.preventDefault(); void save(); }}><button type="button" className="btn sm" aria-pressed={!!initial.locked} disabled={busy} onClick={() => void setLock()}><LockIcon size={12} />{initial.locked ? 'Unlock position' : 'Lock position'}</button><div className="pcb-fields">{(['x', 'y', 'rotation'] as const).map((key) => <label className="pcb-field" key={key}><span>{key === 'rotation' ? 'Rotation · °' : key.toUpperCase() + ' · ' + units}</span>{key === 'rotation' ? <input type="number" step={90} disabled={busy || !!initial.locked} value={Number.isFinite(draft[key]) ? draft[key] : ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.valueAsNumber })} /> : <BoardLengthInput required units={units} step={.5} disabled={busy || !!initial.locked} value={draft[key]} change={(value) => setDraft((current) => ({ ...current, [key]: value }))} />}</label>)}<label className="pcb-field"><span>Mount side</span><select disabled={busy || !!initial.locked} value={draft.side} onChange={(event) => setDraft({ ...draft, side: event.target.value as 'top' | 'bottom' })}><option value="top">Top</option><option value="bottom">Bottom</option></select></label></div><button className="btn sm primary" disabled={!!initial.locked || !changed || busy || ![draft.x, draft.y, draft.rotation].every(Number.isFinite)}>{busy ? 'Applying…' : 'Apply placement'}</button></form>;
}
