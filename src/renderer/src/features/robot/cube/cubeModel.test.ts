import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { viewDirection } from '@/features/robot/keys/orient';
import { CUBE_FACES, CUBE_REGIONS, drawCube, regionAt, regionName, regionOf, tilesOf } from './cubeModel';

/** A camera's turn when it looks from `from` at the origin with +Z up, as the 3D view's camera does. */
const looking = (from: [number, number, number]) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(...from), new Vector3(), new Vector3(0, 0, 1)));
const shown = (from: [number, number, number], parallel = false) => drawCube(looking(from), parallel, 200).faces.map((f) => f.id).sort();
/** A point of an SVG `points` list. */
const point = (points: string, i: number) => points.split(' ')[i].split(',').map(Number);

describe('the view cube (brief 186)', () => {
  it('has six faces, twelve edges and eight corners, each a direction to look from', () => {
    expect(CUBE_REGIONS).toHaveLength(26);
    expect(CUBE_REGIONS.filter((r) => r.kind === 'face')).toHaveLength(6);
    expect(CUBE_REGIONS.filter((r) => r.kind === 'edge')).toHaveLength(12);
    expect(CUBE_REGIONS.filter((r) => r.kind === 'corner')).toHaveLength(8);
    for (const r of CUBE_REGIONS) expect(new Vector3(...r.dir).length()).toBeCloseTo(1, 9);
    // The isometric view looks from the top front right corner, as Ctrl+7 does.
    expect(new Vector3(...regionOf('1,-1,1')!.dir).dot(viewDirection('isometric'))).toBeCloseTo(1, 6);
  });

  it('cuts each face into nine tiles: the face, its four edges, its four corners', () => {
    const count = new Map<string, number>();
    for (const face of CUBE_FACES) {
      const tiles = tilesOf(face);
      expect(tiles).toHaveLength(9);
      expect(tiles.filter((t) => regionOf(t.key)!.kind === 'face').map((t) => t.key)).toEqual([face.n.join(',')]);
      for (const t of tiles) count.set(t.key, (count.get(t.key) ?? 0) + 1);
    }
    // A corner is one region over three faces, an edge one over two.
    for (const r of CUBE_REGIONS) expect(count.get(r.key)).toBe(r.kind === 'face' ? 1 : r.kind === 'edge' ? 2 : 3);
    // Every tile lies on the face it belongs to.
    for (const face of CUBE_FACES) for (const t of tilesOf(face)) for (const c of t.corners) expect(new Vector3(...c).dot(new Vector3(...face.n))).toBeCloseTo(1, 9);
  });

  it('names a place as a person would', () => {
    expect(regionName([0, -1, 0])).toBe('Front');
    expect(regionName([0, -1, 1])).toBe('Top front edge');
    expect(regionName([-1, 1, -1])).toBe('Bottom back left corner');
    expect(regionName([1, -1, 1])).toBe('Top front right corner · isometric');
  });

  it('shows the faces that face the camera, in perspective and in parallel', () => {
    expect(shown([0, -500, 0])).toEqual(['front']);
    expect(shown([0, 0, 500])).toEqual(['top']);
    expect(shown([300, -300, 300])).toEqual(['front', 'right', 'top']);
    expect(shown([-300, 300, -300], true)).toEqual(['back', 'bottom', 'left']);
    // Edge-on from above the front edge: front and top, nothing behind.
    expect(shown([0, -300, 300])).toEqual(['front', 'top']);
  });

  it('draws the front as the Front view shows the robot: right is +X, up is +Z, its label upright', () => {
    const front = drawCube(looking([0, -500, 0]), false, 200).faces[0];
    const middle = front.tiles.find((t) => t.key === '0,-1,0')!;
    // Its corners go round from the bottom left: the bottom right is to the right, the top right above it.
    const [bl, br, tr] = [0, 1, 2].map((i) => point(middle.points, i));
    expect(br[0]).toBeGreaterThan(bl[0]);
    expect(tr[1]).toBeLessThan(br[1]);
    // The text's matrix runs along +x on screen and down the face, centred in the box.
    const [a, b, c, d, e, f] = /matrix\(([^)]+)\)/.exec(front.text)![1].split(' ').map(Number);
    expect(a).toBeGreaterThan(0);
    expect(d).toBeGreaterThan(0);
    expect(Math.abs(b) + Math.abs(c)).toBeLessThan(1e-6);
    expect([e, f]).toEqual([100, 100]);
  });

  it('draws the edges behind the cube dashed', () => {
    expect(drawCube(looking([300, -300, 300]), true, 200).hidden).toHaveLength(3);
    // Straight from the front, every edge but the front face's own is behind it.
    expect(drawCube(looking([0, -500, 0]), true, 200).hidden).toHaveLength(8);
    // Every point stays inside the box it is drawn in.
    for (const from of [[300, -300, 300], [-80, 400, -200], [0, 0, -500]] as [number, number, number][])
      for (const face of drawCube(looking(from), false, 200).faces)
        for (const t of face.tiles) for (const p of t.points.split(' ').map((s) => s.split(',').map(Number))) for (const n of p) expect(n).toBeGreaterThan(0), expect(n).toBeLessThan(200);
  });

  it('knows the region the view looks from, and none while it is turned freely', () => {
    expect(regionAt(new Vector3(0, -1, 0))?.key).toBe('0,-1,0');
    expect(regionAt(new Vector3(1, -1, 1))?.name).toMatch(/isometric/);
    expect(regionAt(new Vector3(0, -1, 0.01))?.key).toBe('0,-1,0');
    expect(regionAt(new Vector3(0.3, -1, 0.2))).toBeUndefined();
  });
});
