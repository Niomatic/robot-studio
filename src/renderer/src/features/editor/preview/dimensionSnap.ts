import { round } from '@core/math';

/** A fixed pitch in millimetres, zero for free movement, or a pitch derived once at gesture start. */
export type DimensionSnap = 'auto' | number;

export function dimensionStep(snap: DimensionSnap, mmPerPixel: number): number {
  if (snap !== 'auto') return Math.max(0, snap);
  if (!(mmPerPixel > 0) || !Number.isFinite(mmPerPixel)) return .1;
  return Math.min(100, Math.max(.001, 10 ** Math.round(Math.log10(mmPerPixel))));
}

export function snapDimension(value: number, step: number): number {
  return round(step > 0 ? Math.sign(value) * Math.round(Math.abs(value) / step + 1e-10) * step : value, 6);
}
