import { Plus, Trash2 } from 'lucide-react';
import type { PcbMountingHole } from '@core/pcbConfiguration';
import type { PcbUnits } from '@core/pcbUnits';
import { BoardLengthInput } from './BoardLengthInput';

interface Props { holes: PcbMountingHole[]; width: number; height: number; units?: PcbUnits; change(holes: PcbMountingHole[]): void }
export function MountingHoles({ holes, width, height, units = 'mm', change }: Props) {
  const update = (index: number, field: 'x' | 'y' | 'diameter', value: number) => change(holes.map((hole, i) => i !== index ? hole : field === 'diameter' ? { ...hole, diameter: value } : { ...hole, at: field === 'x' ? [value, hole.at[1]] : [hole.at[0], value] }));
  const add = () => { let next = 1; while (holes.some((hole) => hole.id === 'H' + next)) next++; change([...holes, { id: 'H' + next, at: [Math.round(width / 2 * 10) / 10, Math.round(height / 2 * 10) / 10], diameter: 3.4 }]); };
  return <><table className="pcb-table pcb-hole-table"><thead><tr><th>Hole</th><th>X · {units}</th><th>Y · {units}</th><th>Diameter · {units}</th><th /></tr></thead><tbody>{holes.map((hole, index) => <tr key={hole.id}><td>{hole.id}</td>{(['x', 'y', 'diameter'] as const).map((field) => <td key={field}><BoardLengthInput aria-label={hole.id + ' ' + field} units={units} step={.1} value={field === 'diameter' ? hole.diameter : hole.at[field === 'x' ? 0 : 1]} change={(value) => update(index, field, value)} /></td>)}<td><button type="button" className="icon-btn" aria-label={'Remove ' + hole.id} onClick={() => change(holes.filter((_, i) => i !== index))}><Trash2 size={13} /></button></td></tr>)}</tbody></table>{!holes.length && <p className="pcb-note">No mounting holes defined on this board.</p>}<button type="button" className="btn sm" disabled={holes.length >= 128} onClick={add}><Plus size={13} />Add mounting hole</button><p className="pcb-note">Non-plated round holes, measured from the board’s top-left origin. Pad and via drills remain part of their electrical definitions.</p></>;
}
