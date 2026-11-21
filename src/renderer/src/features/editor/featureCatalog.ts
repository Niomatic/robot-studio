import type { Feature } from '@core/solid';
import { round } from '@core/math';
import type { Bounds, Vec3 } from '@core/types';

export const FEATURE_TOOLS = [
  { op: 'extrude', name: 'Extrude' },
  { op: 'revolve', name: 'Revolve' },
  { op: 'hole', name: 'Hole' },
  { op: 'fillet', name: 'Fillet' },
  { op: 'chamfer', name: 'Chamfer' },
  { op: 'shell', name: 'Shell' },
  { op: 'box', name: 'Box' },
  { op: 'cylinder', name: 'Cylinder' },
  { op: 'sphere', name: 'Sphere' },
  { op: 'translate', name: 'Move' },
  { op: 'rotate', name: 'Rotate' },
  { op: 'body', name: 'Sub-body' },
] as const;

export const OPERATION_FAMILIES = {
  solid: 'Sketch & solids',
  drilling: 'Drilling',
  threading: 'Threading',
  milling: 'Milling & cuts',
  finishing: 'Finishing',
  transform: 'Transforms',
} as const;

export type OperationFamily = keyof typeof OPERATION_FAMILIES;

export function operationFamily(featureOrOp: Feature | Feature['op']): OperationFamily {
  const feature = typeof featureOrOp === 'string' ? undefined : featureOrOp;
  const op = typeof featureOrOp === 'string' ? featureOrOp : featureOrOp.op;
  if (op === 'externalThread') return 'threading';
  if (op === 'hole') return feature?.op === 'hole' && feature.profile?.type === 'tapped' ? 'threading' : 'drilling';
  if (op === 'fillet' || op === 'chamfer') return 'finishing';
  if (op === 'translate' || op === 'rotate') return 'transform';
  if (feature && 'mode' in feature && feature.mode === 'cut') return 'milling';
  return 'solid';
}

export function featureName(feature: Feature): string {
  if (feature.op === 'step') return 'STEP body';
  if (feature.op === 'externalThread') return `External thread · ${feature.thread}`;
  if (feature.op === 'hole' && feature.preset) {
    const names = { clearance: 'Clearance', counterbore: 'Counterbore', countersink: 'Countersink', tapped: 'Tap' };
    return `${names[feature.preset.kind]} · ${feature.preset.size}${feature.positions?.length ? ` ×${feature.positions.length + 1}` : ''}`;
  }
  if (feature.op === 'hole' && feature.profile) {
    if (feature.profile.type === 'tapped') return `Tap · ${feature.profile.thread}`;
    return `${feature.profile.type === 'counterbore' ? 'Counterbore' : 'Countersink'} · Ø${feature.diameter}`;
  }
  const tool = FEATURE_TOOLS.find(({ op }) => op === feature.op)!;
  const mode = 'mode' in feature ? feature.mode : undefined;
  return mode === 'cut' ? `${tool.name} · Cut` : mode === 'intersect' ? `${tool.name} · Intersection` : tool.name;
}

/** A dimension in the tree distinguishes repeated operations with the same name. */
export function treeFeatureName(f: Feature): string {
  const name = featureName(f);
  switch (f.op) {
    case 'hole': return f.preset || f.profile ? name : `${name} · Ø${round(f.diameter, 6)}`;
    case 'fillet': return `${name} · R${round(f.radius, 6)}`;
    case 'chamfer': return `${name} · ${round(f.distance, 6)} mm`;
    case 'extrude': return `${name} · ${round(Math.abs(f.height), 6)} mm`;
    case 'revolve': return `${name} · ${round(f.angle ?? 360, 6)}°`;
    default: return name;
  }
}

export function findFeatures(features: Feature[], query: string) {
  const term = query.trim().toLowerCase();
  const step = /^#(\d+)$/.exec(term);
  const entries = features.map((feature, i) => ({ feature, i, label: treeFeatureName(feature) }));
  if (!term) return entries;
  if (step) return entries.filter(({ i }) => i + 1 === Number(step[1]));
  return entries.filter(({ feature, label }) => `${label} ${OPERATION_FAMILIES[operationFamily(feature)]}`.toLowerCase().includes(term));
}

export function newFeature(op: Exclude<typeof FEATURE_TOOLS[number]['op'], 'extrude' | 'revolve'>, bounds: Bounds): Feature {
  const middle = bounds.min.map((n, i) => Math.round((n + bounds.max[i]) * 500) / 1000) as Vec3;
  const width = Math.max(2, bounds.max[0] - bounds.min[0]);
  const height = Math.max(2, bounds.max[1] - bounds.min[1]);
  const thickness = Math.max(0.4, bounds.max[2] - bounds.min[2]);
  const detail = Math.round(Math.min(width, height, thickness) * 12) / 100;
  switch (op) {
    case 'hole': return { op, diameter: 2, at: [middle[0], middle[1], bounds.max[2]], axis: [0, 0, -1] };
    case 'fillet': return { op, radius: detail };
    case 'chamfer': return { op, distance: detail };
    case 'shell': return { op, thickness: detail, open: 'XY', at: bounds.max[2] };
    case 'box': return { op, size: [12, 10, 8], center: middle };
    case 'cylinder': return { op, radius: 5, height: 8, base: middle };
    case 'sphere': return { op, radius: 5, center: middle };
    case 'translate': return { op, by: [0, 0, 0] };
    case 'rotate': return { op, angle: 0, about: middle };
    case 'body': return { op, features: [{ op: 'box', size: [12, 10, 8], center: middle }] };
  }
}
