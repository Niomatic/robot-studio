import { Eye, EyeOff, Layers2, LockKeyhole, Scissors, Trash2, UnlockKeyhole, X } from 'lucide-react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { isDrawingLayer, isMaskLayer, PCB_GRAPHIC_LAYERS, pcbGraphicLayerName, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import { pcbUnits } from '@core/pcbUnits';
import type { ModuleLookup, Project } from '@core/types';
import { GraphicLayerBody } from '../graphics/BoardGraphicsPanel';
import { graphicLayerColor } from '../graphics/graphicsModel';
import type { BoardGraphicsController } from '../graphics/useBoardGraphics';
import { boardLayerColor, boardLayerName } from '../layerPresentation';
import { OutlineLayerBody } from '../outline/OutlineLayerBody';
import type { BoardOutlineController } from '../outline/useBoardOutline';
import { describeOutline } from '../outline/outlineModel';
import { CopperLayerBody } from './CopperLayerBody';
import { DrillLayerBody } from './DrillLayerBody';
import type { BoardHolesController } from '../holes/useBoardHoles';
import { InkSettings, MaskSideSettings } from './SideSettings';
import { layerHidden, toggleLayer } from './layerView';
import '../pcbZones.css';
import './layerPanel.css';

interface Props {
  /** The board's own project (projectForBoard). */
  project: Project; boardId: string; lookup: ModuleLookup; view: PcbViewSettings;
  graphics: BoardGraphicsController; outline: BoardOutlineController; holes: BoardHolesController; addHole(): void;
  changeView(patch: Partial<PcbViewSettings>): void; close(): void;
  pickRegion(kind: 'zone' | 'keepout', id: string): void; startPour(): void; stackup(): void;
}

const isGraphic = (layer: PcbLayerKey): layer is PcbGraphicLayer => (PCB_GRAPHIC_LAYERS as readonly string[]).includes(layer);

/** The layer panel's name of a layer, what it is, and its colour. */
export function layerTitle(layer: PcbLayerKey): { name: string; color: string } {
  if (layer === 'outline') return { name: 'Board outline', color: 'var(--pcb-edge-cuts)' };
  if (layer === 'drill') return { name: 'Drills', color: 'var(--pcb-drill)' };
  if (isGraphic(layer)) return { name: pcbGraphicLayerName(layer), color: graphicLayerColor(layer) };
  return { name: boardLayerName(layer), color: boardLayerColor(layer) };
}

/**
 * The current layer's own panel (brief 162), as Altium shows the properties of the layer that is current: a copper layer
 * its weight, use and what lies on it; a silkscreen its ink; a mask its colour and openings; the drawing its dimensions
 * and notes; the outline its corners and cutouts (brief 161). One layer at a time — the one picked in the layer list or
 * the status strip — and nothing of the others.
 */
export function BoardLayerPanel({ project, boardId, lookup, view, graphics, outline, holes, addHole, changeView, close, pickRegion, startPour, stackup }: Props) {
  const pcb = project.pcb, layer = view.currentLayer, units = pcbUnits(pcb), { name, color } = layerTitle(layer);
  const side = layer.startsWith('bottom') ? 'bottom' : 'top';
  const hidden = layerHidden(view, layer), flip = () => changeView(toggleLayer(view, layer));
  const kind = layer === 'drill' ? 'Drill · every hole and via, as the drill files make them' : layer === 'outline' ? 'Edge.Cuts · the cut the board house routes' : isGraphic(layer) ? isDrawingLayer(layer) ? 'Dwgs.User · for the maker, never made' : isMaskLayer(layer) ? `${side === 'top' ? 'F' : 'B'}.Mask · an opening bares copper` : `${side === 'top' ? 'F' : 'B'}.SilkS · printed ink` : 'Copper';
  const selected = isGraphic(layer) && graphics.selected?.layer === layer ? graphics.selected : null;
  const error = layer === 'outline' ? outline.error : isGraphic(layer) ? graphics.error : '';
  return <aside className="pcb-context pcb-zones-panel pcb-graphics-panel pcb-layer-panel" aria-label={`${name} panel`}>
    <header className="pcb-layer-panel-head">
      <i className={'pcb-layer-panel-swatch' + (isGraphic(layer) ? ' pcb-graphic-dot' : '')} style={{ background: color }}>{layer === 'outline' && <Scissors size={11} />}</i>
      <div><h3>{name}</h3><small>{layer === 'outline' ? describeOutline(pcb) : kind}</small></div>
      <button className={'icon-btn' + (view.singleLayer ? ' on' : '')} aria-pressed={view.singleLayer} title={`Only this layer: the ${name.toLowerCase()} as it is, every other one grey (Shift+S)`} aria-label="Only this layer" onClick={() => changeView({ singleLayer: !view.singleLayer })}><Layers2 size={14} /></button>
      <button className="icon-btn" title={(hidden ? 'Show ' : 'Hide ') + name.toLowerCase()} aria-label={(hidden ? 'Show ' : 'Hide ') + name} onClick={flip}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
      <button className="icon-btn" aria-label={`Close ${name} panel`} onClick={close}><X size={15} /></button>
    </header>
    {layer === 'drill' ? <DrillLayerBody project={project} lookup={lookup} holes={holes} add={addHole} />
      : layer === 'outline' ? <OutlineLayerBody pcb={pcb} outline={outline} />
      : isGraphic(layer) ? <>
        {!isDrawingLayer(layer) && <div className="pcb-layer-side">{isMaskLayer(layer) ? <MaskSideSettings project={project} boardId={boardId} side={side} units={units} graphics={graphics} /> : <InkSettings project={project} boardId={boardId} side={side} />}</div>}
        <GraphicLayerBody pcb={pcb} layer={layer} view={view} graphics={graphics} changeView={changeView} />
      </>
      : <CopperLayerBody project={project} lookup={lookup} layer={layer as PcbCopperLayer} view={view} changeView={changeView} pickRegion={pickRegion} startPour={startPour} stackup={stackup} />}
    {(error || selected) && <footer className="pcb-zone-footer">
      {error && <div className="pcb-zone-error" role="alert">{error}</div>}
      {selected && <div className="pcb-zone-actions"><span className="pcb-graphics-id">{selected.id}</span><button className="icon-btn" aria-label={selected.locked ? 'Unlock graphic' : 'Lock graphic'} title={selected.locked ? 'Unlock graphic' : 'Lock graphic'} disabled={graphics.saving} onClick={graphics.toggleLock}>{selected.locked ? <LockKeyhole size={14} /> : <UnlockKeyhole size={14} />}</button><button className="icon-btn" aria-label="Delete graphic" title="Delete graphic (Delete)" disabled={graphics.saving || !!selected.locked} onClick={graphics.remove}><Trash2 size={14} /></button></div>}
    </footer>}
  </aside>;
}
