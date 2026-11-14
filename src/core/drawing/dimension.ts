import type { Vec2 } from '../types';
import { textWidth } from './text';
import type { Mark } from './types';

/** The small things a dimension is drawn with: arrowheads, extension lines, the number — and centre marks. */

export const TEXT = 2.5;
const ARROW = 2.5;
const add = (p: Vec2, d: Vec2, k: number): Vec2 => [p[0] + d[0] * k, p[1] + d[1] * k];

/** A filled arrowhead with its tip at `tip`, pointing along `toward` (a unit direction). */
export function arrow(tip: Vec2, toward: Vec2): Mark {
  const back = add(tip, toward, -ARROW);
  const side: Vec2 = [-toward[1], toward[0]];
  return { kind: 'fill', points: [tip, add(back, side, ARROW / 6), add(back, side, -ARROW / 6)] };
}

/**
 * A dimension of the distance from `a` to `b` along x (`across`) or along y, drawn `at`
 * that y (or that x): two extension lines, the dimension line with its arrows, the number
 * over the middle. Where the two points are too close for that, the arrows stand outside
 * and the number beside them.
 */
export function dimension(a: Vec2, b: Vec2, at: number, across: boolean, text: string): Mark[] {
  const k = across ? 0 : 1;
  const [lo, hi] = a[k] <= b[k] ? [a, b] : [b, a];
  // `along` runs from one measured point to the other; `away` from the part to the dimension line.
  const along: Vec2 = across ? [1, 0] : [0, 1];
  const away: Vec2 = across ? [0, Math.sign(at - lo[1]) || 1] : [Math.sign(at - lo[0]) || 1, 0];
  const onLine = (p: Vec2): Vec2 => (across ? [p[0], at] : [at, p[1]]);
  const [p, q] = [onLine(lo), onLine(hi)];
  const marks: Mark[] = [lo, hi].map((from): Mark => ({ kind: 'line', a: add(from, away, 1), b: add(onLine(from), away, 1.5), stroke: 'thin' }));
  const space = hi[k] - lo[k];
  const width = textWidth(text, TEXT);
  // The number stands on the far side of the line from the part, read from below or from the right.
  const label = (middle: Vec2): Mark => ({ kind: 'text', at: across ? [middle[0], middle[1] + (away[1] > 0 ? 1 : -TEXT - 1)] : [middle[0] + (away[0] > 0 ? TEXT + 1 : -1), middle[1]], text, size: TEXT, anchor: 'middle', ...(across ? {} : { turn: 90 }) });
  if (space >= width + 2 * ARROW + 2) {
    marks.push({ kind: 'line', a: p, b: q, stroke: 'thin' }, arrow(p, [-along[0], -along[1]]), arrow(q, along), label([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
  } else {
    const tail = ARROW + 2;
    marks.push({ kind: 'line', a: add(p, along, -tail), b: add(q, along, tail + width + 2), stroke: 'thin' }, arrow(p, along), arrow(q, [-along[0], -along[1]]), label(add(q, along, tail + width / 2 + 1)));
  }
  return marks;
}

/** The centre lines of a circle: a cross reaching a little past it. */
export function centreCross(c: Vec2, radius: number): Mark[] {
  const reach = radius + 1.5;
  return [
    { kind: 'line', a: [c[0] - reach, c[1]], b: [c[0] + reach, c[1]], stroke: 'centre' },
    { kind: 'line', a: [c[0], c[1] - reach], b: [c[0], c[1] + reach], stroke: 'centre' },
  ];
}
