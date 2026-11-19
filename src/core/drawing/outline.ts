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

const n = (value: number): string => String(Math.round(value * 1000) / 1000 || 0);

/**
 * The same outline as SVG at 1 : 1 (brief 211): millimetres, every curve a path of its own — arcs kept as arcs — in the
 * blue 0.01 mm hairline laser services read as "cut" (Ponoko's convention; LightBurn and Glowforge take any line).
 */
export function outlineSvg(loops: Curve2[][]): string {
  const curves = loops.flat();
  const points = curves.flatMap((c) => (c.kind === 'line' ? [c.a, c.b] : c.kind === 'poly' ? c.points : [[c.c[0] - c.r, c.c[1] - c.r], [c.c[0] + c.r, c.c[1] + c.r]]));
  const [x0, y0] = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1]))];
  const [w, h] = [Math.max(...points.map((p) => p[0])) - x0, Math.max(...points.map((p) => p[1])) - y0];
  // SVG counts y downward: the part's lower-left corner is the sheet's, its top at y = 0.
  const at = (p: readonly number[]): string => `${n(p[0] - x0)} ${n(h - (p[1] - y0))}`;
  const around = (c: readonly number[], r: number, degrees: number): number[] => [c[0] + r * Math.cos((degrees * Math.PI) / 180), c[1] + r * Math.sin((degrees * Math.PI) / 180)];
  const path = (c: Curve2): string => {
    if (c.kind === 'line') return `M${at(c.a)}L${at(c.b)}`;
    if (c.kind === 'poly') return `M${c.points.map(at).join('L')}`;
    if (c.to - c.from >= 360) return `M${at(around(c.c, c.r, 0))}A${n(c.r)} ${n(c.r)} 0 1 0 ${at(around(c.c, c.r, 180))}A${n(c.r)} ${n(c.r)} 0 1 0 ${at(around(c.c, c.r, 360))}`;
    return `M${at(around(c.c, c.r, c.from))}A${n(c.r)} ${n(c.r)} 0 ${c.to - c.from > 180 ? 1 : 0} 0 ${at(around(c.c, c.r, c.to))}`;
  };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}">`,
    `<g fill="none" stroke="#0000ff" stroke-width="0.01">${curves.map((c) => `<path d="${path(c)}"/>`).join('')}</g>`,
    '</svg>',
    '',
  ].join('\n');
}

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
