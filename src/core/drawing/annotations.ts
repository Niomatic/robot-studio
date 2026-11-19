import type { Vec2 } from '../types';
import { arrow, TEXT } from './dimension';
import type { DimensionText } from './setup';
import { textWidth } from './text';
import type { Mark } from './types';

/**
 * The marks of dimensions beyond the plain horizontal and vertical one (`dimension.ts`): aligned dimensions, ordinates
 * from a datum, leaders to a call-out, angles — and how a dimension's number is written with its tolerance (ISO 129-1,
 * ISO 14405-1: a value, then its limit deviations or its fit; a reference dimension in brackets).
 */

const add = (p: Vec2, d: Vec2, k: number): Vec2 => [p[0] + d[0] * k, p[1] + d[1] * k];
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const len = (v: Vec2) => Math.hypot(v[0], v[1]);
const unit = (v: Vec2): Vec2 => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l];
};
export const number = (n: number): string => String(Math.round(n * 100) / 100 || 0);
const signed = (n: number): string => (n > 0 ? `+${number(n)}` : n < 0 ? `−${number(-n)}` : '0');

/** A dimension's number: "Ø8 H7", "25 ±0.1", "40 +0.05/−0.02", "(12.5)", "4× R5". */
export function dimensionLabel(value: number, t: DimensionText = {}, kind: 'linear' | 'diameter' | 'radius' | 'angle' = 'linear'): string {
  const sign = kind === 'diameter' ? 'Ø' : kind === 'radius' ? 'R' : '';
  let out = t.text ?? `${sign}${number(value)}${kind === 'angle' ? '°' : ''}`;
  if (t.fit) out += ` ${t.fit}`;
  if (t.upper !== undefined || t.lower !== undefined) {
    const [u, l] = [t.upper ?? 0, t.lower ?? 0];
    out += Math.abs(u + l) < 1e-9 && u > 0 ? ` ±${number(u)}` : ` ${signed(u)}/${signed(l)}`;
  }
  if (t.prefix) out = `${t.prefix.trimEnd()} ${out}`;
  return t.reference ? `(${out})` : out;
}

/** Text that reads along a direction, turned so that it is never upside down: its angle in degrees, in (−90, 90]. */
const readable = (d: Vec2): number => {
  let a = (Math.atan2(d[1], d[0]) * 180) / Math.PI;
  if (a > 90) a -= 180;
  if (a <= -90) a += 180;
  return a;
};

/**
 * The distance from `a` to `b` as the crow flies: extension lines square to it, the dimension line `offset` from them
 * (to the left of a → b when positive), its number along it.
 */
