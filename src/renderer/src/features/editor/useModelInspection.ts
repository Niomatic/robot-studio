import { useMemo } from 'react';
import type { Feature } from '@core/solid';
import type { ModuleDef } from '@core/types';
import { useKernelPreview } from '@/features/parts/PartPreview';
import { usePickGeometry } from './wizard/usePickGeometry';

/** The displayed triangles and their pick targets must always come from the same build. */
export function useModelInspection(module: ModuleDef | null, features: Feature[] | null) {
  const snapshot = usePickGeometry(features, true);
  const fallback = useKernelPreview(snapshot?.error ? module : null);
  const geometry = snapshot?.geometry;
  const preview = useMemo(() => {
    const measured = geometry?.derived ?? null;
    const def = measured && module && features ? { ...module, solid: { ...module.solid, features, derived: measured } } : module;
    return { def, measured, error: null };
  }, [module, features, geometry]);
  // A failure to trace a face must not prevent editing a body that the ordinary kernel can build.
  const verifiedFallback = fallback.def?.solid?.derived;
  return { preview: verifiedFallback ? fallback : { ...preview, error: fallback.error ?? snapshot?.error ?? null },
    topology: geometry?.topology, warning: verifiedFallback && snapshot?.error ? `Feature picking is unavailable. ${snapshot.error}` : null };
}
