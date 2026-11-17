import { useState } from 'react';
import { boardLayout, projectForBoard } from '@core/boards';
import { pcbNetRules } from '@core/pcbNetRules';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, PcbTrace, PcbVia, Project } from '@core/types';
import { client } from '@/state/api';
import { useApp } from '@/state/store';
import { BoardLengthInput } from './dialogs/BoardLengthInput';

interface Reply { ok: boolean; stale: boolean; problems: { message: string }[] }

/**
 * A track's width, or a via's copper and hole, changed from Properties (brief 152). The board with the new size is
 * checked as a routed path is — locally, then by KiCad where the board has pours or net classes — and stored as one
 * Undo step only when nothing new is wrong.
 */
export function BoardCopperFields({ project, boardId, lookup, item }: { project: Project; boardId: string; lookup: ModuleLookup; item: PcbTrace | PcbVia }) {
  const units = pcbUnits(boardLayout(project, boardId));
  const trace = 'points' in item ? item : null, via = trace ? null : item as PcbVia;
  const rules = pcbNetRules(projectForBoard(project, boardId), lookup, item.netId);
  const [width, setWidth] = useState(trace?.width ?? 0), [diameter, setDiameter] = useState(via?.diameter ?? 0), [drill, setDrill] = useState(via?.drill ?? 0);
  const [busy, setBusy] = useState(false), [problems, setProblems] = useState<string[]>([]);
  const changed = trace ? width !== trace.width : diameter !== via!.diameter || drill !== via!.drill;
  const valid = trace ? Number.isFinite(width) && width > 0 : Number.isFinite(diameter) && Number.isFinite(drill) && drill > 0 && diameter > drill;
  const apply = async () => {
    if (busy || !changed || !valid) return;
    setBusy(true); setProblems([]);
    try {
      const reply = await client.call<Reply>('pcb.copper.update', { projectId: project.id, boardId, id: item.id, expected: item, ...(trace ? { width } : { diameter, drill }) });
      if (reply.stale) useApp.getState().toast('info', 'The copper changed meanwhile. Select it again.');
      else if (!reply.ok) setProblems(reply.problems.map((problem) => problem.message));
    } catch (cause) { useApp.getState().toast('error', cause instanceof Error ? cause.message : String(cause)); }
    finally { setBusy(false); }
  };
  const rule = trace
    ? rules.classId ? `Net class: ${formatPcbLength(rules.minWidth, units)} – ${formatPcbLength(rules.maxWidth, units)}, ${formatPcbLength(rules.trackWidth, units)} preferred` : `This net: at least ${formatPcbLength(rules.minWidth, units)}`
    : `This net: at least Ø${formatPcbLength(rules.viaDiameter, units)}, drill ${formatPcbLength(rules.viaDrill, units)}`;
  return <form className="pcb-copper-form" onSubmit={(event) => { event.preventDefault(); void apply(); }}>
    <div className="pcb-fields">{trace
      ? <label className="pcb-field"><span>Width · {units}</span><BoardLengthInput required units={units} step={.05} min={.1} max={10} disabled={busy} value={width} change={(value) => { setWidth(value); setProblems([]); }} /></label>
      : <><label className="pcb-field"><span>Diameter · {units}</span><BoardLengthInput required units={units} step={.05} min={.4} max={5} disabled={busy} value={diameter} change={(value) => { setDiameter(value); setProblems([]); }} /></label>
        <label className="pcb-field"><span>Drill · {units}</span><BoardLengthInput required units={units} step={.05} min={.2} max={4.8} disabled={busy} value={drill} change={(value) => { setDrill(value); setProblems([]); }} /></label></>}
    </div>
    <p className="pcb-note">{rule}{trace && trace.points.length > 2 ? ` · applies to all ${trace.points.length - 1} segments of ${trace.id}` : ''}</p>
    {problems.length > 0 && <ul className="pcb-copper-problems" role="alert">{problems.slice(0, 4).map((message, i) => <li key={i}>{message}</li>)}</ul>}
    <button className="btn sm primary" disabled={busy || !changed || !valid}>{busy ? 'Checking with KiCad…' : trace ? 'Apply width' : 'Apply size'}</button>
  </form>;
}
