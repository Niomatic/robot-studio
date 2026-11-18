import type { PcbPolygon } from './pcbZones';
import type { Vec2 } from './types';

/**
 * Where a region's net name is written (brief 168): the point of a filled island farthest from its edges — its outline and
 * its holes, so away from every pad and track the pour clears —, found cell by cell as Mapbox's polylabel finds it, to
 * `precision` mm, and how far that is. The window writes the name there only when it fits.
 */
export function poleOf(polygon: PcbPolygon, precision = 1): { at: Vec2; radius: number } | null {
  const rings = [polygon.outer, ...polygon.holes].filter((ring) => ring.length >= 3);
  if (!rings.length) return null;
  const xs = polygon.outer.map((p) => p[0]), ys = polygon.outer.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.min(Math.max(...xs) - x0, Math.max(...ys) - y0);
  if (!(size > 0)) return null;
  // Signed distance: positive inside (even-odd over every ring), negative outside.
  const distance = (x: number, y: number): number => {
    let inside = false, best = Infinity;
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
      best = Math.min(best, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
    }
    return (inside ? 1 : -1) * Math.sqrt(best);
  };
  type Cell = { x: number; y: number; h: number; d: number; max: number };
  const cell = (x: number, y: number, h: number): Cell => { const d = distance(x, y); return { x, y, h, d, max: d + h * Math.SQRT2 }; };
  const queue: Cell[] = [];
  for (let x = x0; x < x0 + (Math.max(...xs) - x0); x += size) for (let y = y0; y < y0 + (Math.max(...ys) - y0); y += size) queue.push(cell(x + size / 2, y + size / 2, size / 2));
  let best = queue.reduce((a, b) => (b.d > a.d ? b : a), cell(x0 + (Math.max(...xs) - x0) / 2, y0 + (Math.max(...ys) - y0) / 2, 0));
  // Bounded: an island of thousands of corners is still settled in a few hundred cells.
  for (let evaluated = 0; queue.length && evaluated < 4000; evaluated++) {
    let at = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].max > queue[at].max) at = i;
    const next = queue.splice(at, 1)[0];
    if (next.d > best.d) best = next;
    if (next.max - best.d <= precision) continue;
    const h = next.h / 2;
    queue.push(cell(next.x - h, next.y - h, h), cell(next.x + h, next.y - h, h), cell(next.x - h, next.y + h, h), cell(next.x + h, next.y + h, h));
  }
  return best.d > 0 ? { at: [best.x, best.y], radius: best.d } : null;
}
