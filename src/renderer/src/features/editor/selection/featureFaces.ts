import type { Feature, Topology } from '@core/solid';
import { treeFeatureName } from '../featureCatalog';
import { featureAtPath } from '../historyOutline';

export interface ModelSelection {
  features: Feature[];
  selected: number[] | null;
  topology?: Topology;
  onSelect(path: number[] | null): void;
  onEdit?(): void;
  onEditSketch?(): void;
}

export function facesForFeature(topology: Topology | undefined, path: number[] | null) {
  if (!path || !topology?.faceOwners) return [];
  if (!path.length) return topology.faces.map((_, i) => i);
  return topology.faceOwners.flatMap((owners, face) =>
    owners.some((owner) => path.every((index, level) => owner[level] === index)) ? [face] : []);
}

export function featureLabel(features: Feature[], path: number[]) {
  const feature = featureAtPath(features, path);
  return feature ? `#${path.map((index) => index + 1).join('.')}  ${treeFeatureName(feature)}` : '';
}

/** Circular edges shared with a hole wall still have a target when viewed straight down the bore. */
export function boreRims(topology: Topology) {
  const rims = new Map<number, number>();
  topology.faces.forEach((face, index) => {
    if (!face.hole || !topology.faceOwners?.[index]?.length) return;
    for (const edge of topology.faceEdges?.[index] ?? []) {
      if (topology.edges[edge]?.kind === 'circle' && !rims.has(edge)) rims.set(edge, index);
    }
  });
  return rims;
}
