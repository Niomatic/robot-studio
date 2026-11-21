import type { Feature } from '@core/solid';

export function featureAtPath(features: Feature[], path: number[]): Feature | undefined {
  let list = features;
  let feature: Feature | undefined;
  for (const i of path) {
    feature = list[i];
    list = feature?.op === 'body' ? feature.features : [];
  }
  return feature;
}

const isPlacement = (f: Feature) => f.op === 'translate' || f.op === 'rotate';
const belongs = (path: number[], owner: number[]) => path.length <= owner.length && path.every((n, i) => n === owner[i]);

export function faceSharesGeometry(features: Feature[], selected: number[], owners: number[][]): boolean {
  return owners.some((owner) => {
    const other = featureAtPath(features, owner);
    return other && !isPlacement(other) && !belongs(selected, owner) && other.op !== 'externalThread';
  });
}

/** A merged face has no seam, and a consumed feature has no face on the finished solid. */
export function needsSourceOutline(features: Feature[], selected: number[], faceOwners: number[][][]): boolean {
  let survives = false;
  for (const owners of faceOwners) {
    if (!owners.some((owner) => belongs(selected, owner))) continue;
    survives = true;
    if (faceSharesGeometry(features, selected, owners)) return true;
  }
  return !survives;
}

/** Rebuild the source in its original local frame, then follow later placements into the visible body's frame. */
export function outlineSource(features: Feature[], path: number[]): { steps: Feature[]; faceOwner: number | null } | null {
  const [index, ...child] = path;
  const f = features[index];
  if (!f) return null;
  const placements = features.slice(index + 1).filter(isPlacement);
  if (child.length) {
    const source = f.op === 'body' && outlineSource(f.features, child);
    return source ? { ...source, steps: [...source.steps, ...placements] } : null;
  }
  if (isPlacement(f) || f.op === 'externalThread' && f.representation !== 'modeled') return null;
  if (f.op === 'hole' || f.op === 'fillet' || f.op === 'chamfer' || f.op === 'shell' || f.op === 'externalThread') {
    return { steps: [...features.slice(0, index + 1), ...placements], faceOwner: index };
  }
  return { steps: [f, ...placements], faceOwner: null };
}
