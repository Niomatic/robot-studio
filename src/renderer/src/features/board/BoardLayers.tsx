import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { PCB_GRAPHIC_LAYERS, pcbGraphicLayerName, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbStack } from '@core/pcbStack';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import type { Pcb } from '@core/types';
import { describeOutline } from './outline/outlineModel';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { graphicLayerColor } from './graphics/graphicsModel';
import { NavTreeGroup, NavTreeItem } from './navigator/NavTree';
import './graphics/graphics.css';

interface Props { stack: PcbStack; pcb: Pick<Pcb, 'width' | 'height' | 'outline'>; view: PcbViewSettings; change(patch: Partial<PcbViewSettings>): void; select(layer: PcbLayerKey): void }

/**
 * The board's layers as a tree (brief 156): its copper as the stack has it, the silkscreen and the mask, the drawing, and
 * the outline (brief 161). One of them is the current layer (brief 162): a click makes it so and shows its own panel.
 */
export function BoardLayers({ stack, pcb, view, change, select }: Props) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setClosed((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const options = [{ key: 'showReferences', label: view.mode === '3d' ? 'Identification overlay' : 'Reference labels' }, ...(view.mode === '2d' ? [{ key: 'singleLayer', label: 'Single layer mode' }, { key: 'showPadLabels', label: 'Pad numbers & net names' }] : []), { key: 'showComponents', label: view.mode === '3d' ? 'Component bodies' : 'Component courtyards' }, { key: 'showCopper', label: 'Copper tracks & vias' }, { key: 'showHoles', label: 'Drill & mounting holes' }, ...(view.mode === '2d' ? [{ key: 'showRatsnest', label: 'Airwires' }] : [{ key: 'xray', label: 'X-ray inner copper' }])] as { key: keyof PcbViewSettings; label: string }[];
  const eye = (visible: boolean, name: string, flip: () => void) => <button className="icon-btn" title={(visible ? 'Hide ' : 'Show ') + name} aria-label={(visible ? 'Hide ' : 'Show ') + name} onClick={flip}>{visible ? <Eye size={12} /> : <EyeOff size={12} />}</button>;
  // A side the stack gives no silkscreen or no mask still lists its layer, so its graphics can be seen and moved; it says it is not made.
  const present = (layer: PcbGraphicLayer) => { if (layer === 'drawing') return true; const side = layer.startsWith('top') ? 'top' : 'bottom'; return layer.endsWith('silk') ? !!stack.silkscreen[side] : !!stack.masks[side]; };
  const count = stack.copper.length, planes = stack.copper.filter((layer) => layer.use === 'plane').length;
  return <div className="pcb-layers">
    <NavTreeGroup label="Copper" detail={`${count === 1 ? 'Single-sided' : count + ' layers'} · ${stack.thickness.toFixed(2)} mm${planes ? ` · ${planes} plane${planes > 1 ? 's' : ''}` : ''}`} tone="var(--copper-top)" count={count} open={!closed.has('copper')} toggle={() => toggle('copper')}>
      {stack.copper.map(({ layer, use, thickness }, i) => {
        const visible = !view.hiddenLayers.includes(layer);
        return <NavTreeItem key={layer}><div className={'pcb-layer-row ' + (view.currentLayer === layer ? 'active' : '')}><button className="pcb-layer-name" aria-pressed={view.currentLayer === layer} title={`${boardLayerName(layer)} · ${use} · ${(thickness * 1000).toFixed(0)} µm — its own settings`} onClick={() => select(layer)}><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} /><span>{boardLayerName(layer)}{use !== 'signal' && <em className="pcb-layer-use">{use}</em>}</span><small>{'L' + (i + 1)}</small></button>{eye(visible, boardLayerName(layer), () => change({ hiddenLayers: visible ? [...view.hiddenLayers, layer] : view.hiddenLayers.filter((item) => item !== layer) }))}</div></NavTreeItem>;
      })}
    </NavTreeGroup>
    {/* The silkscreen and the mask (brief 155) and the fabrication drawing (brief 159): a click makes the layer the current one, the eye shows or hides it. */}
    <NavTreeGroup label="Silkscreen, mask & drawing" detail={`Mask ${stack.masks.top?.color ?? 'none'} / ${stack.masks.bottom?.color ?? 'none'}`} tone={graphicLayerColor('top-silk')} count={PCB_GRAPHIC_LAYERS.filter(present).length} open={!closed.has('graphics')} toggle={() => toggle('graphics')}>
      {PCB_GRAPHIC_LAYERS.map((layer) => {
        const visible = !view.hiddenGraphicLayers.includes(layer), name = pcbGraphicLayerName(layer), made = present(layer);
        return <NavTreeItem key={layer}><div className={'pcb-layer-row ' + (view.currentLayer === layer ? 'active' : '') + (made ? '' : ' absent')}><button className="pcb-layer-name" aria-pressed={view.currentLayer === layer} title={made ? `The ${name.toLowerCase()}: its own settings, and drawing on it` : `This board has no ${name.toLowerCase()} — its panel can give it one`} onClick={() => select(layer)}><i className="pcb-layer-dot pcb-graphic-dot" style={{ background: graphicLayerColor(layer) }} /><span>{name}</span>{!made && <small>None</small>}</button>{eye(visible, name, () => change({ hiddenGraphicLayers: visible ? [...view.hiddenGraphicLayers, layer] : view.hiddenGraphicLayers.filter((item) => item !== layer) }))}</div></NavTreeItem>;
      })}
    </NavTreeGroup>
    {/* The board's outline (brief 161): the cut a board house routes, KiCad's Edge.Cuts. */}
    <NavTreeGroup label="Board shape" detail="Edge.Cuts · what is routed out" tone="var(--pcb-edge-cuts)" count={1 + (pcb.outline?.cutouts?.length ?? 0)} open={!closed.has('shape')} toggle={() => toggle('shape')}>
      <NavTreeItem><div className={'pcb-layer-row ' + (view.currentLayer === 'outline' ? 'active' : '')}><button className="pcb-layer-name" aria-pressed={view.currentLayer === 'outline'} title="The board's outline and cutouts: edit them on the board" onClick={() => select('outline')}><i className="pcb-layer-dot" style={{ background: 'var(--pcb-edge-cuts)' }} /><span>Board outline</span><small>{describeOutline(pcb).split(' · ')[0]}</small></button></div></NavTreeItem>
    </NavTreeGroup>
    <NavTreeGroup label="View objects" detail={view.mode === '3d' ? '3D board' : '2D layout'} tone="var(--text-3)" count={options.filter(({ key }) => !!view[key]).length} open={!closed.has('view')} toggle={() => toggle('view')}>
      {options.map(({ key, label }) => <NavTreeItem key={key}><label className="pcb-visibility"><input type="checkbox" checked={!!view[key]} onChange={(event) => change({ [key]: event.target.checked })} />{label}</label></NavTreeItem>)}
    </NavTreeGroup>
    {view.mode === '3d' && view.activeLayer.startsWith('inner') && !view.xray && <p className="pcb-note">Internal copper is inside the board. Enable X-ray to inspect it.</p>}
  </div>;
}
