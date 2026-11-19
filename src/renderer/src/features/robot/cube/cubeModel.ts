import { Quaternion, Vector3 } from 'three';

/**
 * The view cube (brief 186), as SolidWorks' View Selector draws it: a cube standing in the world as the robot
 * does — its Front faces −Y, its Top +Z — seen from where the camera is. Every face is cut into nine tiles: the
 * middle one is the face, the strips along its sides belong to the edges and the small squares in its corners to
 * the corners, so a corner is one region over three faces and an edge one over two. Each of the 26 regions is a
 * direction to look from. Pure: the window draws what `drawCube` gives.
 */

export type Trio = [number, number, number];

export interface CubeFace {
  id: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
  label: string;
  /** Out of the face; `r` and `u` are right and up on it, read from outside — as each standard view shows it. */
  n: Trio;
  r: Trio;
  u: Trio;
}

export const CUBE_FACES: CubeFace[] = [
  { id: 'front', label: 'Front', n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1] },
  { id: 'back', label: 'Back', n: [0, 1, 0], r: [-1, 0, 0], u: [0, 0, 1] },
  { id: 'right', label: 'Right', n: [1, 0, 0], r: [0, 1, 0], u: [0, 0, 1] },
  { id: 'left', label: 'Left', n: [-1, 0, 0], r: [0, -1, 0], u: [0, 0, 1] },
  // Top shows +Y up and Bottom −Y up, as SolidWorks' Top and Bottom views do.
  { id: 'top', label: 'Top', n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0] },
  { id: 'bottom', label: 'Bottom', n: [0, 0, -1], r: [1, 0, 0], u: [0, -1, 0] },
];

export type RegionKind = 'face' | 'edge' | 'corner';

export interface CubeRegion {
  /** The signs of the direction, "x,y,z": "0,-1,0" is the front face, "1,-1,1" the top front right corner. */
  key: string;
  kind: RegionKind;
  /** The direction it looks from (unit). */
  dir: Trio;
  name: string;
}

const keyOf = (v: Trio): string => v.map((n) => Math.sign(Math.round(n))).join(',');

/** "Top front edge", "Front", "Top front right corner": the words a person uses for a place on the cube. */
export function regionName(signs: Trio): string {
  const [x, y, z] = signs;
  const words = [z > 0 ? 'top' : z < 0 ? 'bottom' : '', y < 0 ? 'front' : y > 0 ? 'back' : '', x > 0 ? 'right' : x < 0 ? 'left' : ''].filter(Boolean);
  const kind = words.length === 1 ? '' : words.length === 2 ? ' edge' : ' corner';
  const text = words.join(' ') + kind;
  const name = text.charAt(0).toUpperCase() + text.slice(1);
  // SolidWorks' isometric view looks from this corner (Ctrl+7).
  return keyOf(signs) === '1,-1,1' ? `${name} · isometric` : name;
}

/** The 26 regions: six faces, twelve edges, eight corners. */
export const CUBE_REGIONS: CubeRegion[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1].flatMap((z): CubeRegion[] => {
      const nonzero = Math.abs(x) + Math.abs(y) + Math.abs(z);
      if (!nonzero) return [];
      const len = Math.sqrt(nonzero);
      return [{ key: keyOf([x, y, z]), kind: nonzero === 1 ? 'face' : nonzero === 2 ? 'edge' : 'corner', dir: [x / len, y / len, z / len], name: regionName([x, y, z]) }];
    }),
  ),
);
export const regionOf = (key: string): CubeRegion | undefined => CUBE_REGIONS.find((r) => r.key === key);

/** The region the view looks from, when it looks from one (within about two degrees); `dir` points from what is looked at toward the camera. */
export function regionAt(dir: Vector3): CubeRegion | undefined {
  const d = dir.clone().normalize();
  return CUBE_REGIONS.find((r) => d.dot(new Vector3(...r.dir)) > Math.cos((2 * Math.PI) / 180));
}

/** How wide the strips of the edges and the squares of the corners are, of a face two units across. */
const BAND = 0.32;
const span = (i: number): [number, number] => (i < 0 ? [-1, -1 + BAND] : i > 0 ? [1 - BAND, 1] : [-1 + BAND, 1 - BAND]);

export interface CubeTile {
  key: string;
  /** Its four corners on the cube (the cube is two units across, centred on the origin). */
  corners: Trio[];
}

