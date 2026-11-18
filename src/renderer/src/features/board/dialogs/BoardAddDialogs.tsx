import { useMemo, useState } from 'react';
import { boardLayout, projectForBoard } from '@core/boards';
import { clearanceHoles } from '@core/library/fasteners';
import { pcbConfiguration, type PcbMountingHole } from '@core/pcbConfiguration';
import { pcbNetRules } from '@core/pcbNetRules';
import { pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, Project, Vec2 } from '@core/types';
import { dispatch, useApp } from '@/state/store';
import { BoardLengthInput } from './BoardLengthInput';
import { PcbModal } from './PcbModal';

/**
 * What the board's right-click adds that a schematic does not have (brief 159): a via where the pointer was, on a net
 * chosen here, and a mounting hole — sized for a screw by ISO 273, or to a diameter. Each is one guarded Undo step.
 */

interface ViaProps { project: Project; boardId: string; lookup: ModuleLookup; at: Vec2; netId?: string | null; close(): void }

export function AddViaDialog({ project, boardId, lookup, at, netId, close }: ViaProps) {
  const local = useMemo(() => projectForBoard(project, boardId), [project, boardId]), units = pcbUnits(boardLayout(project, boardId));
  // A via joins copper of a net that has a pin on this board.
  const nets = local.nets.filter((net) => net.nodes.some((node) => local.pcb.placements[node.partId]));
  const [net, setNet] = useState(nets.find((item) => item.id === netId)?.id ?? nets.find((item) => /^gnd$/i.test(item.name))?.id ?? nets[0]?.id ?? '');
  const rules = net ? pcbNetRules(local, lookup, net) : null;
  const [x, setX] = useState(at[0]), [y, setY] = useState(at[1]);
  const [size, setSize] = useState<{ drill: number; diameter: number } | null>(null);
  const drill = size?.drill ?? rules?.viaDrill ?? .4, diameter = size?.diameter ?? rules?.viaDiameter ?? .8;
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const single = pcbConfiguration(local.pcb).copperLayers.length === 1;
  const save = async () => {
    if (busy || !net) return;
    if (useApp.getState().project?.id !== project.id) { setError('The project changed. Reopen this dialog.'); return; }
    setBusy(true); setError('');
    const name = local.nets.find((item) => item.id === net)!.name;
    const result = await dispatch({ type: 'pcb.via.add', projectId: project.id, boardId, net: name, at: [x, y], drill, diameter } as never);
    setBusy(false);
    if (result) close();
  };
  return <PcbModal narrow title="Add a via" description="A plated hole that joins a net's copper through every layer of the board." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}><div className="pcb-dialog-body">
      {single ? <p className="pcb-form-error" role="alert">A single-sided board has no vias: its copper is one layer.</p> : !nets.length ? <p className="pcb-form-error" role="alert">No net has a placed pin on this board yet: place its parts first.</p> : <>
        <label className="pcb-field"><span>Net</span><select data-autofocus value={net} onChange={(event) => { setNet(event.target.value); setSize(null); }}>{nets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <div className="pcb-fields">
          <label className="pcb-field"><span>X · {units}</span><BoardLengthInput units={units} min={0} max={local.pcb.width} value={x} change={setX} /></label>
          <label className="pcb-field"><span>Y · {units}</span><BoardLengthInput units={units} min={0} max={local.pcb.height} value={y} change={setY} /></label>
        </div>
        <div className="pcb-fields">
          <label className="pcb-field"><span>Diameter · {units}</span><BoardLengthInput units={units} min={.4} max={5} value={diameter} change={(value) => setSize({ drill, diameter: value })} /></label>
          <label className="pcb-field"><span>Drill · {units}</span><BoardLengthInput units={units} min={.2} max={4.8} value={drill} change={(value) => setSize({ drill: value, diameter })} /></label>
        </div>
        <p className="pcb-note">{rules?.classId ? `Sized by the net class of ${local.nets.find((item) => item.id === net)?.name}.` : 'Sized by the board\'s via rule.'} The board's checks mark it if it comes too close to other copper.</p>
      </>}
      {error && <p className="pcb-form-error" role="alert">{error}</p>}
    </div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || single || !net || !(diameter - drill >= .2 - 1e-9)}>{busy ? 'Adding…' : 'Add via'}</button></footer></form>
  </PcbModal>;
}

interface TestPointProps { project: Project; boardId: string; at: Vec2; netId?: string | null; close(): void }

