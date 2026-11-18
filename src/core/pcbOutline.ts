import { pointInPcbPolygon } from './pcbZoneGeometry';
import type { Pcb, Vec2 } from './types';

/**
 * The shape of a board (brief 159): a rectangle of its width and height as before, its corners rounded, or an outline of
 * its own, and cutouts through it — a slot for a cable, a window for a sensor. Its width and height stay its outer box,
 * so everything measured from the board's top-left corner keeps its place. Pure.
 */

export type PcbCutout =
  | { kind: 'rect'; at: Vec2; size: Vec2; radius?: number }
  | { kind: 'circle'; at: Vec2; diameter: number }
  | { kind: 'polygon'; points: Vec2[] };
export interface PcbOutline {
  /** The radius every corner of a rectangular board is rounded to. */
  corner?: number;
  /** An outline of its own, inside the board's box and touching all four of its sides. */
  points?: Vec2[];
  cutouts?: PcbCutout[];
}

const EPS = 1e-6, ARC_STEP = Math.PI / 24, MAX_POINTS = 1024, MAX_CUTOUTS = 64;
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const point = (value: unknown, label: string): Vec2 => {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(finite)) throw new Error(`${label} must be an [x, y] point in board mm.`);
  return [+value[0].toFixed(4), +value[1].toFixed(4)];
};
const plain = (value: unknown, keys: string[], label: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !keys.includes(key))) throw new Error(`${label} has unsupported fields or is not an object.`);
  return value as Record<string, unknown>;
};

/** A rectangle's corners rounded to a radius, as points every 7.5° of each arc, clockwise from the top left. */
export function roundedRect([x0, y0]: Vec2, [w, h]: Vec2, radius = 0): Vec2[] {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r < EPS) return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
  const arc = (cx: number, cy: number, from: number): Vec2[] => Array.from({ length: Math.round(Math.PI / 2 / ARC_STEP) + 1 }, (_, i) => [+(cx + r * Math.cos(from + i * ARC_STEP)).toFixed(4), +(cy + r * Math.sin(from + i * ARC_STEP)).toFixed(4)]);
  // +Y is down: from the top left corner's arc, going clockwise on the board as it is seen.
  return [...arc(x0 + r, y0 + r, Math.PI), ...arc(x0 + w - r, y0 + r, -Math.PI / 2), ...arc(x0 + w - r, y0 + h - r, 0), ...arc(x0 + r, y0 + h - r, Math.PI / 2)];
}

const circle = ([x, y]: Vec2, diameter: number): Vec2[] => Array.from({ length: 48 }, (_, i) => [+(x + diameter / 2 * Math.cos(i * Math.PI / 24)).toFixed(4), +(y + diameter / 2 * Math.sin(i * Math.PI / 24)).toFixed(4)]);

/** A cutout as a ring of points. */
export function cutoutRing(cutout: PcbCutout): Vec2[] {
  if (cutout.kind === 'circle') return circle(cutout.at, cutout.diameter);
  if (cutout.kind === 'rect') return roundedRect([cutout.at[0] - cutout.size[0] / 2, cutout.at[1] - cutout.size[1] / 2], cutout.size, cutout.radius ?? 0);
  return cutout.points;
}

/** The board as a shape: its outer ring and its cutouts. A board with no outline of its own is its rectangle. */
export function boardShape(pcb: Pick<Pcb, 'width' | 'height' | 'outline'>): { outer: Vec2[]; holes: Vec2[][] } {
  const outline = pcb.outline;
  const outer = outline?.points ?? roundedRect([0, 0], [pcb.width, pcb.height], outline?.corner ?? 0);
  return { outer, holes: (outline?.cutouts ?? []).map(cutoutRing) };
}

const cross = (a: Vec2, b: Vec2, c: Vec2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return (d1 > EPS && d2 < -EPS || d1 < -EPS && d2 > EPS) && (d3 > EPS && d4 < -EPS || d3 < -EPS && d4 > EPS);
}
function simple(ring: Vec2[]): boolean {
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return false;
  }
  return true;
}
const area = (ring: Vec2[]) => Math.abs(ring.reduce((sum, [x, y], i) => { const [nx, ny] = ring[(i + 1) % ring.length]; return sum + x * ny - nx * y; }, 0)) / 2;

