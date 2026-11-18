import { Eye, EyeOff, Layers2 } from 'lucide-react';
import { useState, type MouseEvent } from 'react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { PCB_GRAPHIC_LAYERS, pcbGraphicLayerName, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbStack } from '@core/pcbStack';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import type { Pcb } from '@core/types';
import { describeOutline } from './outline/outlineModel';
import { layerHidden, toggleLayer } from './layers/layerView';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { graphicLayerColor } from './graphics/graphicsModel';
import { NavTreeGroup, NavTreeItem } from './navigator/NavTree';
import './graphics/graphics.css';

interface Props {
  stack: PcbStack; pcb: Pick<Pcb, 'width' | 'height' | 'outline'>; view: PcbViewSettings; change(patch: Partial<PcbViewSettings>): void;
  /** How many holes and vias are drilled (brief 164). */
  drills: number;
  /** Makes a layer the current one and picks it out — the one picked out already is let go —; `open` also shows its Properties, `keep` never lets it go. */
  select(layer: PcbLayerKey, open?: boolean, keep?: boolean): void;
  /** Every layer in its own colour, none picked out (brief 169). */
  all(): void;
  /** The layer's right-click menu, at the pointer. */
  menu(layer: PcbLayerKey, x: number, y: number): void;
}

/**
 * The board's layers as a tree (brief 156): its copper as the stack has it, the silkscreen and the mask, the drawing, and
 * the outline (brief 161). One of them is the current layer (brief 162): a click makes it so — an open layer panel follows —,
 * a double-click opens its Properties, a right-click its menu; its eye shows or hides it, every layer shown by default (brief 163).
 */
