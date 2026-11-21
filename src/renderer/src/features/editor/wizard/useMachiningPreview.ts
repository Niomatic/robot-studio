import { useMemo } from 'react';
import { normalizeFeatures, type Feature } from '@core/solid';
import type { ModuleDef } from '@core/types';
import { useKernelPreview } from '@/features/parts/PartPreview';
import { solidFailure, useSolid } from '@/three/solidMesh';
import { applyFeatureAt, editFeatureList, featureListAt, withFeatures } from '../featureDraft';
import { facesForFeature } from '../selection/featureFaces';
import type { WizardFeature, WizardPosition } from './types';
import { usePickGeometry } from './usePickGeometry';
import { positionWizard } from './wizardDraft';

function measuredStock(module: ModuleDef, list: Feature[], snapshot: ReturnType<typeof usePickGeometry>) {
  const measured = snapshot?.geometry?.derived ?? null;
  const def = withFeatures(module, list);
  if (measured) def.solid = { ...def.solid!, derived: measured };
  return { def, measured, error: snapshot?.error ?? null };
}

/** Highlight the freshly machined faces at this step, and separately check any later operations and parent bodies. */
export function useMachiningPreview(module: ModuleDef, features: Feature[], path: number[], index: number | null,
  value: WizardFeature, positions: WizardPosition[], picking: boolean) {
  const list = useMemo(() => featureListAt(features, path), [features, path]);
  const prefix = useMemo(() => list.slice(0, index ?? undefined), [list, index]);
  const base = usePickGeometry(prefix);
  const stock = useMemo(() => measuredStock(module, prefix, base), [module, prefix, base]);
  const stockMesh = useSolid(module, stock.measured?.hash ?? null);
  const candidate = useMemo(() => {
    if (!positions.length || picking) return null;
    try {
      const feature = positionWizard(value, positions);
      const local = applyFeatureAt(list, index, feature);
      const history = editFeatureList(features, path, () => local);
      normalizeFeatures(history);
      return { feature, step: [...prefix, feature], local, history };
    } catch (error) { return { error: (error as Error).message }; }
  }, [value, positions, picking, features, path, list, prefix, index]);
  const snapshot = usePickGeometry(candidate?.step ?? null, true);
  const step = useMemo(() => measuredStock(module, candidate?.step ?? prefix, snapshot), [module, candidate, prefix, snapshot]);
  const stepMesh = useSolid(module, step.measured?.hash ?? null);
  const topology = snapshot?.geometry?.topology;
  const faces = useMemo(() => facesForFeature(topology, [prefix.length]), [topology, prefix.length]);
  const hasDownstream = index !== null && index < list.length - 1;
  const downstream = useKernelPreview(useMemo(() => candidate?.local && hasDownstream ? withFeatures(module, candidate.local) : null, [module, candidate, hasDownstream]));
  const parent = useKernelPreview(useMemo(() => path.length && candidate?.history ? withFeatures(module, candidate.history) : null, [module, candidate, path.length]));
  const result = hasDownstream ? downstream : step;
  const resultMesh = useSolid(module, result.measured?.hash ?? null);
  const failedMesh = [stock.measured, step.measured, result.measured].map((s) => s && solidFailure(s.hash)).find(Boolean);
  const error = candidate?.error ?? step.error ?? stock.error ?? downstream.error ?? parent.error ?? failedMesh;
  const removed = stock.measured && step.measured ? stock.measured.volume_mm3 - step.measured.volume_mm3 : null;
  return { stock, stockMesh, stockTopology: base?.geometry?.topology, step, stepMesh, result, resultMesh, topology, faces,
    feature: candidate?.feature, removed, error,
    verified: !!(stockMesh && stepMesh && resultMesh && (!path.length || parent.measured) && !error) };
}
