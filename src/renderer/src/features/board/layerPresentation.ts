import type { CSSProperties } from 'react';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { PcbStack } from '@core/pcbStack';

export const boardLayerName = (layer: PcbCopperLayer): string => layer === 'top' ? 'Top copper' : layer === 'bottom' ? 'Bottom copper' : 'Inner ' + layer.slice(5);
/** The token a copper layer is drawn in: each theme defines it, and a board's own layer colour overrides it (brief 156). */
const variable = (layer: PcbCopperLayer): string => layer === 'top' ? '--copper-top' : layer === 'bottom' ? '--copper-bottom' : '--pcb-inner-' + layer.slice(5);
export const boardLayerColor = (layer: PcbCopperLayer): string => `var(${variable(layer)})`;
/** The colours a board gave its own layers, as the variables the PCB place draws with. */
export function boardLayerColorVariables(stack: PcbStack): CSSProperties {
  return Object.fromEntries(stack.copper.filter((layer) => layer.color).map((layer) => [variable(layer.layer), layer.color])) as CSSProperties;
}
