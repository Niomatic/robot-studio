import type { Bounds } from '@core/types';

/** Size a display-only light rig around the complete assembly, including underside components. */
export function boardStudio(bounds: Bounds) {
  const x = (bounds.min[0] + bounds.max[0]) / 2, y = (bounds.min[1] + bounds.max[1]) / 2;
  const z = (bounds.min[2] + bounds.max[2]) / 2;
  const span = Math.max(20, bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]);
  return { center: [x, y, z] as [number, number, number], keyPosition: [x - span * .6, y - span * .9, z + span * 1.8] as [number, number, number], span, floor: bounds.min[2] - span * .025, extent: span * .9, near: span * .01, far: span * 8 };
}
