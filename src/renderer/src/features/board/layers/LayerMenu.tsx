import { Eye, EyeOff, Layers2, PanelRight, SquareStack } from 'lucide-react';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import { ContextMenu, type MenuItem } from '@/ui/ContextMenu';
import { layerTitle } from './BoardLayerPanel';
import { isCopperLayer, layerHidden, showAllLayers, toggleLayer } from './layerView';

interface Props {
  layer: PcbLayerKey; x: number; y: number; view: PcbViewSettings;
  changeView(patch: Partial<PcbViewSettings>): void; properties(): void; stackup(): void; close(): void;
}

/**
 * A layer's right-click menu (brief 163), in the layer list and the status strip: its Properties, its eye, the layer shown
 * alone with the rest greyed, every layer shown again, and for copper the stack it is part of.
 */
export function LayerMenu({ layer, x, y, view, changeView, properties, stackup, close }: Props) {
  const hidden = layerHidden(view, layer), alone = view.singleLayer && view.currentLayer === layer;
  const anyHidden = view.hiddenLayers.length > 0 || view.hiddenGraphicLayers.length > 0 || view.outlineHidden;
  const items: MenuItem[] = [
    { label: 'Properties', detail: 'Its own settings, what is on it, its tools · or double-click the layer', icon: <PanelRight size={14} />, run: properties },
    'separator',
    { label: hidden ? 'Show' : 'Hide', detail: hidden ? 'Draw it again' : 'Not drawn; still made', icon: hidden ? <Eye size={14} /> : <EyeOff size={14} />, run: () => changeView(toggleLayer(view, layer)) },
    { label: 'Only this layer', detail: 'This layer as it is, every other one grey', icon: <Layers2 size={14} />, hint: 'Shift+S', on: alone, run: () => changeView({ currentLayer: layer, singleLayer: !alone, ...(hidden ? toggleLayer(view, layer) : {}) }) },
    ...(anyHidden ? [{ label: 'Show all layers', detail: 'Every layer drawn, as it is by default', icon: <Eye size={14} />, run: () => changeView(showAllLayers()) }] : []),
    ...(isCopperLayer(layer) ? ['separator' as const, { label: 'Layer stack…', detail: 'Its weight, use and colour, and the dielectrics', icon: <SquareStack size={14} />, run: stackup }] : []),
  ];
  return <ContextMenu x={x} y={y} title={layerTitle(layer).name} items={items} close={close} />;
}
