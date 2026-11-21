import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { poseMatrix } from '@core/math';
import type { Geometry, MaterialKind, ModuleDef, Shape } from '@core/types';

/** Turns the declarative primitives of a module into GPU geometry: one merged mesh per material kind. */

export interface BuiltMesh {
  material: MaterialKind;
  geometry: THREE.BufferGeometry;
}

const segments = (radius: number) => Math.max(16, Math.min(64, Math.round(radius * 2.5 + 14)));

function shapeGeometry(shape: Shape): THREE.BufferGeometry {
  switch (shape.type) {
    case 'box':
      return new THREE.BoxGeometry(shape.size[0], shape.size[1], shape.size[2]);
    case 'cylinder': {
      const g = new THREE.CylinderGeometry(shape.radiusTop ?? shape.radius, shape.radius, shape.height, segments(shape.radius));
      g.rotateX(Math.PI / 2); // three's cylinder runs along Y; ours along Z
      return g;
    }
    case 'sphere':
      return new THREE.SphereGeometry(shape.radius, 28, 18);
    case 'tube': {
      const s = new THREE.Shape();
      s.absarc(0, 0, shape.outerRadius, 0, Math.PI * 2, false);
      if (shape.innerRadius > 0) {
        const hole = new THREE.Path();
        hole.absarc(0, 0, shape.innerRadius, 0, Math.PI * 2, true);
        s.holes.push(hole);
      }
      const g = new THREE.ExtrudeGeometry(s, { depth: shape.height, bevelEnabled: false, curveSegments: segments(shape.outerRadius) });
      g.translate(0, 0, -shape.height / 2);
      return g;
    }
    case 'extrude': {
      const s = new THREE.Shape();
      shape.points.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
      s.closePath();
      for (const [x, y, r] of shape.circles ?? []) {
        const hole = new THREE.Path();
        hole.absarc(x, y, r, 0, Math.PI * 2, true);
        s.holes.push(hole);
      }
      for (const poly of shape.holes ?? []) {
        const hole = new THREE.Path();
        poly.forEach(([x, y], i) => (i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)));
        hole.closePath();
        s.holes.push(hole);
      }
      const g = new THREE.ExtrudeGeometry(s, { depth: shape.height, bevelEnabled: false, curveSegments: 20 });
      g.translate(0, 0, -shape.height / 2);
      return g;
    }
  }
}

const color = new THREE.Color();

export function buildGeometry(geometry: Geometry): BuiltMesh[] {
  const groups = new Map<MaterialKind, THREE.BufferGeometry[]>();
  for (const prim of geometry.primitives) {
    let g = shapeGeometry(prim.shape);
    if (g.index) {
      const flat = g.toNonIndexed();
      g.dispose();
      g = flat;
    }
    g.deleteAttribute('uv');
    g.applyMatrix4(poseMatrix(prim.position, prim.rotation));
    color.set(prim.color ?? '#8c9097');
    const n = g.getAttribute('position').count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const kind = prim.material ?? 'plastic';
    const list = groups.get(kind);
    if (list) list.push(g);
    else groups.set(kind, [g]);
  }
  const out: BuiltMesh[] = [];
  for (const [material, list] of groups) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
    if (list.length > 1) list.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    out.push({ material, geometry: merged });
  }
  return out;
}

const cache = new WeakMap<ModuleDef, BuiltMesh[]>();

/** Cached per module definition object; catalog modules are built once per session. */
export function buildModule(def: ModuleDef): BuiltMesh[] {
  let built = cache.get(def);
  if (!built) {
    built = buildGeometry(def.geometry);
    cache.set(def, built);
  }
  return built;
}

const edgeCache = new WeakMap<ModuleDef, THREE.BufferGeometry>();

/** The edges of a module drawn from simple shapes: where its surface turns by more than 30° (a round side has none). Worked out once per module. */
export function moduleEdges(def: ModuleDef): THREE.BufferGeometry {
  let edges = edgeCache.get(def);
  if (!edges) {
    const parts = buildModule(def).map((m) => new THREE.EdgesGeometry(m.geometry, 30));
    edges = (parts.length === 1 ? parts[0] : parts.length ? mergeGeometries(parts, false) : null) ?? new THREE.BufferGeometry();
    edgeCache.set(def, edges);
  }
  return edges;
}

/** The colours for selection, reveal from Parts, recent agent edits and collisions. */
export const HIGHLIGHT = { selected: 0x2f6fe8, revealed: 0x24c65d, agent: 0x1fa893, problem: 0xc8323a };

/** `studio`: the realistic display — glossier surfaces that take more of the studio's light. */
function makeMaterials(emissive: number | null, studio = false): Record<MaterialKind, THREE.Material> {
  const base = (metalness: number, roughness: number) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness });
    if (studio) m.envMapIntensity = 1.15;
    if (emissive !== null) {
      m.emissive = new THREE.Color(emissive);
      m.emissiveIntensity = 0.42;
    }
    return m;
  };
  // Lamp faces retain their vertex colours, with no per-lamp lights or animation cost.
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true, color: emissive ?? 0xffffff, toneMapped: false });
  return studio
    ? { metal: base(0.95, 0.26), plastic: base(0, 0.44), rubber: base(0, 0.88), pcb: base(0.1, 0.42), emissive: lamp }
    : { metal: base(0.82, 0.36), plastic: base(0.02, 0.58), rubber: base(0, 0.95), pcb: base(0.12, 0.62), emissive: lamp };
}

export const MATERIALS = makeMaterials(null);
export const MATERIALS_SELECTED = makeMaterials(HIGHLIGHT.selected);
const revealed = new THREE.MeshStandardMaterial({ color: HIGHLIGHT.revealed, emissive: HIGHLIGHT.revealed, emissiveIntensity: 0.32, roughness: 0.6 });
export const MATERIALS_REVEALED: typeof MATERIALS = { metal: revealed, plastic: revealed, rubber: revealed, pcb: revealed, emissive: revealed };
export const MATERIALS_AGENT = makeMaterials(HIGHLIGHT.agent);
/** Parts that collide with another part. */
export const MATERIALS_PROBLEM = makeMaterials(HIGHLIGHT.problem);
/** The same four, for the realistic display. */
export const MATERIALS_STUDIO = { normal: makeMaterials(null, true), selected: makeMaterials(HIGHLIGHT.selected, true), agent: makeMaterials(HIGHLIGHT.agent, true), problem: makeMaterials(HIGHLIGHT.problem, true) };

/** Parts outside the sub-assembly being looked at: a faint, see-through shell that keeps the context. */
const ghost = new THREE.MeshBasicMaterial({ color: 0x8c96ab, transparent: true, opacity: 0.07, depthWrite: false });
export const MATERIALS_GHOST: typeof MATERIALS = { metal: ghost, plastic: ghost, rubber: ghost, pcb: ghost, emissive: ghost };

/** Parts of a group the person made see-through: still readable as shapes, with what is behind them in view. */
const faded = new THREE.MeshBasicMaterial({ color: 0x8c96ab, transparent: true, opacity: 0.16, depthWrite: false });
export const MATERIALS_FADED: typeof MATERIALS = { metal: faded, plastic: faded, rubber: faded, pcb: faded, emissive: faded };

export const PORT_COLORS: Record<string, string> = {
  shaft: '#ffb020',
  bore: '#5cc8ff',
  face: '#51cf66',
  hole: '#c084fc',
  axis: '#f472b6',
};