/** A test point where the right-click was (brief 159): a land of the board's copper on a net, for a probe — added, wired and placed as one Undo step. */
export function AddTestPointDialog({ project, boardId, at, netId, close }: TestPointProps) {
  const local = useMemo(() => projectForBoard(project, boardId), [project, boardId]), units = pcbUnits(boardLayout(project, boardId));
  const nets = local.nets.filter((net) => net.nodes.some((node) => local.pcb.placements[node.partId]));
  const [net, setNet] = useState(nets.find((item) => item.id === netId)?.id ?? nets[0]?.id ?? '');
  const [kind, setKind] = useState<'smd' | 'tht'>('smd'), [side, setSide] = useState<'top' | 'bottom'>('top');
  const [x, setX] = useState(at[0]), [y, setY] = useState(at[1]), [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy || !net) return;
    setBusy(true);
    const result = await dispatch({ type: 'pcb.testpoint.add', projectId: project.id, boardId, net, at: [x, y], kind, side } as never);
    setBusy(false);
    if (result) close();
  };
  return <PcbModal narrow title="Add a test point" description="A land of the board's own copper on a net, for a probe or a pogo pin: nothing to buy, made with the board. It is in the IPC-D-356 netlist a bare board is tested by." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}><div className="pcb-dialog-body">
      {!nets.length ? <p className="pcb-form-error" role="alert">No net has a placed pin on this board yet: place its parts first.</p> : <>
        <label className="pcb-field"><span>Net</span><select data-autofocus value={net} onChange={(event) => setNet(event.target.value)}>{nets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <div className="pcb-field"><span>Kind</span><div className="pcb-hole-screws" role="radiogroup" aria-label="Test point kind">{([['smd', 'Pad Ø1.5 mm'], ['tht', 'Plated hole Ø1.0 mm']] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={kind === value} className={kind === value ? 'on' : ''} onClick={() => setKind(value)}>{label}</button>)}</div></div>
        <div className="pcb-fields">
          <label className="pcb-field"><span>X · {units}</span><BoardLengthInput units={units} min={0} max={local.pcb.width} value={x} change={setX} /></label>
          <label className="pcb-field"><span>Y · {units}</span><BoardLengthInput units={units} min={0} max={local.pcb.height} value={y} change={setY} /></label>
        </div>
        <label className="pcb-field"><span>Side</span><select value={side} onChange={(event) => setSide(event.target.value as 'top' | 'bottom')}><option value="top">Top</option><option value="bottom">Bottom</option></select></label>
      </>}
    </div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !net}>{busy ? 'Adding…' : 'Add test point'}</button></footer></form>
  </PcbModal>;
}

interface HoleProps { project: Project; boardId: string; at: Vec2; /** An existing hole to change (move, resize); absent adds one. */ hole?: PcbMountingHole; close(): void }

export function MountingHoleDialog({ project, boardId, at, hole, close }: HoleProps) {
  const pcb = boardLayout(project, boardId), units = pcbUnits(pcb), holes = pcbConfiguration(pcb).holes;
  const screws = useMemo(() => clearanceHoles().filter((row) => row.medium <= 13), []);
  const [x, setX] = useState(hole?.at[0] ?? at[0]), [y, setY] = useState(hole?.at[1] ?? at[1]);
  const [diameter, setDiameter] = useState(hole?.diameter ?? screws.find((row) => row.thread === 'M3')?.medium ?? 3.4);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const fits = screws.find((row) => Math.abs(row.medium - diameter) < 1e-6);
  const nextId = () => { let index = 1; while (holes.some((item) => item.id === `MH${index}`)) index++; return `MH${index}`; };
  const save = async () => {
    if (busy) return;
    if (useApp.getState().project?.id !== project.id) { setError('The project changed. Reopen this dialog.'); return; }
    const next = hole ? holes.map((item) => item.id === hole.id ? { ...item, at: [x, y] as Vec2, diameter } : item) : [...holes, { id: nextId(), at: [x, y] as Vec2, diameter }];
    setBusy(true); setError('');
    const result = await dispatch({ type: 'pcb.configure', projectId: project.id, boardId, configuration: { holes: next }, expected: { holes } } as never);
    setBusy(false);
    if (result) close();
  };
  return <PcbModal narrow title={hole ? `Mounting hole ${hole.id}` : 'Add a mounting hole'} description="A non-plated hole drilled through the board, for a screw or a standoff. It keeps every copper layer clear by the board's rules." close={close}>
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}><div className="pcb-dialog-body">
      <label className="pcb-field"><span>For a screw (ISO 273, medium clearance)</span>
        <div className="pcb-hole-screws" role="radiogroup" aria-label="Screw size">{screws.map((row) => <button type="button" key={row.thread} role="radio" aria-checked={fits?.thread === row.thread} className={fits?.thread === row.thread ? 'on' : ''} title={`${row.thread}: Ø${row.medium} mm hole${row.fine ? ` (close fit ${row.fine} mm)` : ''}`} onClick={() => setDiameter(row.medium)}>{row.thread}</button>)}</div>
      </label>
      <div className="pcb-fields">
        <label className="pcb-field"><span>Diameter · {units}</span><BoardLengthInput data-autofocus units={units} min={.5} max={20} value={diameter} change={setDiameter} /></label>
        <span className="pcb-field pcb-hole-fit"><span>Fits</span><b>{fits ? `${fits.thread} screw` : 'Its own size'}</b></span>
      </div>
      <div className="pcb-fields">
        <label className="pcb-field"><span>X · {units}</span><BoardLengthInput units={units} min={0} max={pcb.width} value={x} change={setX} /></label>
        <label className="pcb-field"><span>Y · {units}</span><BoardLengthInput units={units} min={0} max={pcb.height} value={y} change={setY} /></label>
      </div>
      {error && <p className="pcb-form-error" role="alert">{error}</p>}
    </div><footer><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary" disabled={busy || !(diameter > 0)}>{busy ? 'Saving…' : hole ? 'Apply' : 'Add hole'}</button></footer></form>
  </PcbModal>;
}
