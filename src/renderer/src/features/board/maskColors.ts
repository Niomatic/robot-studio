import type { PcbMaskColor } from '@core/pcbConfiguration';

/** How each mask colour is drawn in the window's flat pictures (the stack, the via section, the swatches). */
export const MASK_SWATCH: Record<PcbMaskColor, string> = { green: '#31765b', blue: '#315c91', red: '#913f49', black: '#343b44', purple: '#72518b', white: '#e3e6ea', yellow: '#d6b73a' };
export const maskColorName = (color: PcbMaskColor): string => color[0].toUpperCase() + color.slice(1);
