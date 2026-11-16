import { centreCross, dimension, TEXT } from '../drawing/dimension';
import { hatchLines } from '../drawing/hatch';
import { sheetSvg } from '../drawing/svg';
import { textWidth } from '../drawing/text';
import type { Mark, Sheet } from '../drawing/types';
import type { ModuleDef, Vec2, Vec3 } from '../types';
import { bearingPart } from './bearings';
import { fastenerPart } from './fasteners';

/**
 * The dimension drawing of a part, drawn from its own data (brief 149): a view along its axis
 * and one onto its end, with the sizes its table gives written on them — what a catalogue
 * prints beside a bearing or a screw. It is made from the simple shapes a part is drawn with,
 * so it exists for a part whose shapes all stand about one axis (a bearing, a fastener, a
 * spacer, a pulley) and not for one built beside it or of turned pieces (a board, a motor, a
 * rod end). Nothing is stored: like a mesh, it is derived when it is asked for.
 */

/** One size written on the drawing. */
export interface DrawingDim {
  /** The letter its standard gives it: "D", "d", "B", "dk", "s" — "Ø" for a diameter without one, empty for a thread or an overall size. */
  letter: string;
  /** Millimetres, or a thread ("M3"). */
  value: number | string;
  what: string;
}

export interface PartDrawing {
  sheet: Sheet;
  dims: DrawingDim[];
  /** Cut along the axis and hatched (a ring: a bearing, a washer), or seen from outside with hidden edges dashed. */
  style: 'section' | 'outside';
}

/** A shape of the part as the drawing sees it: standing along Z from z0 to z1, about its own axis at (x, y). */
interface Piece {
  z0: number;
  z1: number;
  x: number;
  y: number;
  kind: 'round' | 'prism' | 'ball';
  /** Radius at z0 and at z1; a prism: half its extent across the view. */
  r0: number;
  r1: number;
  /** The hole along the axis: a tube's bore, a prism's hole at the part's own axis. */
  bore: number;
  /** Where that hole stands across the view. */
  boreAt: number;
  /** A prism's outline in the part's x and y. */
  outline?: Vec2[];
  /** A prism's other holes: x, y, radius. */
  holes: Vec3[];
}

type Dim = DrawingDim & ({ on: 'axis'; from: number; to: number; row?: number } | { on: 'radial'; size: number; at: number; side: 'left' | 'right'; row?: number } | { on: 'end'; size: number });

const EPS = 1e-6;
/** More shapes than this is no turned part any more: a board with its headers, a motor with its screws. */
const MOST = 16;
/** From the part to a dimension line, and from one dimension line to the next (mm on the sheet). */
const GAP = 6;