export function BoardLayers({ stack, pcb, view, change, select, all, menu, drills }: Props) {
  const picked = view.singleLayer || view.dimOthers, on = (layer: PcbLayerKey) => picked && view.currentLayer === layer;
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setClosed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const options = [{ key: 'showReferences', label: view.mode === '3d' ? 'Identification overlay' : 'Reference labels' }, ...(view.mode === '2d' ? [{ key: 'dimOthers', label: 'Dim other layers' }, { key: 'singleLayer', label: 'Single layer mode' }, { key: 'showPadLabels', label: 'Pad numbers & net names' }] : []), { key: 'showComponents', label: view.mode === '3d' ? 'Component bodies' : 'Component courtyards' }, { key: 'showCopper', label: 'Copper tracks & vias' }, { key: 'showHoles', label: 'Drill & mounting holes' }, ...(view.mode === '2d' ? [{ key: 'showRatsnest', label: 'Airwires' }] : [{ key: 'xray', label: 'X-ray inner copper' }])] as { key: keyof PcbViewSettings; label: string }[];
  const eye = (layer: PcbLayerKey, name: string) => { const visible = !layerHidden(view, layer); return <button className="icon-btn" title={(visible ? 'Hide ' : 'Show ') + name} aria-label={(visible ? 'Hide ' : 'Show ') + name} onClick={() => change(toggleLayer(view, layer))}>{visible ? <Eye size={12} /> : <EyeOff size={12} />}</button>; };
  // The second click of a double-click is the double-click's: it opens the Properties, it does not let the layer go.
  const pick = (layer: PcbLayerKey) => ({ onClick: (event: MouseEvent) => { if (event.detail < 2) select(layer); }, onDoubleClick: () => select(layer, true), onContextMenu: (event: MouseEvent) => { event.preventDefault(); select(layer, false, true); menu(layer, event.clientX, event.clientY); } });
  // A side the stack gives no silkscreen or no mask still lists its layer, so its graphics can be seen and moved; it says it is not made.
  const present = (layer: PcbGraphicLayer) => { if (layer === 'drawing') return true; const side = layer.startsWith('top') ? 'top' : 'bottom'; return layer.endsWith('silk') ? !!stack.silkscreen[side] : !!stack.masks[side]; };
  const count = stack.copper.length, planes = stack.copper.filter((layer) => layer.use === 'plane').length;
  return <div className="pcb-layers">
    <NavTreeGroup label="Copper" detail={`${count === 1 ? 'Single-sided' : count + ' layers'} · ${stack.thickness.toFixed(2)} mm${planes ? ` · ${planes} plane${planes > 1 ? 's' : ''}` : ''}`} tone="var(--copper-top)" count={count} open={!closed.has('copper')} toggle={() => toggle('copper')}>
      {stack.copper.map(({ layer, use, thickness }, i) => {
        return <NavTreeItem key={layer}><div className={'pcb-layer-row ' + (on(layer) ? 'active' : '')}><button className="pcb-layer-name" aria-pressed={on(layer)} title={`${boardLayerName(layer)} · ${use} · ${(thickness * 1000).toFixed(0)} µm — double-click for its properties`} {...pick(layer)}><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} /><span>{boardLayerName(layer)}{use !== 'signal' && <em className="pcb-layer-use">{use}</em>}</span><small>{'L' + (i + 1)}</small></button>{eye(layer, boardLayerName(layer))}</div></NavTreeItem>;
      })}
    </NavTreeGroup>
    {/* The silkscreen and the mask (brief 155) and the fabrication drawing (brief 159): a click makes the layer the current one, the eye shows or hides it. */}
    <NavTreeGroup label="Silkscreen, mask & drawing" detail={`Mask ${stack.masks.top?.color ?? 'none'} / ${stack.masks.bottom?.color ?? 'none'}`} tone={graphicLayerColor('top-silk')} count={PCB_GRAPHIC_LAYERS.filter(present).length} open={!closed.has('graphics')} toggle={() => toggle('graphics')}>
      {PCB_GRAPHIC_LAYERS.map((layer) => {
        const name = pcbGraphicLayerName(layer), made = present(layer);
        return <NavTreeItem key={layer}><div className={'pcb-layer-row ' + (on(layer) ? 'active' : '') + (made ? '' : ' absent')}><button className="pcb-layer-name" aria-pressed={on(layer)} title={made ? `The ${name.toLowerCase()} — double-click for its properties` : `This board has no ${name.toLowerCase()} — its properties can give it one`} {...pick(layer)}><i className="pcb-layer-dot pcb-graphic-dot" style={{ background: graphicLayerColor(layer) }} /><span>{name}</span>{!made && <small>None</small>}</button>{eye(layer, name)}</div></NavTreeItem>;
      })}
    </NavTreeGroup>
    {/* The mechanical layers: the board's outline (brief 161), the cut a board house routes, and what is drilled (brief 164). */}
    <NavTreeGroup label="Mechanical" detail="Edge.Cuts · drills" tone="var(--pcb-edge-cuts)" count={2} open={!closed.has('shape')} toggle={() => toggle('shape')}>
      <NavTreeItem><div className={'pcb-layer-row ' + (on('outline') ? 'active' : '')}><button className="pcb-layer-name" aria-pressed={on('outline')} title="The board's outline and cutouts — double-click to edit them on the board" {...pick('outline')}><i className="pcb-layer-dot" style={{ background: 'var(--pcb-edge-cuts)' }} /><span>Board outline</span><small>{describeOutline(pcb).split(' · ')[0]}</small></button>{eye('outline', 'board outline')}</div></NavTreeItem>
      <NavTreeItem><div className={'pcb-layer-row ' + (on('drill') ? 'active' : '')}><button className="pcb-layer-name" aria-pressed={on('drill')} title="Every hole and via drilled through the board — double-click for the drill table" {...pick('drill')}><i className="pcb-layer-dot" style={{ background: 'var(--pcb-drill)' }} /><span>Drills</span><small>{drills} holes</small></button>{eye('drill', 'drills')}</div></NavTreeItem>
    </NavTreeGroup>
    {/* The last choice (brief 169): no layer picked out, every one in its own colour. A layer clicked again comes back here. */}
    <div className={'pcb-layer-row pcb-layer-all ' + (picked ? '' : 'active')}><button className="pcb-layer-name" aria-pressed={!picked} title="Every layer in its own colour — nothing dimmed or greyed" onClick={all}><Layers2 size={13} className="pcb-layer-all-icon" /><span>All layers</span><small>{picked ? 'Show all' : 'Shown'}</small></button></div>
    <NavTreeGroup label="View objects" detail={view.mode === '3d' ? '3D board' : '2D layout'} tone="var(--text-3)" count={options.filter(({ key }) => !!view[key]).length} open={!closed.has('view')} toggle={() => toggle('view')}>
      {options.map(({ key, label }) => <NavTreeItem key={key}><label className="pcb-visibility"><input type="checkbox" checked={!!view[key]} onChange={(event) => change({ [key]: event.target.checked })} />{label}</label></NavTreeItem>)}
    </NavTreeGroup>
    {view.mode === '3d' && view.activeLayer.startsWith('inner') && !view.xray && <p className="pcb-note">Internal copper is inside the board. Enable X-ray to inspect it.</p>}
  </div>;
}
