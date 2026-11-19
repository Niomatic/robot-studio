import type { Theme } from '@core/types';
import type { ToolpathFeature, ToolpathProcess } from '@core/gcode';

/**
 * The colour of each feature of a program, by what its name says: the colours slicers' own previews use for a bead
 * (an outer wall orange, inner walls yellow, infill red, support green …), whatever slicer named it — PrusaSlicer's
 * "External perimeter", OrcaSlicer's "Outer wall", Cura's "WALL-OUTER". A mill's cuts by tool; rapids pale.
 */
const PRINT: [RegExp, string][] = [
  [/overhang/i, '#4d7cff'],
  [/(external|outer).*(perimeter|wall)|wall-outer/i, '#ff7d38'],
  [/perimeter|wall/i, '#f5d33d'],
  [/top.*(solid|surface|infill)|^skin$/i, '#f0473d'],
  [/bottom/i, '#c25b9b'],
  [/bridge/i, '#4d8fd1'],
  [/solid/i, '#9a5ce0'],
  [/ironing/i, '#ff9e7d'],
  [/gap/i, '#cfd4dc'],
  [/infill|^fill$/i, '#b8352e'],
  [/interface/i, '#8fd16a'],
  [/support/i, '#33b36b'],
  [/skirt|brim/i, '#13a594'],
  [/wipe|prime|tower|purge/i, '#a5dba0'],
  [/custom|start|end/i, '#5fc9b4'],
];
const OTHERS = ['#e6a23c', '#3cc8ff', '#c77dff', '#5ed194', '#ff5d8f', '#ffd23c', '#7cc6fe', '#ff9a3c'];
const TOOLS = ['#ff9a3c', '#3cc8ff', '#c77dff', '#ffd23c', '#5ed194', '#ff5d8f'];

/** Travels and rapids: thin and pale, so that the work stands out. */
export const TRAVEL_COLOR: Record<Theme, string> = { dark: '#7f9fd8', light: '#4a6ab0' };

export function featureColors(features: ToolpathFeature[], process: ToolpathProcess, theme: Theme): string[] {
  let other = 0;
  let tool = 0;
  return features.map((f) => {
    if (!f.work) return f.name === 'Spindle off' ? '#9aa3b2' : TRAVEL_COLOR[theme];
    if (process === 'subtractive') return f.name === 'Plunge' ? '#ff5470' : TOOLS[tool++ % TOOLS.length];
    const hit = PRINT.find(([re]) => re.test(f.name));
    return hit ? hit[1] : OTHERS[other++ % OTHERS.length];
  });
}
