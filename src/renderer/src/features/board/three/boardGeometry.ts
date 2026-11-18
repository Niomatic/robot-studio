import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PcbCopperLayer } from '@core/pcbConfiguration';
import type { Vec2 } from '@core/types';
import type { Board3DScene, SceneHole, ScenePad } from './board3d';

const SEGMENTS = 32, EPS = 1e-8;
const circle = (x: number, y: number, radius: number, count = SEGMENTS): Vec2[] => Array.from({ length: count }, (_, i) => [x + radius * Math.cos(i / count * Math.PI * 2), y + radius * Math.sin(i / count * Math.PI * 2)]);
const shapeOf = (points: Vec2[]) => new Shape(points.map(([x, y]) => new Vector2(x, y)));
const bore = (hole: SceneHole) => new Path(circle(hole.x, hole.y, hole.diameter / 2).reverse().map(([x, y]) => new Vector2(x, y)));
const area = (points: Vec2[]) => points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export function boardPadOutline(pad: ScenePad): Vec2[] {
  const [w, h] = pad.size, r = Math.min(w, h) / 2;
  const points: Vec2[] = pad.shape === 'rect' ? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] : circle(0, 0, r).map(([x, y]) => [x + Math.sign(x) * (w / 2 - r), y + Math.sign(y) * (h / 2 - r)]);
  const a = pad.rotation * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return points.map(([x, y]) => [pad.x + x * c - y * s, pad.y + x * s + y * c]);
}