/** A board outline checked against the board's box: absent fields keep the rectangle; nothing is added to what is given. */
export function normalizePcbOutline(value: unknown, width: number, height: number): PcbOutline {
  const input = plain(value, ['corner', 'points', 'cutouts'], 'A board outline');
  const outline: PcbOutline = {};
  if (input.corner !== undefined) {
    if (!finite(input.corner) || input.corner < 0 || input.corner > Math.min(width, height) / 2) throw new Error(`A board's corner radius must be between 0 and half its shorter side (${Math.min(width, height) / 2} mm).`);
    if (input.corner > 0) outline.corner = +input.corner.toFixed(4);
  }
  if (input.points !== undefined) {
    if (outline.corner) throw new Error('A board with an outline of its own rounds no corners: give its points, or a corner radius for its rectangle.');
    if (!Array.isArray(input.points) || input.points.length < 3 || input.points.length > MAX_POINTS) throw new Error(`A board outline needs 3 to ${MAX_POINTS} points.`);
    const points = input.points.map((item, i) => point(item, `Outline point ${i + 1}`));
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
    if (Math.abs(Math.min(...xs)) > EPS || Math.abs(Math.min(...ys)) > EPS || Math.abs(Math.max(...xs) - width) > EPS || Math.abs(Math.max(...ys) - height) > EPS) throw new Error(`A board outline must touch every side of the board's box, 0–${width} × 0–${height} mm: its width and height are the outline's.`);
    if (new Set(points.map((item) => item.join(','))).size !== points.length) throw new Error('A board outline has a point twice.');
    if (!simple(points) || area(points) < 1) throw new Error('A board outline must be one closed shape that does not cross itself.');
    outline.points = points;
  }
  if (input.cutouts !== undefined) {
    if (!Array.isArray(input.cutouts) || input.cutouts.length > MAX_CUTOUTS) throw new Error(`A board has at most ${MAX_CUTOUTS} cutouts.`);
    const outer = boardShape({ width, height, outline }).outer;
    outline.cutouts = input.cutouts.map((raw, i) => {
      const label = `Cutout ${i + 1}`, item = plain(raw, ['kind', 'at', 'size', 'radius', 'diameter', 'points'], label);
      let cutout: PcbCutout;
      if (item.kind === 'circle') {
        if (!finite(item.diameter) || item.diameter < .3) throw new Error(`${label}: a round cutout needs a diameter of at least 0.3 mm.`);
        cutout = { kind: 'circle', at: point(item.at, `${label} centre`), diameter: +item.diameter.toFixed(4) };
      } else if (item.kind === 'rect') {
        const size = point(item.size, `${label} size`);
        if (size[0] < .3 || size[1] < .3) throw new Error(`${label}: a slot or window is at least 0.3 mm each way.`);
        if (item.radius !== undefined && (!finite(item.radius) || item.radius < 0 || item.radius > Math.min(...size) / 2)) throw new Error(`${label}: its corner radius is at most half its shorter side.`);
        cutout = { kind: 'rect', at: point(item.at, `${label} centre`), size, ...(finite(item.radius) && item.radius > 0 ? { radius: +item.radius.toFixed(4) } : {}) };
      } else if (item.kind === 'polygon') {
        if (!Array.isArray(item.points) || item.points.length < 3 || item.points.length > 256) throw new Error(`${label}: a cutout outline needs 3 to 256 points.`);
        cutout = { kind: 'polygon', points: item.points.map((p, j) => point(p, `${label} point ${j + 1}`)) };
        if (!simple(cutout.points)) throw new Error(`${label}: its outline crosses itself.`);
      } else throw new Error(`${label} is a rect, a circle or a polygon.`);
      if (!cutoutRing(cutout).every((p) => pointInPcbPolygon(p, { outer, holes: [] }))) throw new Error(`${label} must lie inside the board.`);
      return cutout;
    });
    if (!outline.cutouts.length) delete outline.cutouts;
  }
  return outline;
}

/** Whether a point is on the board: inside its outline and in none of its cutouts. */
export const onBoard = (pcb: Pick<Pcb, 'width' | 'height' | 'outline'>, at: Vec2): boolean => {
  const shape = boardShape(pcb);
  return pointInPcbPolygon(at, { outer: shape.outer, holes: [] }) && !shape.holes.some((hole) => pointInPcbPolygon(at, { outer: hole, holes: [] }));
};
