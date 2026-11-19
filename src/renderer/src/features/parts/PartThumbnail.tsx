import { Box } from 'lucide-react';
import { useMemo } from 'react';
import type { ModuleDef } from '@core/types';
import { projectThumbnailEdges } from '@/features/parts/thumbnailProjection';
import { useSolid } from '@/three/solidMesh';

/** The part's actual cached CAD edges, with no second 3D scene or preview calculation. */
export function PartThumbnail({ module }: { module: ModuleDef }) {
  const solid = useSolid(module);
  const positions = solid?.edges.getAttribute('position').array;
  const path = useMemo(() => positions ? projectThumbnailEdges(positions) : null, [positions]);
  return <span className="part-thumbnail" aria-hidden="true">
    {path ? <svg viewBox="0 0 180 110" fill="none" stroke="currentColor" strokeWidth=".85" focusable="false"><path d={path} /></svg> : <Box size={44} strokeWidth={1} />}
  </span>;
}