function halfPlane(points: Vec2[], a: Vec2, b: Vec2, inside: boolean): Vec2[] {
  const side = ([x, y]: Vec2) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const output: Vec2[] = [];
  points.forEach((p, index) => {
    const q = points[(index + 1) % points.length], d = side(p), e = side(q);
    const keepP = inside ? d >= -EPS : d <= EPS, keepQ = inside ? e >= -EPS : e <= EPS;
    if (keepP) output.push(p);
    if (keepP !== keepQ) { const t = d / (d - e); output.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return output;
}

/** Clip only display polygons against the same tessellated bores as the substrate. */
function withoutBores(polygon: Vec2[], holes: SceneHole[]): Vec2[][] {
  let pieces = [polygon];
  for (const hole of holes) {
    const radius = hole.diameter / 2, bounds = { x0: hole.x - radius, x1: hole.x + radius, y0: hole.y - radius, y1: hole.y + radius };
    const outline = circle(hole.x, hole.y, radius), next: Vec2[][] = [];
    for (const piece of pieces) {
      if (piece.every(([x]) => x <= bounds.x0) || piece.every(([x]) => x >= bounds.x1) || piece.every(([, y]) => y <= bounds.y0) || piece.every(([, y]) => y >= bounds.y1)) { next.push(piece); continue; }
      let remaining = piece;
      for (let i = 0; i < outline.length && remaining.length >= 3; i++) {
        const a = outline[i], b = outline[(i + 1) % outline.length];
        const outside = halfPlane(remaining, a, b, false);
        if (outside.length >= 3 && Math.abs(area(outside)) > EPS) next.push(outside);
        remaining = halfPlane(remaining, a, b, true);
      }
    }
    pieces = next;
  }
  return pieces;
}

function merge(input: BufferGeometry[], materials?: number[]): BufferGeometry | null {
  if (!input.length) return null;
  const flat = input.map((geometry) => {
    const result = geometry.index ? geometry.toNonIndexed() : geometry;
    if (result !== geometry) geometry.dispose();
    result.deleteAttribute('uv'); return result;
  });
  const result = flat.length === 1 ? flat[0] : mergeGeometries(flat, !!materials);
  if (flat.length > 1) flat.forEach((geometry) => geometry.dispose());
  if (!result) throw new Error('PCB display geometry could not be merged.');
  if (materials) {
    if (flat.length === 1) { result.clearGroups(); result.addGroup(0, result.getAttribute('position').count, materials[0]); }
    else result.groups.forEach((group, index) => { group.materialIndex = materials[index]; });
  }
  result.computeBoundingBox(); result.computeBoundingSphere(); return result;
}

export interface BoardDisplayGeometry {
  dielectric: BufferGeometry[];
  copper: Map<PcbCopperLayer, BufferGeometry>;
  barrels: BufferGeometry | null;
  dispose(): void;
}

/** All allocated buffers belong to this view; catalog buffers are borrowed separately. */
export function buildBoardGeometry(scene: Board3DScene, showHoles = true): BoardDisplayGeometry {
  const holes = showHoles ? scene.holes.filter((hole) => hole.cutout) : [];
  // The board's own shape and its cutouts (brief 159), else its rectangle.
  const outline = shapeOf(scene.outline?.outer ?? [[-scene.width / 2, -scene.height / 2], [scene.width / 2, -scene.height / 2], [scene.width / 2, scene.height / 2], [-scene.width / 2, scene.height / 2]]);
  outline.holes.push(...holes.map(bore), ...(scene.outline?.holes ?? []).map((ring) => new Path(ring.map(([x, y]) => new Vector2(x, y)))));
  const dielectric = scene.dielectric.map((gap, index) => {
    const slab = new ExtrudeGeometry(outline, { depth: gap.top - gap.bottom, bevelEnabled: false, steps: 1 }).translate(0, 0, gap.bottom);
    const normals = slab.getAttribute('normal');
    slab.clearGroups();
    let start = 0, previous = -1;
    for (let vertex = 0; vertex < normals.count; vertex += 3) {
      // The top face of the top slab, the edges and inner faces, the bottom face of the bottom slab: each side takes its own mask.
      const z = normals.getZ(vertex), material = index === 0 && z > .99 ? 0 : index === scene.dielectric.length - 1 && z < -.99 ? 2 : 1;
      if (material !== previous) {
        if (previous !== -1) slab.addGroup(start, vertex - start, previous);
        start = vertex; previous = material;
      }
    }
    if (previous !== -1) slab.addGroup(start, normals.count - start, previous);
    return slab;
  });
  const copper = new Map<PcbCopperLayer, BufferGeometry>();
  for (const layer of scene.layers) {
    const pads: BufferGeometry[] = [], tracks: BufferGeometry[] = [];
    const add = (shape: Shape, into: BufferGeometry[]) => into.push(new ExtrudeGeometry(shape, { depth: scene.copperThickness, bevelEnabled: false, steps: 1 }).translate(0, 0, layer.z - scene.copperThickness / 2));
    for (const pad of [...scene.pads, ...scene.vias]) {
      if (pad.side && pad.side !== layer.id) continue;
      const ring = shapeOf(boardPadOutline(pad));
      if (showHoles && pad.drill > 0) ring.holes.push(new Path(circle(pad.x, pad.y, pad.drill / 2).reverse().map(([x, y]) => new Vector2(x, y))));
      add(ring, pads);
    }
    for (const zone of (scene.zones ?? []).filter((zone) => zone.layer === layer.id)) for (const polygon of zone.polygons) {
      const filled = shapeOf(polygon.outer);
      filled.holes.push(...polygon.holes.map((ring) => new Path(ring.map(([x, y]) => new Vector2(x, y)))));
      add(filled, tracks);
    }
    for (const trace of scene.traces.filter((trace) => trace.layer === layer.id)) {
      const polygons = trace.points.map(([x, y]) => circle(x, y, trace.width / 2, 16));
      trace.points.slice(1).forEach((b, i) => {
        const a = trace.points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < EPS) return;
        const x = -(b[1] - a[1]) / length * trace.width / 2, y = (b[0] - a[0]) / length * trace.width / 2;
        polygons.push([[a[0] + x, a[1] + y], [a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x, b[1] + y]]);
      });
      for (const polygon of polygons) for (const piece of withoutBores(polygon, holes)) add(shapeOf(piece), tracks);
    }
    const surfaces = [merge(pads), merge(tracks)], materialIndices = surfaces.flatMap((geometry, index) => geometry ? [index] : []);
    const geometry = merge(surfaces.filter((geometry): geometry is BufferGeometry => !!geometry), materialIndices);
    if (geometry) copper.set(layer.id, geometry);
  }
  const barrels = merge(holes.filter((hole) => hole.plated).map((hole) => new CylinderGeometry(hole.diameter / 2, hole.diameter / 2, scene.thickness, SEGMENTS, 1, true).rotateX(Math.PI / 2).translate(hole.x, hole.y, 0)));
  // Strict Mode may reattach these buffers after a cleanup; later cleanup must still release their GPU allocations.
  return { dielectric, copper, barrels, dispose() { dielectric.forEach((geometry) => geometry.dispose()); copper.forEach((geometry) => geometry.dispose()); barrels?.dispose(); } };
}
