import { describe, expect, it } from 'vitest';
import { BoxGeometry, BufferAttribute, BufferGeometry, LineSegments, Mesh, PerspectiveCamera, Raycaster, Vector2, type Intersection } from 'three';
import type { Feature, Topology } from '@core/solid';
import { edgeRaycast } from './edgeRaycast';
import { boreRims, facesForFeature, featureLabel } from './featureFaces';

const features: Feature[] = [
  { op: 'box', size: [40, 20, 4] },
  { op: 'body', features: [{ op: 'cylinder', radius: 5, height: 8 }, { op: 'hole', diameter: 2, at: [0,0,8] }] },
  { op: 'rotate', angle: 45 },
];
const face = { kind: 'cylinder' as const, radius: 1, center: [0,0,2] as [number, number, number], axis: [0,0,1] as [number, number, number], area_mm2: 12 };
const edge = { kind: 'circle' as const, length_mm: 6, start: face.center, end: face.center };
const topology: Topology = {
  faces: [face, face, { ...face, hole: true, kind: 'cylinder' }, face],
  faceOwners: [[[0],[2]], [[1,0],[0],[2]], [[1,1],[2]], []],
  faceEdges: [[0], [1], [1,2,3], [2]],
  edges: [edge, edge, edge, { ...edge, kind: 'line' }],
  faceRanges: [], edgeRanges: [], indices: 0,
};

describe('part editor feature selection', () => {
  it('highlights merged faces, descendants of the selected body and transform contributors', () => {
    expect(facesForFeature(topology, [0])).toEqual([0,1]);
    expect(facesForFeature(topology, [1])).toEqual([1,2]);
    expect(facesForFeature(topology, [1,1])).toEqual([2]);
    expect(facesForFeature(topology, [2])).toEqual([0,1,2]);
    expect(facesForFeature(topology, [0,1])).toEqual([]);
    expect(facesForFeature(topology, null)).toEqual([]);
    expect(facesForFeature(topology, [])).toEqual([0,1,2,3]);
    expect(featureLabel(features, [1,1])).toBe('#2.2  Hole · Ø2');
  });
  it('targets only actual round bore rims, excluding the model seam and shaft', () => {
    expect([...boreRims(topology)]).toEqual([[1,2],[2,2]]);
  });
  it('accepts a near miss on the front rim in screen pixels and rejects an occluded back rim', () => {
    const camera = new PerspectiveCamera(40, 1, 0.1, 500);
    camera.position.z = 20;
    camera.updateMatrixWorld();
    const solid = new Mesh(new BoxGeometry(8,8,4));
    solid.geometry.computeBoundingSphere();
    const edge = new BufferGeometry();
    const positions = new BufferAttribute(new Float32Array([-2,0,2, 2,0,2, -2,0,-2, 2,0,-2]), 3);
    edge.setAttribute('position', positions);
    const lines = new LineSegments(edge);
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(0, 0.005), camera);
    const hits: Intersection[] = [];
    const cast = edgeRaycast(solid, 500, 3.5, true);
    cast.call(lines, ray, hits);
    expect(hits.map((hit) => hit.index)).toEqual([0]);
    edge.setDrawRange(2,2);
    hits.length = 0;
    cast.call(lines, ray, hits);
    expect(hits).toEqual([]);
    expect(ray.params.Line.threshold).toBe(1);
    edge.dispose();
    solid.geometry.dispose();
  });
});
