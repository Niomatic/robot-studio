import { describe, expect, it } from 'vitest';
import { decodeMesh } from '@core/meshCodec';
import { normalizeFeatures, type Feature } from '@core/solid';
import { Line3, Vector3 } from 'three';
import { localKernel } from './Kernel';

/** The faces and edges of solids whose answers are known by hand, from the real kernel. */

const PLATE: Feature[] = [
  { op: 'box', size: [60, 40, 10], center: [0, 0, 5] },
  { op: 'hole', diameter: 8, at: [10, 0, 10] },
];
const topology = (features: Feature[]) => localKernel.topology(normalizeFeatures(features), {});

describe('kernel: faces and edges', () => {
  it('tells the faces of a drilled plate: six planes and the wall of the hole', async () => {
    const { faces } = await topology(PLATE);
    expect(faces.filter((f) => f.kind === 'plane')).toHaveLength(6);
    const top = faces.find((f) => f.kind === 'plane' && f.axis[2] === 1)!;
    expect(top.center[2]).toBe(10);
    expect(top.area_mm2).toBeCloseTo(60 * 40 - Math.PI * 16, 1); // the hole is cut out of it
    const side = faces.find((f) => f.kind === 'plane' && f.axis[0] === -1)!;
    expect(side).toMatchObject({ center: [-30, 0, 5], area_mm2: 400 });

    const walls = faces.filter((f) => f.kind === 'cylinder');
    expect(walls).toHaveLength(1);
    expect(walls[0]).toMatchObject({ radius: 4, hole: true, center: [10, 0, 5] });
    expect(Math.abs(walls[0].axis[2])).toBe(1);
    expect(walls[0].area_mm2).toBeCloseTo(2 * Math.PI * 4 * 10, 1);
  });

  it('tells a shaft from a hole', async () => {
    const { faces } = await topology([{ op: 'cylinder', radius: 6, height: 30 }]);
    const wall = faces.find((f) => f.kind === 'cylinder')!;
    expect(wall).toMatchObject({ radius: 6, hole: false, center: [0, 0, 15] });
    expect(faces.filter((f) => f.kind === 'plane').map((f) => f.axis[2]).sort()).toEqual([-1, 1]);
  });

  it('tells the edges: straight ones with their length, round ones with centre and radius', async () => {
    const { edges } = await topology(PLATE);
    const lines = edges.filter((e) => e.kind === 'line');
    expect(lines).toHaveLength(12 + 1); // the box, and the seam of the hole's wall
    expect(lines.map((e) => e.length_mm).sort((a, b) => a - b).slice(-4)).toEqual([60, 60, 60, 60]);
    const rims = edges.filter((e) => e.kind === 'circle');
    expect(rims).toHaveLength(2);
    for (const rim of rims) {
      expect(rim.radius).toBe(4);
      expect([rim.center![0], rim.center![1]]).toEqual([10, 0]);
      expect(rim.length_mm).toBeCloseTo(2 * Math.PI * 4, 2);
    }
    expect(rims.map((r) => r.center![2]).sort((a, b) => a - b)).toEqual([0, 10]);
  });

  it('says which triangles and which edge lines of the display mesh show each face and edge', async () => {
    const features = normalizeFeatures(PLATE);
    const [found, built] = await Promise.all([localKernel.topology(features, {}), localKernel.build(features, {})]);
    const mesh = decodeMesh(built.mesh);
    expect(found.indices).toBe(mesh.indices.length);
    // the ranges tile the mesh exactly: every triangle belongs to one face, every segment to one edge
    expect(found.faceRanges).toHaveLength(found.faces.length);
    expect(found.faceRanges.reduce((n, [, count]) => n + count, 0)).toBe(mesh.indices.length);
    expect(found.edgeRanges).toHaveLength(found.edges.length);
    expect(found.edgeRanges.reduce((n, [, count]) => n + count, 0)).toBe(mesh.edges.length / 6);
    found.edges.forEach((edge, i) => {
      const [start, count] = found.edgeRanges[i];
      const anchor = new Vector3(...edge.pickPoint!);
      let distance = Infinity;
      for (let j = start; j < start + count; j++) {
        const line = new Line3(new Vector3().fromArray(mesh.edges, 6 * j), new Vector3().fromArray(mesh.edges, 6 * j + 3));
        distance = Math.min(distance, line.closestPointToPoint(anchor, true, new Vector3()).distanceTo(anchor));
      }
      expect(distance).toBeLessThan(0.08);
    });
    // and the triangles of the top face really lie in the top plane
    const top = found.faces.findIndex((f) => f.kind === 'plane' && f.axis[2] === 1);
    const [start, count] = found.faceRanges[top];
    for (let i = start; i < start + count; i++) expect(mesh.positions[mesh.indices[i] * 3 + 2]).toBeCloseTo(10, 4);
  });

  it('replays a picked circular rim as a single-edge chamfer on an off-axis shaft', async () => {
    const shaft: Feature = { op: 'cylinder', radius: 5, height: 20, axis: [1, 1, 2], base: [2.4, -0.52, 1.2] };
    const rim = (await topology([shaft])).edges.find((edge) => edge.kind === 'circle')!;
    const { derived } = await localKernel.build(normalizeFeatures([shaft, { op: 'chamfer', distance: 1, edges: { near: rim.pickPoint } }]), {});
    const oneChamfer = Math.PI * (5 - 1 / 3);
    expect(derived.volume_mm3).toBeCloseTo(Math.PI * 25 * 20 - oneChamfer, 1);
  });
});
