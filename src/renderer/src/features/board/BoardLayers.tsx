import { Eye, EyeOff } from 'lucide-react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbViewSettings } from '@core/pcbView';
import { boardLayerColor, boardLayerName } from './layerPresentation';

interface Props { layers: PcbCopperLayer[]; view: PcbViewSettings; change(patch: Partial<PcbViewSettings>): void; activate(layer: PcbCopperLayer): void }
export function BoardLayers({ layers, view, change, activate }: Props) {
  const options = [{ key: 'showReferences', label: view.mode === '3d' ? 'Identification overlay' : 'Reference labels' }, ...(view.mode === '2d' ? [{ key: 'singleLayer', label: 'Single layer mode' }, { key: 'showPadLabels', label: 'Pad numbers & net names' }] : []), { key: 'showComponents', label: view.mode === '3d' ? 'Component bodies' : 'Component courtyards' }, { key: 'showCopper', label: 'Copper tracks & vias' }, { key: 'showHoles', label: 'Drill & mounting holes' }, ...(view.mode === '2d' ? [{ key: 'showRatsnest', label: 'Airwires' }] : [{ key: 'xray', label: 'X-ray inner copper' }])] as { key: keyof PcbViewSettings; label: string }[];
  return <div className="pcb-layers">{layers.map((layer, i) => {
    const visible = !view.hiddenLayers.includes(layer);
    return <div className={'pcb-layer-row ' + (view.activeLayer === layer ? 'active' : '')} key={layer}><button className="pcb-layer-name" onClick={() => activate(layer)}><i className="pcb-layer-dot" style={{ background: boardLayerColor(layer) }} /><span>{boardLayerName(layer)}</span><small>{'L' + (i + 1)}</small></button><button className="icon-btn" title={(visible ? 'Hide ' : 'Show ') + boardLayerName(layer)} aria-label={(visible ? 'Hide ' : 'Show ') + boardLayerName(layer)} onClick={() => change({ hiddenLayers: visible ? [...view.hiddenLayers, layer] : view.hiddenLayers.filter((item) => item !== layer) })}>{visible ? <Eye size={12} /> : <EyeOff size={12} />}</button></div>;
  })}<div className="pcb-view-label">View objects</div>{options.map(({ key, label }) => <label className="pcb-visibility" key={key}><input type="checkbox" checked={!!view[key]} onChange={(event) => change({ [key]: event.target.checked })} />{label}</label>)}{view.mode === '3d' && view.activeLayer.startsWith('inner') && !view.xray && <p className="pcb-note">Internal copper is inside the board. Enable X-ray to inspect it.</p>}</div>;
}

