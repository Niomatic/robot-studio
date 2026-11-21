import { ShapeUtils, Vector2 } from 'three';

// An OCCT tessellation can repeat the same vertex in separate faces.
const WELD = 0.0001;

interface Vertex {
  point: Vector2;
  next: Vertex[];
}

/** Join oriented segments into rings, leaving open mesh boundaries open. */
export class SectionRings {
  private readonly grid = new Map<string, Vertex[]>();

  private vertex(point: Vector2): Vertex {
    const x = Math.floor(point.x / WELD), y = Math.floor(point.y / WELD);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const near = this.grid.get(`${x + dx},${y + dy}`)?.find((v) => v.point.distanceToSquared(point) <= WELD ** 2);
        if (near) return near;
      }
    }
    const key = `${x},${y}`;
    const vertex: Vertex = { point, next: [] };
    const cell = this.grid.get(key);
    if (cell) cell.push(vertex);
    else this.grid.set(key, [vertex]);
    return vertex;
  }

  add(from: Vector2, to: Vector2): void {
    const a = this.vertex(from), b = this.vertex(to);
    if (a !== b && !a.next.includes(b)) a.next.push(b);
  }

  rings(): Vector2[][] {
    const rings: Vector2[][] = [];
    for (const vertices of this.grid.values()) {
      for (const first of vertices) {
        while (first.next.length) {
          const walk = [first.point];
          let end = first.next.pop();
          while (end && end !== first) {
            walk.push(end.point);
            end = end.next.pop();
          }
          if (end === first && walk.length >= 3) rings.push(walk);
        }
      }
    }
    return rings;
  }
}

function contains(ring: Vector2[], point: Vector2): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

/** Keep opposite-winding inner rings as bores and same-winding nested bodies as solids. */
export function triangulateRings(rings: Vector2[][], append: (point: Vector2) => void): void {
  const measured = rings.map((points) => ({ points, area: ShapeUtils.area(points) })).filter(({ area }) => Math.abs(area) > WELD ** 2);
  if (!measured.length) return;
  // Some imported bodies have inverted normals. Refer all rings to the winding of the largest exterior.
  const sign = Math.sign(measured.reduce((largest, ring) => Math.abs(ring.area) > Math.abs(largest.area) ? ring : largest).area);
  const outlines = measured.filter(({ area }) => area * sign > 0).sort((a, b) => Math.abs(a.area) - Math.abs(b.area));
  const holes = new Map(outlines.map((outline) => [outline, [] as Vector2[][]]));
  for (const ring of measured) {
    if (ring.area * sign > 0) continue;
    const parent = outlines.find((outline) => Math.abs(outline.area) > Math.abs(ring.area) && contains(outline.points, ring.points[0]));
    if (parent) holes.get(parent)!.push(ring.points);
  }
  for (const outline of outlines) {
    const inner = holes.get(outline)!;
    const faces = ShapeUtils.triangulateShape(outline.points, inner);
    const points = outline.points.concat(...inner);
    for (const [a, b, c] of faces) {
      append(points[a]);
      append(points[b]);
      append(points[c]);
    }
  }
}
