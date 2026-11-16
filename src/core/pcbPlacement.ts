import type { PcbPlacement } from './types';

/** Missing locks in older documents mean unlocked; lock changes invalidate placement gestures. */
export const samePcbPlacement = (a: PcbPlacement | null | undefined, b: PcbPlacement | null | undefined): boolean => a?.x === b?.x && a?.y === b?.y && a?.rotation === b?.rotation && a?.side === b?.side && !!a?.locked === !!b?.locked;
