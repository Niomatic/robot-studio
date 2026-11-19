import type { Feature } from './solid';

/**
 * The calibration gauge (brief 174): a small plate to print, with holes and pegs of standard sizes. Printed in
 * the material in question and measured with a caliper, it says how that printer's holes and outsides really
 * come out. The sizes, where each sits — for the kernel that makes the STL and for the drawing the window shows.
 */

export const GAUGE = {
  /** Holes through the plate, upright as it prints: the smallest at the marked corner. */
  holes: [2, 3, 4, 5, 6, 8, 10],
  /** Pegs standing on the plate, measured across. */
  pegs: [4, 6, 8, 10],
  /** The plate's own width: one more outside size, the largest. */
  width: 30,
  thickness: 4,
  pegHeight: 6,
} as const;

const GAP = 5;
const HOLE_Y = 6;
const PEG_Y = -7;

/** The plate's length: its holes in a row with 5 mm between them and at both ends. */
export const GAUGE_LENGTH = GAUGE.holes.reduce((n, d) => n + d, 0) + GAP * (GAUGE.holes.length + 1);

export interface GaugeMark {
  kind: 'hole' | 'peg';
  diameter: number;
  /** Its centre on the plate, mm from the plate's middle; +Y is the row of holes. */
  x: number;
  y: number;
}

/** Every hole and peg with its place: holes in a row from the marked corner, pegs spread evenly below them. */
export function gaugeMarks(): GaugeMark[] {
  const marks: GaugeMark[] = [];
  let x = -GAUGE_LENGTH / 2;
  for (const d of GAUGE.holes) {
    x += GAP + d / 2;
    marks.push({ kind: 'hole', diameter: d, x, y: HOLE_Y });
    x += d / 2;
  }
  const free = (GAUGE_LENGTH - GAUGE.pegs.reduce((n, d) => n + d, 0)) / (GAUGE.pegs.length + 1);
  x = -GAUGE_LENGTH / 2;
  for (const d of GAUGE.pegs) {
    x += free + d / 2;
    marks.push({ kind: 'peg', diameter: d, x, y: PEG_Y });
    x += d / 2;
  }
  return marks;
}

/** The gauge as a solid: the plate lying on the bed, its corner cut off at the smallest hole, holes through it, pegs on it. */
export function gaugeFeatures(): Feature[] {
  const { width, thickness, pegHeight } = GAUGE;
  const features: Feature[] = [
    { op: 'box', size: [GAUGE_LENGTH, width, thickness], center: [0, 0, thickness / 2] },
    // The marked corner: which end the 2 mm hole is at, without reading anything.
    { op: 'body', mode: 'cut', features: [{ op: 'box', size: [6, 6, thickness + 2], center: [0, 0, thickness / 2] }, { op: 'rotate', angle: 45, axis: [0, 0, 1] }, { op: 'translate', by: [-GAUGE_LENGTH / 2, width / 2, 0] }] },
  ];
  for (const m of gaugeMarks()) {
    if (m.kind === 'hole') features.push({ op: 'hole', diameter: m.diameter, at: [m.x, m.y, 0] });
    else features.push({ op: 'cylinder', radius: m.diameter / 2, height: pegHeight, base: [m.x, m.y, thickness] });
  }
  return features;
}

/** How the gauge is printed and measured, in the order it is done. */
export const GAUGE_HOW = [
  'Print it flat, the pegs up, in the material and with the settings the parts will be printed with — no supports, no scaling.',
  'Let it cool. With a caliper, measure each hole across with the inside jaws, and each peg and the plate\'s width with the outside jaws; take the smaller of two readings a quarter turn apart.',
  'The cut-off corner is at the 2 mm hole: the holes grow from there. Enter what the caliper reads beside each size.',
];
