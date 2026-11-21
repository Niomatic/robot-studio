import type { Feature } from '@core/solid';
import type { Bounds, Manufacturing } from '@core/types';

/** Secondary forming or machining opens the standard modeling tools for the finished part. */
export function usesOnlyLaser(making?: Manufacturing): boolean {
  return making?.process === 'laser-cut' && !making.steps?.some(({ op }) => op !== 'laser' && op !== 'deburr' && op !== 'finish');
}

export function laserSheetFeature(feature: Extract<Feature, { op: 'extrude' }>, features: Feature[], bounds: Bounds, making?: Manufacturing): Extract<Feature, { op: 'extrude' }>;
export function laserSheetFeature(feature: Feature, features: Feature[], bounds: Bounds, making?: Manufacturing): Feature;
export function laserSheetFeature(feature: Feature, features: Feature[], bounds: Bounds, making?: Manufacturing): Feature {
  const first = features[0];
  const sheet = first?.op === 'extrude' && (first.plane ?? 'XY') === 'XY' ? first : null;
  const height = sheet?.height ?? (making?.stock?.form === 'sheet' && making.stock.size[0] > 0 ? making.stock.size[0] : Math.max(3, bounds.max[2] - bounds.min[2]));
  const offset = sheet ? sheet.offset ?? 0 : first ? bounds.min[2] : 0;
  if (feature.op === 'extrude') return { ...feature, plane: 'XY', height, offset, mode: first ? 'cut' : 'add' };
  if (feature.op === 'hole') return { ...feature, at: [feature.at[0], feature.at[1], Math.max(offset, offset + height)], axis: [0, 0, -1], depth: undefined, profile: undefined };
  return feature;
}
