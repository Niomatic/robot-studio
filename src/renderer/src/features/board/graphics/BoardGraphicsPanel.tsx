import { Circle, FileText, LockKeyhole, Pentagon, Ruler, Slash, Square, Trash2, Type, UnlockKeyhole, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { describePcbGraphic, dimensionGeometry, dimensionLabel, isDrawingLayer, isMaskLayer, movePcbGraphic, PCB_GRAPHIC_LAYERS, pcbGraphicLayerName, pcbMask, type PcbGraphic, type PcbGraphicKind, type PcbGraphicLayer } from '@core/pcbGraphics';
import { pcbUnits, type PcbUnits } from '@core/pcbUnits';
import { pcbConfiguration, PCB_MASK_COLORS, silkInkOn } from '@core/pcbConfiguration';
import { MASK_SWATCH, maskColorName } from '../maskColors';
import type { PcbViewSettings } from '@core/pcbView';
import type { Pcb } from '@core/types';
import { NumberField } from '@/ui/NumberField';
import { TextField } from '@/ui/TextField';
import { PcbNumberInput } from '../PcbNumberInput';
import { drawingHint, GRAPHIC_KIND_NAME, GRAPHIC_LAYER_SHORT, graphicAnchor, graphicLayerColor } from './graphicsModel';
import type { BoardGraphicsController } from './useBoardGraphics';
import '../pcbZones.css';
import './graphics.css';

export const GRAPHIC_ICONS: Record<PcbGraphicKind, ReactNode> = { text: <Type size={14} />, line: <Slash size={14} />, rect: <Square size={14} />, circle: <Circle size={14} />, polygon: <Pentagon size={14} />, dimension: <Ruler size={14} /> };
/** The tools in the order they are reached for: a marking first. */
const TOOLS: PcbGraphicKind[] = ['text', 'line', 'rect', 'circle', 'polygon'];
/** On the fabrication drawing a dimension comes first. */
const DRAWING_TOOLS: PcbGraphicKind[] = ['dimension', 'text', 'line', 'rect', 'circle'];
/** The layers top side first, as the list reads; the drawing last. */
const LIST: PcbGraphicLayer[] = ['top-silk', 'top-mask', 'bottom-silk', 'bottom-mask', 'drawing'];

interface Props { pcb: Pcb; view: PcbViewSettings; graphics: BoardGraphicsController; changeView(patch: Partial<PcbViewSettings>): void; close(): void }

/** Altium's overlay and solder layers as one panel (brief 155): choose the layer, draw on it, pick and edit what is there. */
export function BoardGraphicsPanel({ pcb, view, graphics, changeView, close }: Props) {
  const units = pcbUnits(pcb), selected = graphics.selected, items = pcb.graphics ?? [];
  const layer = view.graphicLayer, mask = isMaskLayer(layer), sheet = isDrawingLayer(layer);
  const pickLayer = (next: PcbGraphicLayer) => changeView({ graphicLayer: next, hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== next) });
  return <aside className="pcb-context pcb-zones-panel pcb-graphics-panel" aria-label="Silkscreen and mask panel">
    <header><h3>Silkscreen, mask &amp; drawing</h3><button className="icon-btn" aria-label="Close Silkscreen and mask panel" onClick={close}><X size={15} /></button></header>
    <div className="pcb-graphics-draw">
      <div className="pcb-graphics-label">Draw on</div>
      <div className="pcb-graphic-layers" role="radiogroup" aria-label="Layer to draw on">{PCB_GRAPHIC_LAYERS.map((item) => <button key={item} role="radio" aria-checked={layer === item} className={layer === item ? 'on' : ''} title={pcbGraphicLayerName(item)} onClick={() => pickLayer(item)}><i className="pcb-graphic-dot" style={{ background: graphicLayerColor(item) }} />{GRAPHIC_LAYER_SHORT[item]}</button>)}</div>
      <p className="pcb-graphics-meaning">{sheet ? 'The fabrication drawing: dimensions and notes for the maker, plotted with the board’s outline — never made on the board.' : mask ? 'An opening in the solder mask: the copper under it is left bare.' : 'Printed ink: markings, labels, outlines.'}</p>
      {sheet && <button className="btn sm pcb-drawing-auto" disabled={graphics.saving} title="Dimensions of the board's outline and its notes — stack, copper, mask, silkscreen, smallest track, holes — from what the board says; replaces those made before" onClick={graphics.drawBoard}><FileText size={14} />Dimension the board and write its notes</button>}
      <div className="pcb-graphic-tools" role="toolbar" aria-label="Drawing tools">{(sheet ? DRAWING_TOOLS : TOOLS).map((kind) => <button key={kind} className={'btn sm ' + (graphics.tool === kind ? 'on' : '')} aria-pressed={graphics.tool === kind} disabled={graphics.saving} title={`${GRAPHIC_KIND_NAME[kind]} on the ${pcbGraphicLayerName(layer).toLowerCase()}`} onClick={() => graphics.tool === kind ? graphics.cancel() : graphics.start(kind)}>{GRAPHIC_ICONS[kind]}{GRAPHIC_KIND_NAME[kind]}</button>)}</div>
      {graphics.tool === 'text' && <div className="pcb-zone-fields"><label className="pcb-zone-field full"><span>Text to place</span><TextField value={graphics.text.text} onCommit={(text) => graphics.setText({ ...graphics.text, text })} /></label><label className="pcb-zone-field"><span>Height · {units}</span><PcbNumberInput className="input num" required units={units} value={graphics.text.height} min={.3} max={50} step={.1} title={'Text height in ' + units} onCommit={(height) => { if (height !== null) graphics.setText({ ...graphics.text, height }); }} /></label></div>}
      {graphics.tool && <p className="pcb-graphics-hint" role="status">{drawingHint(graphics.tool, graphics.points.length)}</p>}
    </div>
    <div className="pcb-zone-list">
      {LIST.flatMap((item) => items.filter((graphic) => graphic.layer === item)).map((graphic) => <button key={graphic.id} className={'pcb-zone-row ' + (selected?.id === graphic.id ? 'active' : '')} onClick={() => changeView({ selectedGraphic: graphic.id, hiddenGraphicLayers: view.hiddenGraphicLayers.filter((item) => item !== graphic.layer) })}>
        <span className="pcb-graphic-swatch"><i className="pcb-graphic-dot" style={{ background: graphicLayerColor(graphic.layer) }} />{GRAPHIC_ICONS[graphic.kind]}</span><span><b>{describePcbGraphic(graphic)}</b><small>{pcbGraphicLayerName(graphic.layer)} · {graphic.id}{graphic.locked ? ' · Locked' : ''}</small></span>
      </button>)}
      {!items.length && <p className="pcb-zone-empty">Nothing is printed, opened or drawn yet. Choose a layer and a tool, then click on the board.</p>}
    </div>
    <div className="pcb-context-scroll pcb-zone-form">
      {selected ? <GraphicForm graphic={selected} units={units} disabled={!!selected.locked || graphics.saving} edit={graphics.edit} /> : <p className="pcb-zone-empty">Select a graphic in the list or on the board to edit it. Drag it with Select to move it.</p>}
      <MaskSettings pcb={pcb} units={units} disabled={graphics.saving} set={graphics.setMask} color={graphics.setMaskColor} />
    </div>
    <footer className="pcb-zone-footer">
      {graphics.error && <div className="pcb-zone-error" role="alert">{graphics.error}</div>}
      {selected && <div className="pcb-zone-actions"><span className="pcb-graphics-id">{selected.id}</span><button className="icon-btn" aria-label={selected.locked ? 'Unlock graphic' : 'Lock graphic'} title={selected.locked ? 'Unlock graphic' : 'Lock graphic'} disabled={graphics.saving} onClick={graphics.toggleLock}>{selected.locked ? <LockKeyhole size={14} /> : <UnlockKeyhole size={14} />}</button><button className="icon-btn" aria-label="Delete graphic" title="Delete graphic (Delete)" disabled={graphics.saving || !!selected.locked} onClick={graphics.remove}><Trash2 size={14} /></button></div>}
    </footer>
  </aside>;
}

