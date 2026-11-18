import { Circle, Pentagon, PenLine, RectangleHorizontal, Trash2 } from 'lucide-react';
import type { PcbCutout } from '@core/pcbOutline';
import { pcbUnits, type PcbUnits } from '@core/pcbUnits';
import type { Pcb } from '@core/types';
import { PcbNumberInput } from '../PcbNumberInput';
import { cutoutCentre, isBoxDraft } from './outlineModel';
import type { BoardOutlineController } from './useBoardOutline';

/**
 * The outline's own panel (brief 161): the cut a board house routes — KiCad's Edge.Cuts. Its corners, each with the
 * radius it is rounded to, a new outline drawn corner by corner, and the cutouts milled through the board. On the board
 * a corner is dragged, a + pulls a new one out of a side, a right-click on a corner rounds it or takes it away.
 */
export function OutlineLayerBody({ pcb, outline }: { pcb: Pcb; outline: BoardOutlineController }) {
  const units = pcbUnits(pcb), draft = outline.draft, box = isBoxDraft(draft, pcb.width, pcb.height), disabled = outline.saving || !!outline.drawing;
  const length = (label: string, value: number, commit: (value: number) => void, min = -2000, max = 2000) => <label className="pcb-zone-field"><span>{label} · {units}</span><PcbNumberInput className="input num" required units={units} value={value} min={min} max={max} step={.5} title={label + ' in ' + units} onCommit={(next) => { if (next !== null) commit(next); }} /></label>;
  const corner = outline.corner, cutoutIndex = outline.cutout, cutout = cutoutIndex === null ? null : draft.cutouts[cutoutIndex];
  const allRadius = draft.radii.every((radius) => radius === draft.radii[0]) ? draft.radii[0] : null;
  const middle: [number, number] = [+(pcb.width / 2).toFixed(2), +(pcb.height / 2).toFixed(2)];
  return <div className="pcb-context-scroll pcb-layer-body pcb-outline-body">
    {outline.drawing ? <p className="pcb-graphics-hint" role="status">{`${outline.drawing.target === 'outline' ? 'A new outline' : 'A cutout'}: click its corners (${outline.drawing.points.length} so far); Enter, a double-click or a click on the first corner closes it. Backspace takes the last back, Esc stops.`}</p>
      : <p className="pcb-layer-note">Drag a corner to move it, a + to add one. Right-click a corner to round it or take it away. The board keeps its place on the outline; positions count from the outline’s top-left.</p>}
    <div className="pcb-layer-actions">
      <button className={'btn sm ' + (box ? 'on' : '')} aria-pressed={box} disabled={disabled || box} title="The plain rectangle of the board's size, its cutouts kept" onClick={outline.rectangle}><RectangleHorizontal size={13} />Rectangle</button>
      <button className={'btn sm ' + (outline.drawing?.target === 'outline' ? 'on' : '')} disabled={outline.saving} title="Draw the outline anew, corner by corner; the board's contents keep their place" onClick={() => outline.drawing ? outline.cancel() : outline.startDrawing('outline')}><PenLine size={13} />Draw a new outline</button>
    </div>
    <div className="pcb-zone-fields">
      <label className="pcb-zone-field full"><span>Round every corner · {units}</span><PcbNumberInput className="input num" units={units} value={allRadius ?? null} placeholder="Each its own" min={0} max={Math.min(pcb.width, pcb.height) / 2} step={.5} title="One radius for every corner; 0 leaves them sharp" disabled={disabled} onCommit={(radius) => { if (radius !== null) outline.round(null, radius); }} /></label>
    </div>
    <div className="pcb-layer-section"><b>Corners · {draft.points.length}</b>
      <div className="pcb-outline-corners" role="listbox" aria-label="Outline corners">
        {draft.points.map(([x, y], i) => <button key={i} role="option" aria-selected={corner === i} className={'pcb-outline-row' + (corner === i ? ' on' : '')} onClick={() => outline.selectCorner(corner === i ? null : i)}>
          <em>{i + 1}</em><span>{`${+x.toFixed(2)}, ${+y.toFixed(2)}`}</span><small>{draft.radii[i] ? `R${+draft.radii[i].toFixed(2)}` : 'sharp'}</small>
        </button>)}
      </div>
      {corner !== null && draft.points[corner] && <fieldset className="pcb-zone-fields" disabled={disabled} style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
        {length('X', draft.points[corner][0], (x) => outline.placeCorner(corner, [x, draft.points[corner][1]]))}
        {length('Y', draft.points[corner][1], (y) => outline.placeCorner(corner, [draft.points[corner][0], y]))}
        {length('Radius', draft.radii[corner], (radius) => outline.round(corner, radius), 0, 1000)}
        <button className="btn sm" type="button" style={{ alignSelf: 'end' }} disabled={draft.points.length <= 3} title="Take this corner away (Delete)" onClick={() => outline.removeCorner(corner)}><Trash2 size={13} />Delete corner</button>
      </fieldset>}
    </div>
    <div className="pcb-layer-section"><b>Cutouts · {draft.cutouts.length}</b>
      <div className="pcb-layer-actions">
        <button className="btn sm" disabled={disabled} title="A slot milled through the board, in its middle" onClick={() => outline.addCutout({ kind: 'rect', at: middle, size: [10, 4], radius: 1 })}><RectangleHorizontal size={13} />Slot</button>
        <button className="btn sm" disabled={disabled} title="A round window through the board, in its middle" onClick={() => outline.addCutout({ kind: 'circle', at: middle, diameter: 6 })}><Circle size={13} />Round</button>
        <button className={'btn sm ' + (outline.drawing?.target === 'cutout' ? 'on' : '')} disabled={outline.saving} title="Draw a cutout corner by corner" onClick={() => outline.drawing ? outline.cancel() : outline.startDrawing('cutout')}><Pentagon size={13} />Draw</button>
      </div>
      {draft.cutouts.map((item, i) => <button key={i} className={'pcb-zone-row' + (cutoutIndex === i ? ' active' : '')} onClick={() => outline.selectCutout(cutoutIndex === i ? null : i)}><span><b>{cutoutName(item)}</b><small>{`at ${cutoutCentre(item).map((value) => +value.toFixed(2)).join(', ')}`}</small></span></button>)}
      {cutout && cutoutIndex !== null && <CutoutForm cutout={cutout} units={units} disabled={disabled} set={(next) => outline.setCutout(cutoutIndex, next)} remove={() => outline.removeCutout(cutoutIndex)} />}
      {!draft.cutouts.length && <p className="pcb-zone-empty">None. KiCad cuts each from the board and keeps copper clear of it by the edge clearance.</p>}
    </div>
  </div>;
}

