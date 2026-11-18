import { Ruler } from 'lucide-react';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { BoardStackPreview } from './BoardStackPreview';
import { BoardLengthInput } from './BoardLengthInput';
import { scaleStack } from './stackEdit';
import { BoardShape } from './BoardShape';

export function BoardDimensions({ draft, identity, change }: { draft: BoardConfigurationDraft; identity: string; change(patch: Partial<BoardConfigurationDraft>): void }) {
  return <div className="pcb-setup-visual-grid"><BoardStackPreview draft={draft} /><section className="pcb-setup-card"><h3><Ruler size={16} />Physical size</h3><div className="pcb-fields">
    <label className="pcb-field"><span>Width · {draft.units}</span><BoardLengthInput units={draft.units} min={5} max={1000} step={.5} value={draft.width} change={(width) => change({ width })} /></label>
    <label className="pcb-field"><span>Height · {draft.units}</span><BoardLengthInput units={draft.units} min={5} max={1000} step={.5} value={draft.height} change={(height) => change({ height })} /></label>
    <label className="pcb-field"><span>Total thickness · {draft.units}</span><BoardLengthInput units={draft.units} min={.4} max={6} step={.1} value={draft.stackup.thickness} change={(thickness) => change({ stackup: scaleStack(draft.stackup, thickness) })} /></label>
    <div className="pcb-field"><span>Board identity</span><div className="pcb-readonly">{identity}</div></div>
  </div><p className="pcb-setup-callout">One physical board — its size the box of its shape — shared by 2D layout, 3D, routing and output. Schematic drawing pages do not create extra PCBs.</p><p className="pcb-note">Rename the board from its navigation menu. Mounting holes are measured from its top-left origin.</p></section><BoardShape draft={draft} change={change} /></div>;
}
