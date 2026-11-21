import { useMemo, type ComponentProps } from 'react';
import type { ModuleDef, Vec2 } from '@core/types';
import { useSolid } from '@/three/solidMesh';
import { BLANK_PART } from './designDraft';
import { SketchCanvas } from './sketch/SketchCanvas';

/** Orthographic reference edges of the actual body before this sketch's feature. */
export function SketchWorkbench({ referenceBody, plane, ...props }: Omit<ComponentProps<typeof SketchCanvas>, 'reference'> & { referenceBody: ModuleDef | null }) {
  const solid = useSolid(referenceBody ?? BLANK_PART);
  const reference = useMemo(() => {
    const points = solid?.edges.getAttribute('position');
    if (!points?.count) return undefined;
    const lines: string[] = [];
    const min: Vec2 = [Infinity, Infinity], max: Vec2 = [-Infinity, -Infinity];
    const project = (i: number): Vec2 => [plane === 'YZ' ? points.getY(i) : points.getX(i), plane === 'XY' ? points.getY(i) : points.getZ(i)];
    for (let i = 0; i + 1 < points.count; i += 2) {
      const a = project(i), b = project(i + 1);
      if (a[0] === b[0] && a[1] === b[1]) continue;
      min[0] = Math.min(min[0], a[0], b[0]);
      min[1] = Math.min(min[1], a[1], b[1]);
      max[0] = Math.max(max[0], a[0], b[0]);
      max[1] = Math.max(max[1], a[1], b[1]);
      lines.push(`M${a[0].toFixed(3)} ${a[1].toFixed(3)}L${b[0].toFixed(3)} ${b[1].toFixed(3)}`);
    }
    return lines.length ? { path: lines.join(''), min, max } : undefined;
  }, [solid, plane]);
  return <SketchCanvas {...props} plane={plane} reference={reference} />;
}
