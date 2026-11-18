import { CircleDot, Plus, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { pcbPads } from '@core/pcb';
import { formatPcbLength, pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, Project } from '@core/types';
import { PcbNumberInput } from '../PcbNumberInput';
import { DRILL_KIND_NAME, drillHoles, drillTable } from '../holes/drillModel';
import type { BoardHolesController } from '../holes/useBoardHoles';

interface Props { project: Project; lookup: ModuleLookup; holes: BoardHolesController; add(): void }

/**
 * The drill layer's own panel (brief 164): what is drilled through the board as a drill report tables it — each size, plated
 * or not, how many and what they are — and the board's mounting holes, each picked here or on the board, placed and sized.
 * Vias and pin holes are drilled with their copper and move with it; a module's holes move with its footprint.
 */
export function DrillLayerBody({ project, lookup, holes, add }: Props) {
  const pcb = project.pcb, units = pcbUnits(pcb);
  const all = useMemo(() => drillHoles(project, lookup, pcbPads(project, lookup), holes.holes), [project, lookup, holes.holes]);
  const rows = drillTable(all), plated = all.filter((hole) => hole.plated).length, smallest = Math.min(...all.map((hole) => hole.diameter));
  const selected = holes.selected;
  const length = (label: string, value: number, commit: (value: number) => void, min: number, max: number) => <label className="pcb-zone-field"><span>{label} · {units}</span><PcbNumberInput className="input num" required units={units} value={value} min={min} max={max} step={.1} title={label + ' in ' + units} onCommit={(next) => { if (next !== null) commit(next); }} /></label>;
  return <div className="pcb-context-scroll pcb-layer-body">
    <div className="pcb-layer-facts">
      <div><span>Holes</span><b>{all.length}</b><small>{rows.length} size{rows.length === 1 ? '' : 's'}</small></div>
      <div><span>Plated</span><b>{plated}</b><small>{all.length - plated} not plated</small></div>
      <div><span>Smallest</span><b>{all.length ? `Ø${+smallest.toFixed(2)}` : '—'}</b><small>{units}</small></div>
    </div>
    <div className="pcb-layer-section"><b>Drill table</b>
      <ul className="pcb-drill-table">{rows.map((row) => <li key={`${row.diameter}|${row.plated}`}>
        <i className={'pcb-drill-swatch ' + (row.plated ? 'plated' : 'npth')} />
        <span><b>Ø{formatPcbLength(row.diameter, units)}</b><small>{row.plated ? 'Plated' : 'Not plated'} · {row.kinds.map((kind) => DRILL_KIND_NAME[kind]).join(', ')}</small></span>
        <em>{row.count}</em>
      </li>)}</ul>
    </div>
    <div className="pcb-layer-section"><b>Mounting holes · {holes.holes.length}</b>
      {holes.holes.map((hole) => <button key={hole.id} className={'pcb-zone-row' + (selected?.id === hole.id ? ' active' : '')} onClick={() => holes.select(selected?.id === hole.id ? null : hole.id)}><CircleDot size={14} /><span><b>{hole.id} · Ø{formatPcbLength(hole.diameter, units)}</b><small>at {hole.at.map((value) => +value.toFixed(2)).join(', ')}</small></span></button>)}
      {selected && <fieldset className="pcb-zone-fields" style={{ border: 0, padding: 0, margin: '8px 0 0' }}>
        {length('X', selected.at[0], (x) => holes.place(selected.id, [x, selected.at[1]]), 0, pcb.width)}
        {length('Y', selected.at[1], (y) => holes.place(selected.id, [selected.at[0], y]), 0, pcb.height)}
        {length('Diameter', selected.diameter, (diameter) => holes.resize(selected.id, diameter), .3, 50)}
        <button className="btn sm" type="button" style={{ alignSelf: 'end' }} title="Take this hole away (Delete)" onClick={() => holes.remove(selected.id)}><Trash2 size={13} />Delete</button>
      </fieldset>}
      <div className="pcb-layer-actions"><button className="btn sm" onClick={add}><Plus size={13} />Mounting hole…</button></div>
      <p className="pcb-layer-note">Drag a mounting hole on the board to move it. Vias and pin holes are drilled with their copper and move with it; a module’s holes move with its footprint.</p>
    </div>
  </div>;
}
