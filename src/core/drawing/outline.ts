import type { Topology } from '../solid';
import type { Vec3 } from '../types';
import { marksDxf, SHEET_LAYERS } from './dxf';
import type { Curve2 } from './types';

/**
 * The outline a laser (or a water jet, or a router) cuts a flat part by: the section of the
 * part half-way through its thickness, at 1 : 1, lines and arcs kept as lines and arcs.
 */

const CUT = Object.fromEntries(Object.keys(SHEET_LAYERS).map((k) => [k, 'CUT'])) as typeof SHEET_LAYERS;

export const outlineDxf = (loops: Curve2[][]): string => marksDxf(loops.flat().map((curve) => ({ ...curve, stroke: 'visible' as const })), CUT);

/**
 * Why a part is not simply its outline cut from a sheet, or null when it is: every face
 * has to be either one of the two faces of the sheet or a wall square to them. `across` is
 * the direction of the thickness and `span` the part's extent along it.
 */
export function notFlat(topology: Topology, across: Vec3, span: [number, number]): string | null {
  const along = (v: Vec3) => v[0] * across[0] + v[1] * across[1] + v[2] * across[2];
  let stepped = 0;
  let sloped = 0;
  for (const face of topology.faces) {
    const lean = Math.abs(along(face.axis));
    if (face.kind === 'plane' && lean > 0.999) {
      if (Math.min(Math.abs(along(face.center) - span[0]), Math.abs(along(face.center) - span[1])) > 1e-3) stepped++;
    } else if (!(face.kind === 'plane' && lean < 1e-3) && !(face.kind === 'cylinder' && lean > 0.999)) sloped++;
  }
  if (!stepped && !sloped) return null;
  return [stepped ? `${stepped} ${stepped === 1 ? 'face lies' : 'faces lie'} between its two sides (a step or a pocket)` : '', sloped ? `${sloped} ${sloped === 1 ? 'face is' : 'faces are'} neither flat nor square to the sheet (a chamfer, a fillet along an edge, a slanted hole)` : ''].filter(Boolean).join(' and ');
}
