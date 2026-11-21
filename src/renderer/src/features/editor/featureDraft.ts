import type { Feature } from '@core/solid';
import type { ModuleDef } from '@core/types';

/** New tools append one rebuild step; editing a tool replaces the step in place. */
export const applyFeatureAt = (list: Feature[], index: number | null, feature: Feature): Feature[] =>
  index === null ? [...list, feature] : list.map((old, i) => i === index ? feature : old);

/** A sub-body has its own chronological feature list. */
export function editFeatureList(features: Feature[], path: number[], edit: (list: Feature[]) => Feature[]): Feature[] {
  if (!path.length) return edit(features);
  const [index, ...next] = path;
  return features.map((feature, i) => i === index && feature.op === 'body' ? { ...feature, features: editFeatureList(feature.features, next, edit) } : feature);
}

export function featureListAt(features: Feature[], path: number[]): Feature[] {
  let list = features;
  for (const index of path) {
    const entry = list[index];
    if (entry?.op !== 'body') return [];
    list = entry.features;
  }
  return list;
}

/** A directly edited feature sequence owns geometry from now on. */
export function withFeatures(source: ModuleDef, features: Feature[]): ModuleDef {
  const { derived: _derived, ...solid } = source.solid ?? { features };
  return {
    ...source,
    parametric: undefined,
    solid: { ...solid, color: solid.color ?? source.geometry.primitives[0]?.color, features },
    geometry: { primitives: [] },
  };
}
