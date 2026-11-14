import type { PcbCopperLayer } from '@core/pcbConfiguration';

export const boardLayerName = (layer: PcbCopperLayer): string => layer === 'top' ? 'Top copper' : layer === 'bottom' ? 'Bottom copper' : 'Inner ' + layer.slice(5);
export const boardLayerColor = (layer: PcbCopperLayer): string => ({ top: 'var(--copper-top)', bottom: 'var(--copper-bottom)', inner1: 'var(--pcb-inner-1)', inner2: 'var(--pcb-inner-2)', inner3: 'var(--pcb-inner-3)', inner4: 'var(--pcb-inner-4)' })[layer];
