import { Plus, Shapes, Trash2 } from 'lucide-react';
import { boardShape, type PcbCutout, type PcbOutline } from '@core/pcbOutline';
import type { Vec2 } from '@core/types';
import type { BoardConfigurationDraft } from '../boardConfigurationDraft';
import { BoardLengthInput } from './BoardLengthInput';

interface Props { draft: BoardConfigurationDraft; change(patch: Partial<BoardConfigurationDraft>): void }

const ring = (points: Vec2[]) => 'M' + points.map((point) => point.join(',')).join('L') + 'Z';

/**
 * The board's shape on the Board page (brief 159): its corners rounded, the slots and windows milled through it, and a
 * picture of it to scale. An outline of its own is given by an agent (set_pcb_configuration); here it is shown and kept.
 */
export function BoardShape({ draft, change }: Props) {
  const outline: PcbOutline = draft.outline ?? {}, cutouts = outline.cutouts ?? [], units = draft.units;
  const set = (next: PcbOutline) => change({ outline: Object.keys(next).filter((key) => next[key as keyof PcbOutline] !== undefined).length ? next : null });
  const setCutouts = (list: PcbCutout[]) => set({ ...outline, cutouts: list.length ? list : undefined });
  const patch = (index: number, value: Partial<PcbCutout>) => setCutouts(cutouts.map((item, i) => i === index ? { ...item, ...value } as PcbCutout : item));
  const shape = boardShape({ width: draft.width, height: draft.height, outline: draft.outline ?? undefined });
  const pad = Math.max(draft.width, draft.height) * .04;
  return <section className="pcb-setup-card pcb-shape-card"><h3><Shapes size={16} />Shape</h3>
    <svg className="pcb-shape-preview" viewBox={`${-pad} ${-pad} ${draft.width + 2 * pad} ${draft.height + 2 * pad}`} role="img" aria-label="The board's shape">
      <path d={[shape.outer, ...shape.holes].map(ring).join('')} fillRule="evenodd" strokeWidth={Math.max(draft.width, draft.height) / 260} />
    </svg>
    <div className="pcb-fields">
      <label className="pcb-field"><span>Corner radius · {units}</span><BoardLengthInput units={units} min={0} max={Math.min(draft.width, draft.height) / 2} step={.5} value={outline.corner ?? 0} disabled={!!outline.points} change={(corner) => set({ ...outline, corner: corner > 0 ? corner : undefined })} /></label>
      <div className="pcb-field"><span>Outline</span><div className="pcb-readonly">{outline.points ? `Its own · ${outline.points.length} points` : outline.corner ? 'Rectangle, rounded corners' : 'Rectangle'}</div></div>
    </div>
    <div className="pcb-shape-cutouts">
      <div className="pcb-shape-head"><b>Cutouts</b><span>Slots and windows milled through the board</span>
        <button type="button" className="btn sm" onClick={() => setCutouts([...cutouts, { kind: 'rect', at: [+(draft.width / 2).toFixed(2), +(draft.height / 2).toFixed(2)], size: [10, 4], radius: 1 }])}><Plus size={12} />Slot</button>
        <button type="button" className="btn sm" onClick={() => setCutouts([...cutouts, { kind: 'circle', at: [+(draft.width / 2).toFixed(2), +(draft.height / 2).toFixed(2)], diameter: 6 }])}><Plus size={12} />Round window</button>
      </div>
      {cutouts.map((cutout, index) => <div className="pcb-shape-row" key={index}>
        <span className="pcb-shape-kind">{cutout.kind === 'rect' ? 'Slot' : cutout.kind === 'circle' ? 'Round' : 'Outline'}</span>
        {cutout.kind !== 'polygon' ? <>
          <label><span>X</span><BoardLengthInput units={units} min={0} max={draft.width} value={cutout.at[0]} change={(x) => patch(index, { at: [x, cutout.at[1]] })} /></label>
          <label><span>Y</span><BoardLengthInput units={units} min={0} max={draft.height} value={cutout.at[1]} change={(y) => patch(index, { at: [cutout.at[0], y] })} /></label>
          {cutout.kind === 'rect' ? <>
            <label><span>W</span><BoardLengthInput units={units} min={.3} max={draft.width} value={cutout.size[0]} change={(w) => patch(index, { size: [w, cutout.size[1]] })} /></label>
            <label><span>H</span><BoardLengthInput units={units} min={.3} max={draft.height} value={cutout.size[1]} change={(h) => patch(index, { size: [cutout.size[0], h] })} /></label>
            <label><span>R</span><BoardLengthInput units={units} min={0} max={Math.min(...cutout.size) / 2} value={cutout.radius ?? 0} change={(radius) => patch(index, { radius: radius > 0 ? radius : undefined })} /></label>
          </> : <label><span>Ø</span><BoardLengthInput units={units} min={.3} max={Math.min(draft.width, draft.height)} value={cutout.diameter} change={(diameter) => patch(index, { diameter })} /></label>}
        </> : <span className="pcb-shape-note">{cutout.points.length} points, given by an agent</span>}
        <button type="button" className="icon-btn" title="Remove this cutout" aria-label={`Remove cutout ${index + 1}`} onClick={() => setCutouts(cutouts.filter((_, i) => i !== index))}><Trash2 size={13} /></button>
      </div>)}
      {!cutouts.length && <p className="pcb-note">None. KiCad cuts each from the board's edge and keeps copper clear of it by the edge clearance.</p>}
    </div>
  </section>;
}
