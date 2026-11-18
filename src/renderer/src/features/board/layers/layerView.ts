import { PCB_COPPER_LAYERS, type PcbCopperLayer } from '@core/pcbConfiguration';
import { PCB_GRAPHIC_LAYERS, type PcbGraphicLayer } from '@core/pcbGraphics';
import type { PcbLayerKey, PcbViewSettings } from '@core/pcbView';
import type { PcbSide } from '@core/types';

/**
 * How each layer is shown (brief 163), pure. Single layer mode draws the current layer as it is and every other one grey
 * and out of reach — a mask over the copper it opens, a silkscreen over the pads it labels —, and each layer has an eye.
 */
export const isCopperLayer = (layer: PcbLayerKey): layer is PcbCopperLayer => (PCB_COPPER_LAYERS as readonly string[]).includes(layer);
export const isGraphicLayer = (layer: PcbLayerKey): layer is PcbGraphicLayer => (PCB_GRAPHIC_LAYERS as readonly string[]).includes(layer);

/** The layer drawn alone, or null when every layer is drawn as it is. */
export const singleLayerOf = (view: Pick<PcbViewSettings, 'singleLayer' | 'currentLayer'>): PcbLayerKey | null => view.singleLayer ? view.currentLayer : null;

type Focus = Pick<PcbViewSettings, 'singleLayer' | 'dimOthers' | 'currentLayer'>;
/** The layer the eye is drawn to (brief 167): the current one, while the others are greyed — alone, or dimmed. */
export const focusLayerOf = (view: Focus): PcbLayerKey | null => view.singleLayer || view.dimOthers ? view.currentLayer : null;
/** How what is not on that layer is drawn: grey and out of reach (single layer), or faded toward grey and still picked. */
export const otherClass = (view: Focus): string | undefined => view.singleLayer ? 'pcb-muted' : view.dimOthers ? 'pcb-faded' : undefined;

/** Whether something on `layer` is greyed: single layer mode is on, and it is another layer. */
export const muted = (single: PcbLayerKey | null, layer: PcbLayerKey): boolean => single !== null && single !== layer;

/** A pad is on the copper of its side, or of every layer when plated through. */
export const padMuted = (single: PcbLayerKey | null, pad: { drill: number; side: PcbSide }): boolean => single !== null && !(isCopperLayer(single) && (pad.drill > 0 || pad.side === single));

/** A via is copper on every layer. */
export const viaMuted = (single: PcbLayerKey | null): boolean => single !== null && !isCopperLayer(single);

/** The mask layer whose openings are drawn — a mask layer shown alone. */
export const maskShown = (single: PcbLayerKey | null): 'top' | 'bottom' | null => single === 'top-mask' ? 'top' : single === 'bottom-mask' ? 'bottom' : null;

type Shown = Pick<PcbViewSettings, 'hiddenLayers' | 'hiddenGraphicLayers' | 'outlineHidden' | 'showHoles'>;

/** The drill layer (brief 164) is what the view has always called its holes. */
export function layerHidden(view: Shown, layer: PcbLayerKey): boolean {
  if (layer === 'outline') return view.outlineHidden;
  if (layer === 'drill') return !view.showHoles;
  return isGraphicLayer(layer) ? view.hiddenGraphicLayers.includes(layer) : view.hiddenLayers.includes(layer);
}

/** The view change that shows a hidden layer or hides a shown one. */
export function toggleLayer(view: Shown, layer: PcbLayerKey): Partial<PcbViewSettings> {
  const hidden = layerHidden(view, layer);
  if (layer === 'outline') return { outlineHidden: !hidden };
  if (layer === 'drill') return { showHoles: hidden };
  if (isGraphicLayer(layer)) return { hiddenGraphicLayers: hidden ? view.hiddenGraphicLayers.filter((item) => item !== layer) : [...view.hiddenGraphicLayers, layer] };
  return { hiddenLayers: hidden ? view.hiddenLayers.filter((item) => item !== layer) : [...view.hiddenLayers, layer] };
}

/** Every layer shown again — the default (brief 163). */
export const showAllLayers = (): Partial<PcbViewSettings> => ({ hiddenLayers: [], hiddenGraphicLayers: [], outlineHidden: false, showHoles: true });

/** A hole of the board — what the drill layer holds — is greyed when another layer is shown alone. */
export const holeMuted = (single: PcbLayerKey | null): boolean => single !== null && single !== 'drill';