const cutoutName = (cutout: PcbCutout) => cutout.kind === 'rect' ? `Slot ${+cutout.size[0].toFixed(2)} × ${+cutout.size[1].toFixed(2)}${cutout.radius ? ` · R${cutout.radius}` : ''}` : cutout.kind === 'circle' ? `Round window Ø${+cutout.diameter.toFixed(2)}` : `Cutout of ${cutout.points.length} corners`;

function CutoutForm({ cutout, units, disabled, set, remove }: { cutout: PcbCutout; units: PcbUnits; disabled: boolean; set(next: PcbCutout): void; remove(): void }) {
  const length = (label: string, value: number, commit: (value: number) => void, min = 0) => <label className="pcb-zone-field"><span>{label} · {units}</span><PcbNumberInput className="input num" required units={units} value={value} min={min} max={2000} step={.1} title={label + ' in ' + units} onCommit={(next) => { if (next !== null) commit(next); }} /></label>;
  return <fieldset className="pcb-zone-fields" disabled={disabled} style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
    {cutout.kind !== 'polygon' && <>{length('X', cutout.at[0], (x) => set({ ...cutout, at: [x, cutout.at[1]] }))}{length('Y', cutout.at[1], (y) => set({ ...cutout, at: [cutout.at[0], y] }))}</>}
    {cutout.kind === 'rect' && <>{length('Width', cutout.size[0], (w) => set({ ...cutout, size: [w, cutout.size[1]] }), .3)}{length('Height', cutout.size[1], (h) => set({ ...cutout, size: [cutout.size[0], h] }), .3)}{length('Corner radius', cutout.radius ?? 0, (radius) => set({ ...cutout, radius: radius > 0 ? radius : undefined }))}</>}
    {cutout.kind === 'circle' && length('Diameter', cutout.diameter, (diameter) => set({ ...cutout, diameter }), .3)}
    {cutout.kind === 'polygon' && <p className="pcb-zone-note full" style={{ gridColumn: '1/-1' }}>Drag its diamond on the board to move it.</p>}
    <button className="btn sm" type="button" style={{ alignSelf: 'end' }} title="Take this cutout away (Delete)" onClick={remove}><Trash2 size={13} />Remove</button>
  </fieldset>;
}