function pieces(def: ModuleDef): Piece[] | undefined {
  // A part designed here is a solid of its own, with a manufacturing drawing: its simple shapes are only a stand-in.
  if (def.solid) return undefined;
  const prims = def.geometry.primitives;
  if (!prims.length || prims.length > MOST) return undefined;
  const out: Piece[] = [];
  for (const prim of prims) {
    const [rx, ry, rz] = prim.rotation ?? [0, 0, 0];
    // A shape turned off the axis cannot be drawn as a profile.
    if (Math.abs(rx) > EPS || Math.abs(ry) > EPS) return undefined;
    const [x, y, z] = prim.position ?? [0, 0, 0];
    const s = prim.shape;
    const turn = (p: Vec2): Vec2 => {
      const a = (rz * Math.PI) / 180;
      return [x + p[0] * Math.cos(a) - p[1] * Math.sin(a), y + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    };
    const prism = (points: Vec2[], height: number, circles: Vec3[] = []): Piece => {
      const outline = points.map(turn);
      const holes = circles.map(([hx, hy, hr]): Vec3 => [...turn([hx, hy]), hr]);
      const axial = holes.find((hole) => Math.hypot(hole[0], hole[1]) < EPS);
      const across = outline.map((p) => p[0]), deep = outline.map((p) => p[1]);
      const half = (Math.max(...across) - Math.min(...across)) / 2;
      return { z0: z - height / 2, z1: z + height / 2, x: (Math.max(...across) + Math.min(...across)) / 2, y: (Math.max(...deep) + Math.min(...deep)) / 2, kind: 'prism', r0: half, r1: half, bore: axial?.[2] ?? 0, boreAt: 0, outline, holes: holes.filter((hole) => hole !== axial) };
    };
    if (s.type === 'cylinder') out.push({ z0: z - s.height / 2, z1: z + s.height / 2, x, y, kind: 'round', r0: s.radius, r1: s.radiusTop ?? s.radius, bore: 0, boreAt: x, holes: [] });
    else if (s.type === 'tube') out.push({ z0: z - s.height / 2, z1: z + s.height / 2, x, y, kind: 'round', r0: s.outerRadius, r1: s.outerRadius, bore: s.innerRadius, boreAt: x, holes: [] });
    else if (s.type === 'sphere') out.push({ z0: z - s.radius, z1: z + s.radius, x, y, kind: 'ball', r0: s.radius, r1: s.radius, bore: 0, boreAt: x, holes: [] });
    else if (s.type === 'box') out.push(prism([[-s.size[0] / 2, -s.size[1] / 2], [s.size[0] / 2, -s.size[1] / 2], [s.size[0] / 2, s.size[1] / 2], [-s.size[0] / 2, s.size[1] / 2]], s.size[2]));
    else if (s.type === 'extrude') out.push(prism(s.points, Math.abs(s.height), s.circles));
    else return undefined;
  }
  return out;
}

const fmt = (value: number): string => String(Math.round(value * 1000) / 1000);
const spec = (def: ModuleDef, key: string): number | undefined => (typeof def.specs[key] === 'number' ? (def.specs[key] as number) : undefined);

/** The sizes a part's table gives it, each with where it is measured — or, for a part no table describes, its overall sizes. */
function dimsOf(def: ModuleDef, zmin: number, zmax: number, reach: number, round: boolean): Dim[] {
  const out: Dim[] = [];
  const axis = (letter: string, what: string, from: number, to: number, row = 0) => {
    if (from !== to) out.push({ on: 'axis', letter, value: Math.round(Math.abs(from - to) * 1000) / 1000, what, from, to, row });
  };
  const radial = (letter: string, what: string, size: number | undefined, at: number, side: 'left' | 'right', row = 0, value?: string) => {
    if (size) out.push({ on: 'radial', letter, value: value ?? size, what, size, at, side, row });
  };

  const bearing = bearingPart(def.id);
  if (bearing) {
    const [letter, what] = bearing.type === 'tapered' ? ['T', 'Total width'] : bearing.type.startsWith('thrust') ? ['T', 'Height'] : bearing.type.startsWith('linear') ? ['L', 'Length'] : ['B', 'Width'];
    radial('D', 'Outside diameter', bearing.D, zmax, 'left');
    radial('d', 'Bore', bearing.d, zmin, 'right');
    radial('Df', 'Flange diameter', spec(def, 'flange_diameter_mm'), zmin, 'right', 1);
    axis(letter, what, zmax, zmin);
    return out;
  }
  const fastener = fastenerPart(def.id);
  if (fastener) {
    const thread = String(def.specs.thread ?? ''), L = fastener.length ?? 0, d = fastener.d;
    const k = spec(def, 'head_height_mm') ?? 0;
    switch (fastener.type) {
      case 'socket-cap':
      case 'button':
      case 'hex-head':
        if (fastener.type !== 'hex-head') radial('dk', 'Head diameter', spec(def, 'head_diameter_mm'), k, 'left');
        radial('', 'Thread', d, -L, 'right', 0, thread);
        axis('k', 'Head height', k, 0);
        axis('L', 'Length, from under the head', 0, -L);
        break;
      case 'countersunk':
        radial('dk', 'Head diameter at the surface', spec(def, 'head_diameter_mm'), 0, 'left');
        radial('', 'Thread', d, -L, 'right', 0, thread);
        axis('L', 'Length, from the top of the head', 0, -L);
        axis('k', 'Head height', 0, -Math.min(k, L), 1);
        break;
      case 'set-screw':
        radial('', 'Thread', d, 0, 'left', 0, thread);
        axis('L', 'Length', 0, -L);
        break;
      case 'hex-nut':
      case 'lock-nut':
        radial('', 'Thread', d, zmin, 'right', 0, thread);
        axis(fastener.type === 'hex-nut' ? 'm' : 'h', 'Height', zmax, zmin);
        break;
      case 'washer':
        radial('d2', 'Outside diameter', spec(def, 'outer_diameter_mm'), zmax, 'left');
        radial('d1', 'Hole', spec(def, 'inner_diameter_mm'), zmin, 'right');
        axis('h', 'Thickness', zmax, zmin);
        break;
      case 'ring-external':
      case 'ring-internal': {
        const groove = spec(def, 'groove_diameter_mm')!, beam = spec(def, 'beam_width_mm') ?? 0, outside = fastener.type === 'ring-external';
        radial(outside ? 'Ø' : 'd2', outside ? 'Outside diameter in its groove' : 'Groove diameter', outside ? groove + 2 * beam : groove, zmax, 'left');
        radial(outside ? 'd2' : 'Ø', outside ? 'Groove diameter' : 'Inside diameter in its groove', outside ? groove : groove - 2 * beam, zmin, 'right');
        axis('s', 'Thickness', zmax, zmin);
        break;
      }
      case 'pin':
        radial('d', 'Diameter', d, zmax, 'left');
        axis('L', 'Length', zmax, zmin);
        break;
    }
    const flats = spec(def, 'across_flats_mm');
    if (flats) out.push({ on: 'end', letter: 's', value: flats, what: 'Width across flats', size: flats });
    return out;
  }
  // No table: what the shapes measure overall.
  radial(round ? 'Ø' : '', round ? 'Overall diameter' : 'Overall width', reach * 2, zmax, 'left');
  axis('', 'Overall length', zmax, zmin);
  return out;
}

/** The drawing of a part, or undefined for a part that cannot be drawn as a profile. `title: false` leaves its name off the sheet. */
export function partDrawing(def: ModuleDef, { title = true }: { title?: boolean } = {}): PartDrawing | undefined {
  const list = pieces(def);
  if (!list) return undefined;
  const zmin = Math.min(...list.map((p) => p.z0)), zmax = Math.max(...list.map((p) => p.z1));
  const far = (p: Piece) => Math.max(p.r0, p.r1) + Math.hypot(p.x, p.y);
  const reach = Math.max(...list.map(far));
  if (!(zmax - zmin > EPS) || !(reach > EPS)) return undefined;
  // A part built beside its axis is no profile: its views would hide one shape behind another wrongly.
  if (!list.every((p) => Math.hypot(p.x, p.y) < EPS)) return undefined;
  // A ring — every shape a tube about the axis — is cut along it; anything else is seen from outside.
  const section = list.every((p) => p.kind === 'round' && p.bore > EPS);
  // The view along the axis is at most 32 mm long and 20 mm high on the sheet: small, so that its numbers read large
  // where the sheet is shown in a narrow panel.
  const k = Math.min(32 / (zmax - zmin), 20 / (2 * reach));
  const marks: Mark[] = [];
  /** The view along the axis: the +Z end (a screw's head) at the left, the part's x upward. */
  const side = (z: number, x: number): Vec2 => [(zmax - z) * k, x * k];
  const W = (zmax - zmin) * k;

  for (const p of list) {
    if (p.kind === 'ball') {
      marks.push({ kind: 'arc', c: side((p.z0 + p.z1) / 2, p.x), r: p.r0 * k, from: 0, to: 360, stroke: 'visible' });
      continue;
    }
    // Its two sides, and its two ends — an end is no edge where a shape as wide or wider goes on from it.
    for (const sign of [1, -1]) marks.push({ kind: 'line', a: side(p.z0, p.x + sign * p.r0), b: side(p.z1, p.x + sign * p.r1), stroke: 'visible' });
    for (const [z, r] of [[p.z0, p.r0], [p.z1, p.r1]] as const) {
      const goesOn = list.some((q) => q !== p && q.kind !== 'ball' && Math.abs(q.x - p.x) < 1e-3 && ((Math.abs(q.z1 - z) < 1e-3 && q.r1 >= r - 1e-3) || (Math.abs(q.z0 - z) < 1e-3 && q.r0 >= r - 1e-3)) && (z === p.z0 ? q.z0 < z - 1e-3 : q.z1 > z + 1e-3));
      if (!goesOn) marks.push({ kind: 'line', a: side(z, p.x - r), b: side(z, p.x + r), stroke: 'visible' });
    }
    if (p.kind === 'prism') {
      // The edges of a prism that face the viewer: one line for each corner between its two sides.
      for (const x of new Set(p.outline!.map((point) => Math.round(point[0] * 1000) / 1000))) if (Math.abs(Math.abs(x - p.x) - p.r0) > 1e-3) marks.push({ kind: 'line', a: side(p.z0, x), b: side(p.z1, x), stroke: 'visible' });
    }
    if (p.bore > EPS) {
      for (const sign of [1, -1]) marks.push({ kind: 'line', a: side(p.z0, p.boreAt + sign * p.bore), b: side(p.z1, p.boreAt + sign * p.bore), stroke: section ? 'visible' : 'hidden' });
      if (section) {
        const walls = [1, -1].map((sign): Vec2[] => [side(p.z0, sign * p.bore), side(p.z0, sign * p.r0), side(p.z1, sign * p.r1), side(p.z1, sign * p.bore)]);
        for (const [a, b] of hatchLines(walls, 1.2)) marks.push({ kind: 'line', a, b, stroke: 'thin' });
      }
    }
  }
  marks.push({ kind: 'line', a: [-3, 0], b: [W + 3, 0], stroke: 'centre' });

  const dims = dimsOf(def, zmin, zmax, reach, list.find((p) => far(p) === reach)!.kind !== 'prism');
  const label = (dim: Dim) => (typeof dim.value === 'string' ? dim.value : `${dim.letter && dim.letter !== 'Ø' ? `${dim.letter} ` : dim.letter}${fmt(dim.value)}`);
  /** The lowest edge of the part at a place along its axis: where a dimension's extension line starts. */
  const lowAt = (z: number) => Math.min(...list.filter((p) => z >= p.z0 - 1e-3 && z <= p.z1 + 1e-3).map((p) => p.x - Math.max(p.r0, p.r1)), 0);
  const low = -reach * k;
  // A size too short for its number has the number beside it, over the next size along the axis: where that
  // one's own number stands there, the short one moves a row down.
  const span = (dim: Dim & { on: 'axis' }) => {
    const [a, b] = [side(dim.from, 0)[0], side(dim.to, 0)[0]].sort((p, q) => p - q), width = textWidth(label(dim), TEXT);
    return b - a >= width + 7 ? [(a + b - width) / 2, (a + b + width) / 2] : [b, b + width + 7];
  };
  const along = dims.filter((dim): dim is Dim & { on: 'axis' } => dim.on === 'axis');
  for (const dim of along) {
    const [from, to] = span(dim);
    const short = Math.abs(side(dim.from, 0)[0] - side(dim.to, 0)[0]) < to - from + 7;
    if (short && along.some((other) => other !== dim && (other.row ?? 0) === (dim.row ?? 0) && span(other)[0] < to + 1 && span(other)[1] > from - 1)) dim.row = (dim.row ?? 0) + 1;
  }
  for (const dim of dims) {
    if (dim.on === 'axis') marks.push(...dimension(side(dim.from, lowAt(dim.from)), side(dim.to, lowAt(dim.to)), low - GAP - GAP * (dim.row ?? 0), true, label(dim)));
    else if (dim.on === 'radial') marks.push(...dimension(side(dim.at, -dim.size / 2), side(dim.at, dim.size / 2), dim.side === 'left' ? -GAP - GAP * (dim.row ?? 0) : W + GAP + GAP * (dim.row ?? 0), false, label(dim)));
  }

  // The view onto the +Z end, to the right of the first (first-angle): the part's y to the right, its x upward.
  const rows = Math.max(0, ...dims.map((dim) => (dim.on === 'radial' && dim.side === 'right' ? (dim.row ?? 0) + 1 : 0)));
  const cx = W + 9 + GAP * rows + reach * k;
  const end = (x: number, y: number): Vec2 => [cx + y * k, x * k];
  // A shape is seen unless a wider one stands in front of it — and not through that one's hole.
  const seen = (p: Piece) => !list.some((q) => q !== p && q.z1 > p.z1 + 1e-3 && far(q) >= far(p) - 1e-3 && q.bore < far(p) - 1e-3);
  for (const p of list.filter(seen)) {
    if (p.kind === 'prism') {
      marks.push({ kind: 'poly', points: [...p.outline!, p.outline![0]].map(([x, y]) => end(x, y)), stroke: 'visible' });
      for (const [x, y, r] of p.holes) marks.push({ kind: 'arc', c: end(x, y), r: r * k, from: 0, to: 360, stroke: 'visible' });
    } else {
      for (const r of new Set([p.r1, p.r0])) marks.push({ kind: 'arc', c: end(p.x, p.y), r: r * k, from: 0, to: 360, stroke: 'visible' });
    }
    if (p.bore > EPS) marks.push({ kind: 'arc', c: p.kind === 'prism' ? end(0, 0) : end(p.x, p.y), r: p.bore * k, from: 0, to: 360, stroke: 'visible' });
  }
  marks.push(...centreCross([cx, 0], reach * k));
  for (const dim of dims) if (dim.on === 'end') marks.push(...dimension([cx - (dim.size / 2) * k, low], [cx + (dim.size / 2) * k, low], low - GAP, true, label(dim)));

  // The sheet is as large as what was drawn, with a margin and the part's name over it.
  const xs: number[] = [], ys: number[] = [];
  const reachOf = (m: Mark) => {
    if (m.kind === 'line') return [m.a, m.b];
    if (m.kind === 'arc') return [[m.c[0] - m.r, m.c[1] - m.r], [m.c[0] + m.r, m.c[1] + m.r]] as Vec2[];
    if (m.kind === 'text') {
      const half = textWidth(m.text, m.size) / 2 + 0.5;
      return (m.turn ? [[m.at[0] - m.size, m.at[1] - half], [m.at[0] + 0.5, m.at[1] + half]] : [[m.at[0] - half, m.at[1] - 0.8], [m.at[0] + half, m.at[1] + m.size]]) as Vec2[];
    }
    return m.points;
  };
  for (const m of marks) for (const [x, y] of reachOf(m)) {
    xs.push(x);
    ys.push(y);
  }
  const MARGIN = 3, TITLE = 3;
  const dx = MARGIN - Math.min(...xs), dy = MARGIN - Math.min(...ys);
  const move = (p: Vec2): Vec2 => [p[0] + dx, p[1] + dy];
  const moved = marks.map((m): Mark => (m.kind === 'line' ? { ...m, a: move(m.a), b: move(m.b) } : m.kind === 'arc' ? { ...m, c: move(m.c) } : m.kind === 'text' ? { ...m, at: move(m.at) } : { ...m, points: m.points.map(move) }));
  const height = Math.max(...ys) + dy + MARGIN + (title ? TITLE + 3 : 0);
  const width = Math.max(Math.max(...xs) + dx + MARGIN, title ? textWidth(def.name, TITLE, true) + 2 * MARGIN : 0);
  if (title) moved.push({ kind: 'text', at: [MARGIN, height - MARGIN - TITLE + 0.6], text: def.name, size: TITLE, bold: true });
  return { sheet: { width, height, marks: moved }, dims: dims.map(({ letter, value, what }) => ({ letter, value, what })), style: section ? 'section' : 'outside' };
}

/** The same as SVG: black on white by itself, in the theme's ink where a page shows it inline. */
export const partDrawingSvg = (def: ModuleDef, options?: { title?: boolean }): string | undefined => {
  const drawing = partDrawing(def, options);
  return drawing && sheetSvg(drawing.sheet);
};
