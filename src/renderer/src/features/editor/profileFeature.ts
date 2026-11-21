import type { Feature, PlaneName, Sketch } from '@core/solid';
import type { Bounds, Manufacturing } from '@core/types';
import { laserSheetFeature } from './laserTools';

export type ProfileOperation = 'extrude' | 'cut' | 'revolve';
export type ProfileFeature = Extract<Feature, { op: 'extrude' | 'revolve' }>;
export const hasProfile = (feature?: Feature): feature is ProfileFeature => feature?.op === 'extrude' || feature?.op === 'revolve';

/** Sketches stay local until a feature owns them. Existing projects keep their original feature format. */
export function makeProfileFeature(operation: ProfileOperation, plane: PlaneName, sketch: Sketch, features: Feature[], bounds: Bounds, laser: boolean, making?: Manufacturing): ProfileFeature {
  if (operation === 'revolve') {
    if (plane !== 'XZ' || laser) throw new Error('Revolve requires an XZ profile around the Z axis.');
    return { op: 'revolve', sketch, angle: 360 };
  }
  const axis = plane === 'XY' ? 2 : plane === 'XZ' ? 1 : 0;
  const base: Extract<Feature, { op: 'extrude' }> = {
    op: 'extrude', plane, sketch, offset: features.length ? bounds.max[axis] : 0,
    height: operation === 'cut' ? -Math.max(0.1, bounds.max[axis] - bounds.min[axis]) : 8,
    ...(operation === 'cut' ? { mode: 'cut' } : {}),
  };
  return laser ? laserSheetFeature(base, features, bounds, making) : base;
}
