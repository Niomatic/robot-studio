import type { PcbRouteStretch } from '@core/pcbRouteGeometry';
import { routeLeg, simplifyRoutePoints } from '@core/pcbRouteGeometry';
import type { PcbViewSettings } from '@core/pcbView';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Vec2 } from '@core/types';
import type { BoardEditSource } from './boardEditSource';

export interface BoardPathDraft {
  netId: string; net: string; width: number;
  netIds?: string[];
  startThrough?: boolean;
  source: BoardEditSource; expectedSource: string;
  stretches: PcbRouteStretch[];
}
export const routePayload = (draft: BoardPathDraft) => ({ ...draft.source, net: draft.netId, stretches: draft.stretches, width: draft.width, expectedSource: draft.expectedSource });

/** A click fixes one complete elbow. The live cursor follows exactly the same geometry. */
export function appendRouteLeg(stretches: PcbRouteStretch[], at: Vec2, view: Pick<PcbViewSettings, 'routeMode' | 'routeAlternate'>): PcbRouteStretch[] {
  const last = stretches[stretches.length - 1];
  const points = simplifyRoutePoints([...last.points, ...routeLeg(last.points[last.points.length - 1], at, view.routeMode, view.routeAlternate).slice(1)]);
  return [...stretches.slice(0, -1), { ...last, points }];
}

/** A through-via joins every copper layer; choosing another destination in place reuses it. */
export function transitionRouteLayer(draft: BoardPathDraft, layer: PcbCopperLayer, at: Vec2, view: Pick<PcbViewSettings, 'routeMode' | 'routeAlternate'>): PcbRouteStretch[] {
  const { stretches } = draft, last = stretches[stretches.length - 1];
  if (last.points.length === 1 && last.points[0][0] === at[0] && last.points[0][1] === at[1]) {
    if (stretches.length === 1 && draft.startThrough) return [{ layer, points: [at] }];
    if (stretches.length > 1) return stretches[stretches.length - 2].layer === layer ? stretches.slice(0, -1) : [...stretches.slice(0, -1), { layer, points: [at] }];
  }
  return [...appendRouteLeg(stretches, at, view), { layer, points: [at] }];
}