/** The fields of one graphic; each change is stored at once, as one step. */
function GraphicForm({ graphic, units, disabled, edit }: { graphic: PcbGraphic; units: PcbUnits; disabled: boolean; edit(next: PcbGraphic): void }) {
  const length = (label: string, value: number, commit: (value: number) => void, min = 0, max = 500) => <label className="pcb-zone-field"><span>{label} · {units}</span><PcbNumberInput className="input num" required units={units} value={value} min={min} max={max} step={.1} title={label + ' in ' + units} onCommit={(next) => { if (next !== null) commit(next); }} /></label>;
  const anchor = graphicAnchor(graphic), to = (x: number, y: number) => edit(movePcbGraphic(graphic, [x - anchor[0], y - anchor[1]]));
  const filled = graphic.kind === 'rect' || graphic.kind === 'circle' || graphic.kind === 'polygon' ? graphic.filled : null;
  return <fieldset className="pcb-zone-fields" disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
    <label className="pcb-zone-field full"><span>Layer</span><select aria-label="Graphic layer" value={graphic.layer} disabled={graphic.kind === 'dimension'} onChange={(event) => edit({ ...graphic, layer: event.target.value as PcbGraphicLayer })}>{PCB_GRAPHIC_LAYERS.map((item) => <option key={item} value={item}>{pcbGraphicLayerName(item)}</option>)}</select></label>
    {graphic.kind === 'dimension' && <>
      <p className="pcb-zone-note full" style={{ gridColumn: '1/-1' }}>Measures <b>{dimensionLabel(dimensionGeometry(graphic).length, units)}</b>; KiCad writes the same value on the drawing.</p>
      {length('Offset', graphic.offset, (offset) => edit({ ...graphic, offset }), -80, 80)}
      {length('Text height', graphic.height, (height) => edit({ ...graphic, height }), .5, 10)}
    </>}
    {graphic.kind === 'text' && <>
      <label className="pcb-zone-field full"><span>Text</span><TextField value={graphic.text} onCommit={(text) => edit({ ...graphic, text })} /></label>
      {length('Height', graphic.height, (height) => edit({ ...graphic, height, width: Math.min(graphic.width, height / 3) }), .3, 50)}
      <label className="pcb-zone-field"><span>Rotation · °</span><NumberField value={graphic.rotation} onCommit={(rotation) => edit({ ...graphic, rotation })} min={-360} max={360} step={90} title="Text rotation in degrees" /></label>
    </>}
    {length(graphic.kind === 'text' ? 'Stroke' : 'Line width', graphic.width, (width) => edit({ ...graphic, width }), filled ? 0 : .05, graphic.kind === 'text' ? graphic.height / 3 : 10)}
    {filled !== null && <label className="pcb-zone-check" style={{ alignSelf: 'end' }}><input type="checkbox" checked={filled} onChange={(event) => edit({ ...graphic, filled: event.target.checked, width: event.target.checked ? graphic.width : Math.max(graphic.width, .15) } as PcbGraphic)} />{isMaskLayer(graphic.layer) ? 'Open the whole area' : 'Filled'}</label>}
    {length('X', anchor[0], (x) => to(x, anchor[1]), isDrawingLayer(graphic.layer) ? -80 : 0)}
    {length('Y', anchor[1], (y) => to(anchor[0], y), isDrawingLayer(graphic.layer) ? -80 : 0)}
    {graphic.kind === 'rect' && <>{length('Width', graphic.to[0] - graphic.from[0], (w) => edit({ ...graphic, to: [graphic.from[0] + w, graphic.to[1]] }), .01)}{length('Height', graphic.to[1] - graphic.from[1], (h) => edit({ ...graphic, to: [graphic.to[0], graphic.from[1] + h] }), .01)}</>}
    {graphic.kind === 'circle' && length('Radius', graphic.radius, (radius) => edit({ ...graphic, radius }), .05)}
    {(graphic.kind === 'line' || graphic.kind === 'polygon') && <p className="pcb-zone-note full" style={{ gridColumn: '1/-1' }}>{graphic.points.length} points · drag it on the board to move it.</p>}
  </fieldset>;
}

