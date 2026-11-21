import { useEffect, useMemo, useState } from 'react';
import { unionBounds } from '@core/geometry';
import type { Feature } from '@core/solid';
import type { Bounds, ModuleDef, Vec3 } from '@core/types';
import { useKernelPreview } from '@/features/parts/PartPreview';
import { useSolid, type SolidGeometry } from '@/three/solidMesh';
import { applyFeatureAt, editFeatureList, featureListAt, withFeatures } from '../featureDraft';
import { usePickGeometry } from '../wizard/usePickGeometry';
import { hasToolVolume } from './featurePlacement';

type DrawnTool = { feature: Feature; solid: SolidGeometry; bounds: Bounds };

/** Check both the step being edited and all its downstream features before it can enter the part draft. */
export function useFeaturePreview(module: ModuleDef, features: Feature[], path: number[], index: number | null,
  value: Feature, resultView: boolean, placing: boolean) {
  const list = featureListAt(features, path);
  const prefix = useMemo(() => list.slice(0, index ?? undefined), [list, index]);
  const stockGeometry = usePickGeometry(prefix);
  const stock = useMemo(() => {
    const measured = stockGeometry?.geometry?.derived ?? null;
    const def = measured ? { ...withFeatures(module, prefix), solid: { ...module.solid, features: prefix, derived: measured } } : null;
    return { def, measured, error: stockGeometry?.error ?? null };
  }, [module, prefix, stockGeometry]);
  const local = useMemo(() => applyFeatureAt(list, index, value), [list, index, value]);
  const result = useKernelPreview(useMemo(() => withFeatures(module, local), [module, local]));
  const nested = useKernelPreview(useMemo(() => path.length ? withFeatures(module, editFeatureList(features, path, () => local)) : null, [module, features, path, local]));
  const hasVolume = hasToolVolume(value);
  const onlyTool = !prefix.length && local.length === 1;
  const operand = useKernelPreview(useMemo(() => hasVolume && !onlyTool ? withFeatures(module, [value]) : null, [module, value, hasVolume, onlyTool]));
  const tool = onlyTool ? result : operand;
  const toolMesh = useSolid(module, tool.measured?.hash ?? null);
  const resultMesh = useSolid(result.def ?? module, result.measured?.hash ?? null);
  const stockMesh = useSolid(stock.def ?? module, stock.measured?.hash ?? null);
  const [lastTool, setLastTool] = useState<DrawnTool | null>(null);
  useEffect(() => {
    if (hasVolume && toolMesh && tool.measured) setLastTool({ solid: toolMesh, bounds: tool.measured.bounds, feature: value });
  }, [toolMesh, tool.measured, value, hasVolume]);
  // A depth drag scales the same exact profile instantly while the kernel checks the new boolean.
  const stretch = value.op === 'extrude' && lastTool?.feature.op === 'extrude' && value.sketch === lastTool.feature.sketch &&
    value.plane === lastTool.feature.plane && value.offset === lastTool.feature.offset ? value.height / lastTool.feature.height : null;
  const toolBounds = tool.measured?.bounds ?? (stretch !== null ? lastTool?.bounds : undefined);
  const drawn = toolMesh ?? (stretch !== null ? lastTool?.solid : undefined);
  const scale: Vec3 = [1, 1, 1], shift: Vec3 = [0, 0, 0];
  if (!toolMesh && stretch !== null && value.op === 'extrude') {
    const axis = value.plane === 'YZ' ? 0 : value.plane === 'XZ' ? 1 : 2;
    scale[axis] = stretch;
    shift[axis] = (value.offset ?? 0) * (1 - stretch);
  }
  const showResult = !placing && (resultView || !hasVolume);
  const cut = 'mode' in value && value.mode === 'cut';
  const lastStep = index === null || index === list.length - 1;
  const intermediate = useKernelPreview(useMemo(() => lastStep ? null : withFeatures(module, [...prefix, value]), [lastStep, module, prefix, value]));
  const step = lastStep ? result : intermediate;
  const delta = step.measured && stock.measured ? step.measured.volume_mm3 - stock.measured.volume_mm3 : null;
  const error = result.error ?? step.error ?? nested.error ?? operand.error ?? stock.error ??
    (result.measured && !result.measured.volume_mm3 && value.op !== 'step' ? 'This operation leaves no solid.' : null);
  const missedCut = (cut || value.op === 'hole') && delta !== null && Math.abs(delta) < .001;
  const visible = showResult ? !!resultMesh : !!toolMesh && (!prefix.length || !!stockMesh);
  const valid = !!result.measured && !!step.measured && (!prefix.length || !!stock.measured) && (!path.length || !!nested.measured) &&
    visible && !placing && !error && !missedCut;
  const frame = unionBounds([stock.measured?.bounds, toolBounds, result.measured?.bounds].filter((b): b is Bounds => !!b)) ?? undefined;
  return { stock, result, topology: stockGeometry?.geometry?.topology, hasStock: prefix.length > 0, stockMesh, hasVolume, drawn,
    toolBounds, scale, shift, frame, showResult, cut, delta, error, missedCut, valid };
}