export function alignedDimension(a: Vec2, b: Vec2, offset: number, text: string): Mark[] {
  const d = unit(sub(b, a));
  const n: Vec2 = [-d[1], d[0]];
  const side = Math.sign(offset) || 1;
  const [p, q] = [add(a, n, offset), add(b, n, offset)];
  const marks: Mark[] = [a, b].map((from): Mark => ({ kind: 'line', a: add(from, n, side * 1), b: add(add(from, n, offset), n, side * 1.5), stroke: 'thin' }));
  const width = textWidth(text, TEXT);
  const turn = readable(d);
  const up: Vec2 = [-Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
  if (len(sub(q, p)) >= width + 7) {
    const mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    marks.push({ kind: 'line', a: p, b: q, stroke: 'thin' }, arrow(p, [-d[0], -d[1]]), arrow(q, d), { kind: 'text', at: add(mid, up, 1), text, size: TEXT, anchor: 'middle', turn });
  } else {
    marks.push({ kind: 'line', a: add(p, d, -4.5), b: add(q, d, 4.5 + width + 2), stroke: 'thin' }, arrow(p, d), arrow(q, [-d[0], -d[1]]), { kind: 'text', at: add(add(q, d, 4.5 + width / 2 + 1), up, 1), text, size: TEXT, anchor: 'middle', turn });
  }
  return marks;
}

/** A leader: an arrow on `tip`, a line to `elbow`, a short shoulder level with the text, the text after it. */
export function leader(tip: Vec2, elbow: Vec2, text: string, size = TEXT): Mark[] {
  const right = elbow[0] >= tip[0];
  const shoulder: Vec2 = [elbow[0] + (right ? 3 : -3), elbow[1]];
  const lines = text.split('\n');
  return [
    { kind: 'line', a: tip, b: elbow, stroke: 'thin' },
    { kind: 'line', a: elbow, b: shoulder, stroke: 'thin' },
    arrow(tip, unit(sub(tip, elbow))),
    ...lines.map((line, i): Mark => ({ kind: 'text', at: [shoulder[0] + (right ? 1 : -1), elbow[1] - 0.9 - i * size * 1.35], text: line, size, ...(right ? {} : { anchor: 'end' as const }) })),
  ];
}

/** Where the text of a leader stands, as a box on the sheet: what a free place for it is judged by. */
export function leaderBox(elbow: Vec2, tip: Vec2, text: string, size = TEXT): { x0: number; y0: number; x1: number; y1: number } {
  const right = elbow[0] >= tip[0];
  const lines = text.split('\n');
  const width = Math.max(...lines.map((l) => textWidth(l, size)));
  const x = elbow[0] + (right ? 4 : -4 - width);
  return { x0: x, y0: elbow[1] - 0.9 - (lines.length - 1) * size * 1.35 - 0.6, x1: x + width, y1: elbow[1] - 0.9 + size + 0.2 };
}

/** The angle at `vertex` between the lines to `a` and to `b` (the smaller one), its arc `radius` from the vertex. */
/** The angle between the lines from `vertex` to `a` and to `b`, degrees, 0 … 180. */
export function angleBetween(vertex: Vec2, a: Vec2, b: Vec2): number {
  const [fa, fb] = [a, b].map((p) => (Math.atan2(p[1] - vertex[1], p[0] - vertex[0]) * 180) / Math.PI);
  const sweep = (((fb - fa) % 360) + 360) % 360;
  return sweep > 180 ? 360 - sweep : sweep;
}

export function angleDimension(vertex: Vec2, a: Vec2, b: Vec2, radius: number, text: string): Mark[] {
  const [fa, fb] = [a, b].map((p) => (Math.atan2(p[1] - vertex[1], p[0] - vertex[0]) * 180) / Math.PI);
  const sweep = (((fb - fa) % 360) + 360) % 360;
  // Counter-clockwise from `from` to `to`, the smaller way round.
  const [from, to] = sweep > 180 ? [fb, fb + 360 - sweep] : [fa, fa + sweep];
  const at = (deg: number): Vec2 => [vertex[0] + radius * Math.cos((deg * Math.PI) / 180), vertex[1] + radius * Math.sin((deg * Math.PI) / 180)];
  const tangent = (deg: number, sign: number): Vec2 => [-Math.sin((deg * Math.PI) / 180) * sign, Math.cos((deg * Math.PI) / 180) * sign];
  const mid = (from + to) / 2;
  const marks: Mark[] = [];
  // Each side carried out to the arc, where it is shorter than the arc's radius.
  for (const [end, deg] of [[a, fa], [b, fb]] as const) if (len(sub(end, vertex)) < radius) marks.push({ kind: 'line', a: end, b: at(deg), stroke: 'thin' });
  marks.push({ kind: 'arc', c: vertex, r: radius, from, to, stroke: 'thin' }, arrow(at(from), tangent(from, -1)), arrow(at(to), tangent(to, 1)));
  const label = at(mid);
  const out = unit(sub(label, vertex));
  marks.push({ kind: 'text', at: add(label, out, 2), text, size: TEXT, anchor: out[0] < -0.3 ? 'end' : out[0] > 0.3 ? undefined : 'middle' } as Mark);
  return marks;
}

/**
 * Ordinates from a datum along one side of a view (ISO 129-1): a short value at the end of a line from each feature,
 * the values stepped apart where they crowd and their lines bent to them. `along` 'x': the values stand below the line
 * `base` (a y), read upward; 'y': left of the line `base` (an x).
 */
export function ordinates(along: 'x' | 'y', base: number, entries: { at: number; from: number; text: string }[]): Mark[] {
  const step = TEXT + 0.9;
  const sorted = [...entries].sort((p, q) => p.at - q.at);
  // Labels in clusters: each cluster centred on its features, its labels one step apart; clusters that meet merge.
  let clusters = sorted.map((e) => ({ items: [e], centre: e.at }));
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 1; i < clusters.length; i++) {
      const [p, q] = [clusters[i - 1], clusters[i]];
      const pEnd = p.centre + ((p.items.length - 1) * step) / 2;
      const qStart = q.centre - ((q.items.length - 1) * step) / 2;
      if (qStart - pEnd < step) {
        const items = [...p.items, ...q.items];
        clusters.splice(i - 1, 2, { items, centre: items.reduce((s, e) => s + e.at, 0) / items.length });
        changed = true;
        break;
      }
    }
  }
  const marks: Mark[] = [];
  for (const cluster of clusters) {
    cluster.items.forEach((e, k) => {
      const spot = cluster.centre + (k - (cluster.items.length - 1) / 2) * step;
      if (along === 'x') {
        const bend = Math.abs(spot - e.at) > 0.05;
        const knee = base + 4;
        marks.push({ kind: 'line', a: [e.at, e.from], b: [e.at, bend ? knee : base + 1], stroke: 'thin' });
        if (bend) marks.push({ kind: 'line', a: [e.at, knee], b: [spot, base + 1.8], stroke: 'thin' }, { kind: 'line', a: [spot, base + 1.8], b: [spot, base + 1], stroke: 'thin' });
        marks.push({ kind: 'text', at: [spot + TEXT * 0.36, base], text: e.text, size: TEXT, anchor: 'end', turn: 90 });
      } else {
        // The line comes in from the part, on the right: it bends between the part and the label.
        const bend = Math.abs(spot - e.at) > 0.05;
        const knee = base + 4;
        marks.push({ kind: 'line', a: [e.from, e.at], b: [bend ? knee : base + 1, e.at], stroke: 'thin' });
        if (bend) marks.push({ kind: 'line', a: [knee, e.at], b: [base + 1.8, spot], stroke: 'thin' }, { kind: 'line', a: [base + 1.8, spot], b: [base + 1, spot], stroke: 'thin' });
        marks.push({ kind: 'text', at: [base, spot - TEXT * 0.36], text: e.text, size: TEXT, anchor: 'end' });
      }
    });
  }
  return marks;
}