/** How the mask meets pads and vias: the board's own setting, or KiCad's defaults. */
function MaskSettings({ pcb, units, disabled, set, color }: { pcb: Pcb; units: PcbUnits; disabled: boolean; set(mask: Parameters<BoardGraphicsController['setMask']>[0]): void; color: BoardGraphicsController['setMaskColor'] }) {
  const mask = pcbMask(pcb), current = pcbConfiguration(pcb).stackup.solderMaskColor;
  return <div className="pcb-mask-settings">
    <div className="pcb-zone-field"><span>Solder mask colour · {maskColorName(current)}, {silkInkOn(current)} silkscreen</span>
      <div className="pcb-mask-colors" role="radiogroup" aria-label="Solder mask colour">{PCB_MASK_COLORS.map((item) => <button key={item} type="button" role="radio" aria-checked={current === item} aria-label={maskColorName(item)} title={`${maskColorName(item)} mask, ${silkInkOn(item)} silkscreen`} className={current === item ? 'on' : ''} disabled={disabled} style={{ background: MASK_SWATCH[item] }} onClick={() => color(item)} />)}</div>
    </div>
    <details className="pcb-property-fold"><summary>Pads and vias{pcb.mask ? '' : ' · KiCad defaults'}</summary>
    <fieldset className="pcb-zone-fields" disabled={disabled} style={{ border: 0, padding: '12px 0 0', margin: 0 }}>
      <label className="pcb-zone-field"><span>Pad expansion · {units}</span><PcbNumberInput className="input num" required units={units} value={mask.expansion} min={0} max={1} step={.01} title="How far the mask opening stands off every pad" onCommit={(expansion) => { if (expansion !== null) set({ expansion }); }} /></label>
      <label className="pcb-zone-field"><span>Minimum web · {units}</span><PcbNumberInput className="input num" required units={units} value={mask.minWeb} min={0} max={1} step={.01} title="The narrowest web of mask kept between two openings" onCommit={(minWeb) => { if (minWeb !== null) set({ minWeb }); }} /></label>
      <label className="pcb-zone-check full" style={{ gridColumn: '1/-1' }}><input type="checkbox" checked={mask.tentVias} onChange={(event) => set({ tentVias: event.target.checked })} />Cover vias with mask (tented)</label>
      {pcb.mask && <button className="btn sm" type="button" style={{ gridColumn: '1/-1', justifySelf: 'start' }} onClick={() => set(null)}>Back to KiCad defaults</button>}
    </fieldset>
  </details></div>;
}