/** The nine tiles of a face, each with the region it belongs to. */
export function tilesOf(face: CubeFace): CubeTile[] {
  const at = (a: number, b: number): Trio => [0, 1, 2].map((k) => face.n[k] + face.r[k] * a + face.u[k] * b) as Trio;
  return [-1, 0, 1].flatMap((i) =>
    [-1, 0, 1].map((j) => {
      const [a0, a1] = span(i);
      const [b0, b1] = span(j);
      const sign = [0, 1, 2].map((k) => face.n[k] + face.r[k] * i + face.u[k] * j) as Trio;
      return { key: keyOf(sign), corners: [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)] };
    }),
  );
}

/** The twelve edges of the cube, each with the two faces it joins. */
const EDGES: { ends: [Trio, Trio]; faces: [number, number] }[] = CUBE_FACES.flatMap((f, i) =>
  CUBE_FACES.slice(i + 1).flatMap((g, k) => {
    const j = i + 1 + k;
    if (f.n.some((n, c) => n !== 0 && g.n[c] !== 0)) return []; // opposite faces
    const along = new Vector3(...f.n).cross(new Vector3(...g.n));
    const mid = new Vector3(...f.n).add(new Vector3(...g.n));
    return [{ ends: [mid.clone().add(along).toArray() as Trio, mid.clone().sub(along).toArray() as Trio], faces: [i, j] as [number, number] }];
  }),
);

/** How far the eye stands from the cube's middle, in half-widths of the cube: a gentle perspective. */
const EYE = 5;
/** Half the cube's width on screen, as a share of the box it is drawn in: a near corner off to the side reaches 1.85 half-widths out, and still fits. */
const HALF = 0.26;

export interface DrawnFace {
  id: CubeFace['id'];
  /** The face's own region (its middle tile). */
  key: string;
  label: string;
  /** How squarely it faces the eye: 1 straight on, near 0 edge-on. Only faces that face the eye are drawn. */
  facing: number;
  tiles: { key: string; points: string }[];
  outline: string;
  /** SVG `matrix(…)` that lays text of 100 units to the face's width on the face, centred on it. */
  text: string;
}

export interface DrawnCube {
  faces: DrawnFace[];
  /** The edges behind the cube, as [x1, y1, x2, y2]: drawn dashed, as a hidden line. */
  hidden: [number, number, number, number][];
}

/**
 * The cube as seen by a camera turned `q` (its world quaternion), drawn in a square box of `size` pixels:
 * in a gentle perspective, or parallel when the view is.
 */
export function drawCube(q: Quaternion, parallel: boolean, size: number): DrawnCube {
  const back = q.clone().invert();
  const h = size * HALF;
  const cam = (p: Trio) => new Vector3(...p).applyQuaternion(back);
  const screen = (p: Trio): [number, number] => {
    const c = cam(p);
    const s = parallel ? 1 : EYE / (EYE - c.z);
    return [size / 2 + c.x * h * s, size / 2 - c.y * h * s];
  };
  const pts = (corners: Trio[]) => corners.map((p) => screen(p).map((n) => n.toFixed(1)).join(',')).join(' ');
  const facings = CUBE_FACES.map((f) => {
    const n = cam(f.n);
    return parallel ? n.z : n.dot(new Vector3(0, 0, EYE).sub(cam(f.n)).normalize());
  });

  const faces = CUBE_FACES.flatMap((f, i): DrawnFace[] => {
    if (facings[i] <= 0.01) return [];
    const mid = screen(f.n);
    const step = (v: Trio) => {
      const a = screen([0, 1, 2].map((k) => f.n[k] + v[k] * 0.5) as Trio);
      const b = screen([0, 1, 2].map((k) => f.n[k] - v[k] * 0.5) as Trio);
      return [(a[0] - b[0]) / 100, (a[1] - b[1]) / 100];
    };
    const [ra, rb] = step(f.r);
    const [ua, ub] = step(f.u);
    // Text runs along the face's right and down its −up: SVG's y points down.
    const text = `matrix(${[ra, rb, -ua, -ub, mid[0], mid[1]].map((n) => +n.toFixed(4)).join(' ')})`;
    return [{ id: f.id, key: keyOf(f.n), label: f.label, facing: facings[i], tiles: tilesOf(f).map((t) => ({ key: t.key, points: pts(t.corners) })), outline: pts(cornersOf(f)), text }];
  });

  const hidden = EDGES.filter((e) => facings[e.faces[0]] <= 0.01 && facings[e.faces[1]] <= 0.01).map((e) => [...screen(e.ends[0]), ...screen(e.ends[1])] as [number, number, number, number]);
  return { faces, hidden };
}

/** A face's four corners, in order round it. */
function cornersOf(f: CubeFace): Trio[] {
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([a, b]) => [0, 1, 2].map((k) => f.n[k] + f.r[k] * a + f.u[k] * b) as Trio);
}
