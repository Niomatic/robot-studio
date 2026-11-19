import { FlipVertical2, Focus, Layers2, MousePointer2, SquareDashedMousePointer, PanelRight, RotateCw, Route, Ruler, Scan, Sparkles, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import type { ReactNode } from 'react';
import type { PcbViewSettings } from '@core/pcbView';

interface Props {
  view: PcbViewSettings; tool: 'select' | 'route' | 'drag' | 'slide'; locked: boolean; draft: boolean; placed: boolean; selected: boolean;
  editing?: ('drag' | 'slide')[];
  positionLock: ReactNode;
  /** The selection filter: what a click picks. */
  pickFilter?: ReactNode;
  /** Area select (brief 187): a drag draws a box that selects, and moves nothing. */
  area?: boolean; toggleArea?(): void;
  setTool(tool: 'select' | 'route' | 'drag' | 'slide'): void; rotate(): void; flip(): void; side?: 'top' | 'bottom'; remove(): void; zoom(factor: number): void; fit(): void; focus(): void;
  singleLayer(): void; preset(view: PcbViewSettings['view']): void; exportModel(): void;
  /** The 3D board's two displays (brief 160): review, or realistic. Two choices are one button that switches (brief 135). */
  realistic?(): void;
  /** Properties of what is selected — or of the board — are asked for here (brief 129): a click on the canvas opens nothing. */
  properties(): void; propertiesOpen: boolean;
  /** The measure tool (brief 159): on while measuring. */
  measuring?: boolean; measure?(): void;
}
export function BoardCanvasTools({ view, tool, locked, draft, placed, selected, positionLock, pickFilter, area = false, toggleArea, editing = [], setTool, rotate, flip, side, remove, zoom, fit, focus, singleLayer, preset, exportModel, realistic, properties, propertiesOpen, measuring = false, measure }: Props) {
  return <div className="pcb-canvas-tools" role="toolbar" aria-label="PCB canvas tools">{view.mode === '2d' ? <>
    <button className={'btn sm ' + (tool === 'select' && !area ? 'on' : '')} title="Select & arrange (V)" aria-pressed={tool === 'select' && !area} disabled={locked} onClick={() => setTool('select')}><MousePointer2 size={14} />Select</button>
    {toggleArea && <button className={'btn sm ' + (area ? 'on' : '')} title="Select an area: drag a box — left to right takes what lies wholly inside, right to left whatever it touches; Shift adds. It moves nothing." aria-pressed={area} disabled={locked} onClick={toggleArea}><SquareDashedMousePointer size={14} />Area</button>}
    <button className={'btn sm ' + (tool === 'route' ? 'on' : '')} title="Route copper (X)" aria-pressed={tool === 'route'} disabled={locked} onClick={() => setTool('route')}><Route size={14} />Route</button>
    {measure && view.mode === '2d' && <button className={'btn sm ' + (measuring ? 'on' : '')} title="Measure the distance between two points (M)" aria-pressed={measuring} disabled={locked || draft} onClick={measure}><Ruler size={14} />Measure</button>}
    {pickFilter}
    {editing.length > 0 && <select className="pcb-copper-edit-select" aria-label="Edit existing copper" title="Native KiCad connected copper editing" value={tool === 'drag' || tool === 'slide' ? tool : ''} disabled={locked || draft} onChange={(event) => setTool(event.target.value as 'drag' | 'slide')}><option value="" disabled>Edit copper</option>{editing.includes('drag') && <option value="drag">Drag corner / via (G)</option>}{editing.includes('slide') && <option value="slide">Slide track (D)</option>}</select>}
    {positionLock}<span />
    <button className="icon-btn" title="Rotate selected component (R)" aria-label="Rotate component" disabled={locked || !placed || draft} onClick={rotate}><RotateCw size={15} /></button>
    <button className="icon-btn" title={side === 'bottom' ? 'Flip the selected component to the top side (L)' : 'Flip the selected component to the bottom side (L)'} aria-label="Flip component to the other side" disabled={locked || !placed || draft} onClick={flip}><FlipVertical2 size={15} /></button>
    <button className="icon-btn" title="Remove selected copper or placement (Delete)" aria-label="Remove selected item from board" disabled={locked || !selected || draft} onClick={remove}><Trash2 size={14} /></button>
    <button className={'btn sm ' + (propertiesOpen ? 'on' : '')} title="Properties of what is selected, or of the board" aria-pressed={propertiesOpen} disabled={locked} onClick={properties}><PanelRight size={14} />Properties</button><span />
    <button className="icon-btn" title="Zoom out" aria-label="Zoom out PCB" disabled={locked} onClick={() => zoom(1 / 1.2)}><ZoomOut size={15} /></button>
    <button className="icon-btn" title="Zoom in" aria-label="Zoom in PCB" disabled={locked} onClick={() => zoom(1.2)}><ZoomIn size={15} /></button>
    <button className="icon-btn" title="Focus selected component, copper or net" aria-label="Focus PCB selection" disabled={locked || !selected && !view.focusedNetId} onClick={focus}><Focus size={15} /></button>
    <button className="btn sm" title="Fit board and copper (F)" aria-label="Fit board" disabled={locked} onClick={fit}><Scan size={15} />Fit</button><span />
    <button className={'btn sm ' + (view.singleLayer ? 'on' : '')} title="Only the current layer, as it is; every other one grey (Shift+S)" aria-pressed={view.singleLayer} disabled={locked || draft} onClick={singleLayer}><Layers2 size={14} />Single layer</button>
  </> : <>{(['isometric', 'top', 'bottom'] as const).map((item) => <button aria-pressed={view.view === item} className={'btn sm ' + (view.view === item ? 'on' : '')} key={item} onClick={() => preset(item)}>{item === 'isometric' ? 'Isometric' : item === 'top' ? 'Top' : 'Bottom'}</button>)}<span />{realistic && <button className={'btn sm ' + (view.realistic ? 'on' : '')} aria-pressed={view.realistic} title={view.realistic ? 'Realistic: studio light, soft shadows and reflections, a lacquered mask — close to a rendered picture. Click for the review view, with its labels and region outlines.' : 'Review: even light, identification labels and region outlines. Click for realistic — studio light, soft shadows and reflections, close to a rendered picture (heavier to draw).'} onClick={realistic}><Sparkles size={14} />Realistic</button>}<span /><button className="btn sm" onClick={exportModel}>Export 3D</button></>}</div>;
}
