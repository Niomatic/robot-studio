import { Eye, EyeOff } from 'lucide-react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import { PCB_GRAPHIC_LAYERS, pcbGraphicLayerName, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbViewSettings } from '@core/pcbView';
import { boardLayerColor, boardLayerName } from './layerPresentation';
import { graphicLayerColor } from './graphics/graphicsModel';
import './graphics/graphics.css';

interface Props { layers: PcbCopperLayer[]; view: PcbViewSettings; change(patch: Partial<PcbViewSettings>): void; activate(layer: PcbCopperLayer): void; draw?(layer: PcbGraphicLayer): void }
export function BoardLayers({ layers, view, change, activate, draw }: Props) {
  const options = [{ key: 'showReferences', label: view.mode === '3d' ? 'Identification overlay' : 'Reference labels' }, ...(view.mode === '2d' ? [{ key: 'singleLayer', label: 'Single layer mode' }, { key: 'showPadLabels', label: 'Pad numbers & net names' }] : []), { key: 'showComponents', label: view.mode === '3d' ? 'Component bodies' : 'Component courtyards' }, { key: 'showCopper', label: 'Copper tracks & vias' }, { key: 'showHoles', label: 'Drill & mounting holes' }, ...(view.mode === '2d' ? [{ key: 'showRatsnest', label: 'Airwires' }] : [{ key: 'xray', label: 'X-ray inner copper' }])] as { key: keyof PcbViewSettings; label: string }[];
  const eye = (visible: boolean, name: string, toggle: () => void) => <button className="icon-btn" title={(visible ? 'Hide ' : 'Show ') + name} aria-label={(visible ? 'Hide ' : 'Show ') + name} onClick={toggle}>{visible ? <Eye size={12} /> : <EyeOff size={12} />}</button>;
  return <div className="pcb-layers">{layers.map((layer, i) => {
    const visible = !view.hiddenLayers.includes(layer);
    return <div className={'pcb-layer-row ' + (view.activeLayer === layer ? 'active' : '')} key={layer}><button className="pcb-layer-name" onClick={() => activate(layer)}><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} /><span>{boardLayerName(layer)}</span><small>{'L' + (i + 1)}</small></button>{eye(visible, boardLayerName(layer), () => change({ hiddenLayers: visible ? [...view.hiddenLayers, layer] : view.hiddenLayers.filter((item) => item !== layer) }))}</div>;
  })}
    {/* The silkscreen and the mask (brief 155): a click makes the layer the one drawn on, the eye shows or hides it. */}
    <div className="pcb-view-label">Silkscreen &amp; mask</div>
    {PCB_GRAPHIC_LAYERS.map((layer) => {
      const visible = !view.hiddenGraphicLayers.includes(layer), name = pcbGraphicLayerName(layer);
      return <div className={'pcb-layer-row ' + (view.graphicsPanel && view.graphicLayer === layer ? 'active' : '')} key={layer}><button className="pcb-layer-name" title={`Draw on the ${name.toLowerCase()}`} onClick={() => draw ? draw(layer) : change({ graphicLayer: layer })}><i className="pcb-layer-dot pcb-graphic-dot" style={{ background: graphicLayerColor(layer) }} /><span>{name}</span><small>{layer.endsWith('silk') ? 'Overlay' : 'Solder'}</small></button>{eye(visible, name, () => change({ hiddenGraphicLayers: visible ? [...view.hiddenGraphicLayers, layer] : view.hiddenGraphicLayers.filter((item) => item !== layer) }))}</div>;
    })}
    <div className="pcb-view-label">View objects</div>{options.map(({ key, label }) => <label className="pcb-visibility" key={key}><input type="checkbox" checked={!!view[key]} onChange={(event) => change({ [key]: event.target.checked })} />{label}</label>)}{view.mode === '3d' && view.activeLayer.startsWith('inner') && !view.xray && <p className="pcb-note">Internal copper is inside the board. Enable X-ray to inspect it.</p>}</div>;
}
